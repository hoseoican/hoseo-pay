# 수기 입력 자료로 주요 파일을 모두 저장해 보고, 받은 파일이 열리는지(엑셀·zip) 확인
import sys, os, zipfile; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT
from playwright.sync_api import sync_playwright
srv = start(target(), 8790)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1500, 'height': 1000}, accept_downloads=True); route(ctx); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8790/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ setMode('edit'); render(); await new Promise(r=>setTimeout(r,300));
      work.roster=[{name:'김가',jumin:'9001011234567',org:'프리랜서',tel:'010-1111-2222',bank:'국민',acct:'123-45-678',addr:'충남 천안시 동남구 1, 101호'},{name:'이나',jumin:'9002022234567',tel:'010-3333-4444',bank:'농협',acct:'301-0000-1111',addr:'충남 아산시 2'}];
      work.lessons={'2026-06':[{name:'김가',school:'가초등학교',program:'코딩',dates:'2, 9, 16',time:'13:50~14:50',amt:'40,000',per:'1',sName:'이나',sDates:'2, 9',sTime:'13:50~14:50',sAmt:'20,000'}]};
      work.ym='2026-06'; saveWork(); render(); }""")
    pg.wait_for_timeout(500); pg.click('#navReview'); pg.wait_for_timeout(700)
    def save(label, mode, fn):
      if mode: pg.evaluate(f"(()=>{{ const r=document.querySelector('#modes input[value=\"{mode}\"]'); r.checked=true; r.dispatchEvent(new Event('change')); }})()"); pg.wait_for_timeout(700)
      with pg.expect_download(timeout=30000) as d: pg.evaluate(fn)
      f = os.path.join(OUT, 'exp_' + label + os.path.splitext(d.value.suggested_filename)[1]); d.value.save_as(f)
      ok = zipfile.is_zipfile(f); n = len(zipfile.ZipFile(f).namelist()) if ok else 0
      print(f'{label}: {d.value.suggested_filename} · {os.path.getsize(f)//1024}KB · {"zip OK" if ok else "zip 아님"} ({n}개)')
    save('출강내역', 'days', 'exportExcel()')
    save('통합', 'info', 'exportAll()')
    save('일괄등록', 'pay', 'exportPay()')
    save('증빙', 'app', 'exportApp()')
    save('인력등록', 'reg', 'exportReg()')
    save('취득신고', 'acq', 'exportAcq()')
    save('한글신청서', 'app', "exportHwpOut('one')")
    print('메시지:', pg.inner_text('#msg')[:80])
    print('errors', errs); b.close()
finally: srv.kill()
