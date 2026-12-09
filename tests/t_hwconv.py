"""개인별 지급신청서 저장 형식: 한글(HWPX) / PDF · 한글 변환(한글 파일 + 「PDF로 변환.bat」 + 안내 묶음)
변환 실행 파일은 윈도우·한글이 있어야 돌아가므로 여기서는 묶음 구성과 파일 형식만 본다(가짜 자료)"""
import sys, os, re, zipfile, io; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv = start(target(), 8784)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1500, 'height': 1000}, accept_downloads=True); route(ctx); pg = ctx.new_page(); errs = []; dlg = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dlg.append(d.message[:120]), d.accept()))
    pg.goto('http://localhost:8784/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ localStorage.setItem('biz','nb'); localStorage.setItem('hwOutFmt','pdf'); setMode('edit'); await new Promise(r=>setTimeout(r,300)); }""")
    pg.reload(); pg.wait_for_timeout(1500)
    pg.evaluate("setMode('edit')"); pg.wait_for_timeout(300)
    pg.set_input_files('#cardFile', [os.path.join(FIX, 'card_a.pdf'), os.path.join(FIX, 'card_c.pdf')])
    pg.wait_for_selector('#tmDlg.cardd[open]', timeout=30000); pg.click('#cdOk'); pg.wait_for_timeout(800)
    pg.evaluate("""()=>{ work.lessons['2026-11']=[{name:'홍길동',school:'호서대학교 KTX캠퍼스 203호',program:'[창의과학] 가나다 과학 교실',dates:'20, 21',time:'08:30~09:30, 16:30~17:30',amt:'',per:'',sName:'김철수',sDates:'',sTime:'',sAmt:''}];
      work.ym='2026-11'; saveWork(); render(); }""")
    pg.wait_for_timeout(500); pg.click('#navReview'); pg.wait_for_timeout(700)
    pg.evaluate("(()=>{ const r=document.querySelector('#modes input[value=\"app\"]'); r.checked=true; r.dispatchEvent(new Event('change')); })()"); pg.wait_for_timeout(900)
    # 저장 형식은 두 가지. 예전 「PDF · 바로 저장」(pdf) 설정이 남아 있으면 PDF · 한글 변환으로
    fm = pg.eval_on_selector_all('input[name=hwOutFmt]', 'a=>a.map(r=>r.value+(r.checked?"✓":""))'); print('저장 형식:', fm)
    assert fm == ['hwp', 'hpdf✓'], fm
    assert pg.evaluate("typeof hpPdf + typeof hpPages + typeof hpRenderJpegs") == 'undefined' * 3   # 화면에서 그리던 PDF 기능은 없앰
    def get(how, label):
      with pg.expect_download(timeout=60000) as d: pg.evaluate(f"exportHwpOut('{how}')")
      f = os.path.join(OUT, 'hwconv_' + label + os.path.splitext(d.value.suggested_filename)[1]); d.value.save_as(f)
      print(f'{label}: {d.value.suggested_filename} | {pg.inner_text("#msg")[:150]}'); return d.value.suggested_filename, open(f, 'rb').read()
    # 1) 한글(HWPX): 개인별 = 한글 파일만 든 묶음, 통합 = 한글 파일 하나
    pg.click('.hw-fmt input[value="hwp"] + span'); pg.wait_for_timeout(100)
    assert pg.evaluate("localStorage.getItem('hwOutFmt')") == 'hwp'
    nm, zb = get('each', '한글_each'); names = zipfile.ZipFile(io.BytesIO(zb)).namelist(); print('  묶음:', names)
    assert nm == '인건비 지급 신청서_한글_2026년11월.zip' and len(names) == 2 and all(n.endswith('.hwpx') for n in names), (nm, names)
    nm, hb = get('one', '한글_one')
    assert nm == '인건비 지급 신청서_2026년11월.hwpx' and zipfile.ZipFile(io.BytesIO(hb)).namelist()[0] == 'mimetype', nm
    # 2) PDF · 한글 변환: 한글 파일 + 변환 실행 파일(.bat) + 안내를 묶음으로(개인별·통합 모두)
    pg.click('.hw-fmt input[value="hpdf"] + span'); pg.wait_for_timeout(100)
    assert pg.evaluate("hwOutFmt()") == 'hpdf' and pg.evaluate("localStorage.getItem('hwOutFmt')") == 'hpdf'
    pg.evaluate("void exportHwpOut('each')"); pg.wait_for_timeout(30)
    busy = (pg.inner_text('#hwOutEach'), pg.evaluate("$('hwOutEach').disabled")); pg.wait_for_timeout(2500)
    print('저장 버튼 반응:', busy, '→', pg.inner_text('#hwOutEach')); assert busy == ('저장 중…', True) and pg.inner_text('#hwOutEach') == '개인별 파일(ZIP)'
    for how, nh in (('each', 2), ('one', 1)):
      nm, zb = get(how, '변환용_' + how)
      zz = zipfile.ZipFile(io.BytesIO(zb)); names = zz.namelist(); print('  묶음:', names)
      assert nm == '인건비 지급 신청서_PDF변환용_2026년11월.zip' and sum(n.endswith('.hwpx') for n in names) == nh and 'PDF로 변환.bat' in names and '읽어 주세요.txt' in names, (nm, names)
      assert 'PDF로 변환.bat' in pg.inner_text('#msg')
      bat = zz.read('PDF로 변환.bat'); txt = zz.read('읽어 주세요.txt')
      head, body = bat.split(b'#HP_BODY', 1)
      assert not bat.startswith(b'\xef\xbb\xbf') and bat.count(b'#HP_BODY') == 1            # BOM 없음 · 표시는 본문 한 곳
      assert all(c < 128 for c in head) and head.rstrip().endswith(b'exit /b')                # 배치 머리는 영문만, exit /b 로 끝
      assert bat.count(b'\n') == bat.count(b'\r\n') and b"IndexOf('#HP_'+'BODY')" in head     # 줄 끝 CRLF
      ps = body.decode('utf-8')
      assert ps.count('{') == ps.count('}') and ps.count('(') == ps.count(')') and ps.count("'") % 2 == 0 and '`' not in ps and '${' not in ps
      for k in ("HWPFrame.HwpObject", "RegisterModule('FilePathCheckDLL', 'FilePathCheckerModule')", ".SaveAs($pdf, 'PDF', '')", "FileSaveAsPdf", ".Clear(1)", ".Quit()", "Convert-HwpxToPdf\r\n"): assert k in ps, k
      assert txt.startswith(b'\xef\xbb\xbf') and ('한글 파일(.hwpx) %d개' % nh) in txt.decode('utf-8-sig') and '바로 저장' not in txt.decode('utf-8-sig')
    print('  변환 실행 파일:', len(bat), '바이트 · 머리', len(head.splitlines()), '줄 · 본문', len(ps.splitlines()), '줄')
    print('errors', errs); assert not errs; b.close()
finally: srv.kill()
