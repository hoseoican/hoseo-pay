import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv=start(target(), 8773)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1400,'height':900}); route(ctx); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8773/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ setMode('edit'); await new Promise(r=>setTimeout(r,300));
      for (const m of ['03','04','05','06','07']) work.lessons['2026-'+m]=[{name:'홍길동',school:'가초등학교',program:'코딩',dates:'2, 9',time:'13:50~14:50',amt:'40,000',per:'1'}];
      work.ym='2026-05'; saveWork(); render(); }"""); pg.wait_for_timeout(400)
    w0=pg.evaluate("Math.round(document.querySelector('#edMonths .tl-c').getBoundingClientRect().width)")
    # ⋯ 메뉴 → 운영 기간
    pg.click('#gsBtn'); pg.click('#gianBar .gs-row.on [data-gmenu]'); pg.click('[data-gact="per"]'); pg.wait_for_timeout(300)
    pg.fill('#prF','2026-03'); pg.fill('#prT','2026-07'); pg.click('#tmOk'); pg.wait_for_timeout(600)
    w1=pg.evaluate("Math.round(document.querySelector('#edMonths .tl-c').getBoundingClientRect().width)")
    print('메뉴로 저장:', pg.evaluate("HIST.period"), '| 칸 너비 전/후:', w0, w1)
    pg.locator('#edMonths').screenshot(path=os.path.join(OUT, 'per.png'))
    print('errors', errs); b.close()
finally: srv.kill()
