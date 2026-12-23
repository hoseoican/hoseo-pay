"""통장 사본(13e): 강사 명부 통장 사본 칸 → 창에서 그림 넣기 · 돌리기 · 저장(같은 강사 다른 기안에도 함께) → 개인별 지급신청서 「통장 사본」 쪽에 그림(JPG)
통장 사본이 없는 강사는 저장 전 확인 창에 알림, 지우기는 확인 창, 동기화용 명부에서는 'sg:해시'로 떼어 냄(19b)"""
import sys, os, re, zipfile, io; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
img = os.path.join(OUT, 'bank_fake.png'); im = Image.new('RGB', (900, 600), 'white'); dr = ImageDraw.Draw(im)
dr.rectangle([20, 20, 880, 580], outline='black', width=6); dr.rectangle([60, 80, 500, 140], fill=(40, 60, 160)); im.save(img)
srv = start(target(), 8811)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1500, 'height': 1000}, accept_downloads=True); route(ctx); pg = ctx.new_page(); errs = []; dlg = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dlg.append(d.message), d.accept()))
    pg.goto('http://localhost:8811/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ localStorage.setItem('biz','nb'); setMode('edit'); await new Promise(r=>setTimeout(r,300)); }""")
    pg.set_input_files('#cardFile', [os.path.join(FIX, 'card_a.pdf'), os.path.join(FIX, 'card_c.pdf')])
    pg.wait_for_selector('#tmDlg.cardd[open]', timeout=30000); pg.click('#cdOk'); pg.wait_for_timeout(800)
    pg.evaluate("""()=>{ work.lessons['2026-11']=[{name:'홍길동',school:'가상학교',program:'[창의과학] 가나다 과학 교실',dates:'20, 21',time:'08:30~09:30',amt:'',per:'',sName:'김철수',sDates:'',sTime:'',sAmt:''}];
      work.ym='2026-11'; saveWork(); ROS.view='cur'; editView='ros'; render(); }"""); pg.wait_for_timeout(500)
    # 같은 강사가 든 다른 기안(같은 사업)
    pg.evaluate("""()=>{ const r = work.roster.find(x=>x.name==='홍길동'); wsets.list.push({ id: 'tb2', biz: 'nb', name: '12월 다른 기안', work: { ym: '2026-12', mainLabel: '주강사', proj: '', roster: [{ ...r, sig: undefined }], lessons: {} }, state: null }); wsetsPersist(); poolRefresh(); render(); }""")
    pg.wait_for_timeout(300)
    j = pg.evaluate("work.roster.findIndex(x=>x.name==='홍길동')")
    pg.evaluate(f"()=>document.querySelector('[data-act=bkEdit][data-i=\"{j}\"]').click()"); pg.wait_for_selector('#tmDlg.bkd[open]')
    pg.set_input_files('#bsFile', img); pg.wait_for_timeout(800)
    pg.click('[data-cr="full"]'); pg.click('[data-cr="right"]'); pg.wait_for_timeout(300)
    pg.click('#bsOk'); pg.wait_for_timeout(800)
    print('확인 창:', dlg[-1].replace('\n', ' / ')); assert '기안 2곳' in dlg[-1]
    s = pg.evaluate("""[work.roster.find(x=>x.name==='홍길동').bk.slice(0,15), work.roster.find(x=>x.name==='홍길동').bkW, work.roster.find(x=>x.name==='홍길동').bkH,
      wsets.list.find(w=>w.id==='tb2').work.roster[0].bk === work.roster.find(x=>x.name==='홍길동').bk, work.roster.find(x=>x.name==='홍길동').bk.length,
      document.querySelector('[data-act=bkEdit][data-i="%d"]').textContent]""" % j)
    print('저장:', s); assert s[0] == 'data:image/jpeg' and s[1] == 600 and s[2] == 900 and s[3] and s[4] < 500000 and '넣음' in s[5]
    # 동기화용: 그림은 따로 떼어 냄
    s = pg.evaluate("""async()=>{ const L = await dbsLocal(); const ws = [...L.values()].find(l=>l.key && l.key.startsWith('ws|')); return null; }""")
    s = pg.evaluate("""async()=>{ const out = []; const w = await dbsSigOut(work, 'nb', async (k, o) => out.push(k)); return [w.roster.find(x=>x.name==='홍길동').bk.slice(0,3), out.filter(k=>k.startsWith('sg|')).length]; }""")
    print('동기화용 명부:', s); assert s[0] == 'sg:' and s[1] >= 1
    # 개인별 지급신청서: 통장 사본 쪽에 그림
    pg.click('#navReview'); pg.wait_for_timeout(700)
    pg.evaluate("(()=>{ const r=document.querySelector('#modes input[value=\"app\"]'); r.checked=true; r.dispatchEvent(new Event('change')); })()"); pg.wait_for_timeout(900)
    dlg.clear()
    with pg.expect_download(timeout=30000) as d: pg.evaluate("exportHwpOut('each')")
    f = os.path.join(OUT, 'bank_out.zip'); d.value.save_as(f)
    print('확인 창:', [m[:160].replace('\n', ' / ') for m in dlg if '통장' in m]); assert any('통장 사본 없음' in m and '김철수' in m for m in dlg)
    zz = zipfile.ZipFile(f); res = {}
    for n in zz.namelist():
      z = zipfile.ZipFile(io.BytesIO(zz.read(n))); names = z.namelist(); hpf = z.read('Contents/content.hpf').decode()
      X = ''.join(z.read(x).decode() for x in names if re.match(r'Contents/section\d+\.xml$', x))
      res[n[:3]] = ([x for x in names if x.startswith('BinData/hbk')], 'image/jpg' in hpf, len(re.findall(r'binaryItemIDRef="hbk\d+"', X)), 'treatAsChar="1"' in X)
    print('신청서:', res)
    hong = next(v for k, v in res.items() if k.startswith('홍')); kim = next(v for k, v in res.items() if k.startswith('김'))
    assert hong[0] and hong[1] and hong[2] == 1 and hong[3] and not kim[0] and kim[2] == 0
    # 지우기(확인 창) → 두 기안 모두에서
    pg.evaluate("()=>{ setMode('edit'); ROS.view='cur'; editView='ros'; render(); }"); pg.wait_for_timeout(400)
    pg.evaluate(f"()=>document.querySelector('[data-act=bkEdit][data-i=\"{j}\"]').click()"); pg.wait_for_selector('#tmDlg.bkd[open]')
    pg.click('#bsDel'); pg.wait_for_timeout(500)
    s = pg.evaluate("[!!work.roster.find(x=>x.name==='홍길동').bk, !!wsets.list.find(w=>w.id==='tb2').work.roster[0].bk]"); print('지운 뒤:', s, '|', dlg[-1][:40]); assert s == [False, False]
    print('errors', errs); assert not errs; b.close()
finally: srv.kill()
