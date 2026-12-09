"""개인별 지급신청서 PDF: 저장 형식 PDF로 개인별 묶음·한 파일 저장 → PDF 쪽 수·그림·서명·날짜(가짜 자료)"""
import sys, os, re, zipfile, io; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv = start(target(), 8784)
def pdfinfo(buf):
  pages = len(re.findall(rb'/Type /Page\b(?!s)', buf)); imgs = re.findall(rb'/Width (\d+) /Height (\d+)', buf)
  assert buf.startswith(b'%PDF-1.4') and buf.rstrip().endswith(b'%%EOF') and b'startxref' in buf
  # xref 위치가 맞는지
  sx = int(re.findall(rb'startxref\n(\d+)', buf)[-1]); assert buf[sx:sx+4] == b'xref', 'xref 위치'
  return pages, imgs
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1500, 'height': 1000}, accept_downloads=True); route(ctx); pg = ctx.new_page(); errs = []; dlg = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dlg.append(d.message[:120]), d.accept()))
    pg.goto('http://localhost:8784/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ localStorage.setItem('biz','nb'); setMode('edit'); await new Promise(r=>setTimeout(r,300)); }""")
    pg.set_input_files('#cardFile', [os.path.join(FIX, 'card_a.pdf'), os.path.join(FIX, 'card_c.pdf')])
    pg.wait_for_selector('#tmDlg.cardd[open]', timeout=30000); pg.click('#cdOk'); pg.wait_for_timeout(800)
    pg.evaluate("""()=>{ work.lessons['2026-11']=[{name:'홍길동',school:'호서대학교 KTX캠퍼스 203호',program:'[창의과학] 가나다 과학 교실',dates:'20, 21',time:'08:30~09:30, 16:30~17:30',amt:'',per:'',sName:'김철수',sDates:'',sTime:'',sAmt:''}];
      work.ym='2026-11'; saveWork(); render(); }""")
    pg.wait_for_timeout(500); pg.click('#navReview'); pg.wait_for_timeout(700)
    pg.evaluate("(()=>{ const r=document.querySelector('#modes input[value=\"app\"]'); r.checked=true; r.dispatchEvent(new Event('change')); })()"); pg.wait_for_timeout(900)
    pg.evaluate("$('appDate').value='2026-11-20'; $('appDate').dispatchEvent(new Event('change'))")
    print('저장 형식:', pg.eval_on_selector_all('input[name=hwOutFmt]', 'a=>a.map(r=>r.value+(r.checked?"✓":""))'))
    pg.click('.hw-fmt label:last-of-type'); pg.wait_for_timeout(100)
    assert pg.evaluate("hwOutFmt()") == 'pdf' and pg.evaluate("localStorage.getItem('hwOutFmt')") == 'pdf'
    def get(how, label):
      with pg.expect_download(timeout=90000) as d:
        pg.evaluate(f"exportHwpOut('{how}')"); pg.wait_for_timeout(50)
        busy = pg.inner_text('#hwOutOne' if how == 'one' else '#hwOutEach')
      f = os.path.join(OUT, 'hwpdf_' + label + os.path.splitext(d.value.suggested_filename)[1]); d.value.save_as(f)
      pg.wait_for_timeout(300)
      print(f'{label}: {d.value.suggested_filename} | 버튼(저장 중): {busy} → {pg.inner_text("#hwOutOne" if how == "one" else "#hwOutEach")} | {pg.inner_text("#msg")[:110]}')
      return f, open(f, 'rb').read()
    f, zb = get('each', '개인별')
    zz = zipfile.ZipFile(io.BytesIO(zb)); names = zz.namelist(); print('묶음:', names)
    assert len(names) == 2 and all(n.endswith('.pdf') for n in names)
    for n in names:
      buf = zz.read(n); np_, imgs = pdfinfo(buf); print(f'  {n}: {np_}쪽 · {len(buf)//1024}KB · 그림 {imgs[:1]}')
      assert np_ >= 5 and len(imgs) == np_
      open(os.path.join(OUT, 'hwpdf_' + ('a' if '홍' in n else 'b') + '.pdf'), 'wb').write(buf)
    f, one = get('one', '한파일'); np1, _ = pdfinfo(one); print('한 파일 쪽 수:', np1)
    assert np1 == sum(pdfinfo(zz.read(n))[0] for n in names)
    # 쪽 그림 확인(화면에 그린 쪽): 서명 그림·날짜
    r = pg.evaluate("""async()=>{ const tpl=curHwpTpl(); const P=await hwTplPack(tpl.buf); const built=hwOutRows(); const p=built.rows.find(x=>x.name==='홍길동');
      const v=hwOutValues(p); v.date='2026-11-20'; v.sigInfo=hwSigPrep(P,true); const s=sigFor(p.name,p.jumin); v.sig={...s,id:'hsig1'};
      const st=hwSecStarts(P.secXml); const X=P.secXml.map((x,i)=>hwFillSection(x,{...v,secStart:st[i]})).filter(r=>!r.empty).map(r=>r.xml);
      const host=document.createElement('div'); host.style.cssText='position:absolute;left:0;top:0;background:#ddd'; host.id='pdfhost'; document.body.appendChild(host);
      const img=await hpImages(P,[{id:'hsig1',url:s.url}]); const pages=hpPages(P,X,img,host);
      return pages.map(q=>({txt:q.body.textContent.replace(/\\s+/g,' ').slice(0,40), sig:q.body.querySelectorAll('img').length, sc:q.body.style.transform||'', date:/2026년 11월 20일/.test(q.body.textContent)})); }""")
    for x in r: print('  쪽:', x)
    assert sum(x['sig'] for x in r) == 2 and any(x['date'] for x in r)
    for i in range(len(r)):
      pg.locator('#pdfhost > div').nth(i).screenshot(path=os.path.join(OUT, f'hwpdf_page{i+1}.png'))
    pg.evaluate("document.getElementById('pdfhost').remove()")   # 시험용으로 화면에 그린 쪽 치우기
    # 「PDF · 한글 변환」: 한글 파일 + 변환 실행 파일(.bat) + 안내를 묶음으로
    pg.click('.hw-fmt input[value="hpdf"] + span'); pg.wait_for_timeout(100)
    assert pg.evaluate("hwOutFmt()") == 'hpdf' and pg.evaluate("localStorage.getItem('hwOutFmt')") == 'hpdf'
    for how, nh in (('each', 2), ('one', 1)):
      f, zb = get(how, '변환용_' + how)
      zz = zipfile.ZipFile(io.BytesIO(zb)); names = zz.namelist(); print('  묶음:', names)
      assert f.endswith('.zip') and sum(n.endswith('.hwpx') for n in names) == nh and 'PDF로 변환.bat' in names and '읽어 주세요.txt' in names, names
      bat = zz.read('PDF로 변환.bat'); txt = zz.read('읽어 주세요.txt')
      head, body = bat.split(b'#HP_BODY', 1)
      assert not bat.startswith(b'\xef\xbb\xbf') and bat.count(b'#HP_BODY') == 1            # BOM 없음 · 표시는 본문 한 곳
      assert all(c < 128 for c in head) and head.rstrip().endswith(b'exit /b')                    # 배치 머리는 영문만, exit /b 로 끝
      assert bat.count(b'\n') == bat.count(b'\r\n') and b"IndexOf('#HP_'+'BODY')" in head         # 줄 끝 CRLF
      ps = body.decode('utf-8')
      assert ps.count('{') == ps.count('}') and ps.count('(') == ps.count(')') and ps.count("'") % 2 == 0 and '`' not in ps and '${' not in ps
      for k in ("HWPFrame.HwpObject", "RegisterModule('FilePathCheckDLL', 'FilePathCheckerModule')", ".SaveAs($pdf, 'PDF', '')", "FileSaveAsPdf", ".Clear(1)", ".Quit()", "Convert-HwpxToPdf\r\n"): assert k in ps, k
      assert txt.startswith(b'\xef\xbb\xbf') and ('한글 파일(.hwpx) %d개' % nh) in txt.decode('utf-8-sig')
    open(os.path.join(OUT, 'PDF로 변환.bat'), 'wb').write(bat)
    print('  변환 실행 파일:', len(bat), '바이트 · 머리', len(head.splitlines()), '줄 · 본문', len(ps.splitlines()), '줄')
    print('errors', errs); b.close()
finally: srv.kill()
