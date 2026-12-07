import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv=start(target(), 8783)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1500,'height':1000}); route(ctx); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8783/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ setMode('edit'); render(); await new Promise(r=>setTimeout(r,300));
      const w=wsetNow(); w.name='1학기(초등학교)'; work.proj=w.name; work.mainLabel='보조강사'; work.roster=[{name:'김가',jumin:'9001011234567'}];
      work.lessons={}; for (const m of ['03','04','05','06']) work.lessons['2026-'+m]=[{name:'김가',school:'가초등학교',program:'코딩 '+m,dates:'2, 9',time:'13:50~14:50',amt:'40,000',per:'1'}];
      work.ym='2026-06'; saveWork(); render(); }"""); pg.wait_for_timeout(400)
    pg.click('#navReview'); pg.wait_for_timeout(500); pg.click('#revFlow [data-rev="days"]'); pg.wait_for_timeout(600)
    st=lambda: pg.evaluate("[$('sheet').value, document.querySelectorAll('#paper table tbody tr').length, (document.getElementById('paper').innerText.match(/코딩 \\d\\d/)||[''])[0], document.getElementById('dropText').innerText]")
    print('6월 출강 내역:', st())
    for k in ['2026-05','2026-03']:
      pg.click(f'#rvMonths [data-rvm="{k}"]'); pg.wait_for_timeout(700); print(k, '띠 클릭 →', st())
    pg.click('#revFlow [data-rev="info"]'); pg.wait_for_timeout(500); pg.click('#rvMonths [data-rvm="2026-04"]'); pg.wait_for_timeout(700)
    print('인적사항에서 4월 →', pg.evaluate("[$('sheet').value, document.querySelectorAll('#paper table tbody tr').length]"))
    print('errors', errs); b.close()
finally: srv.kill()
