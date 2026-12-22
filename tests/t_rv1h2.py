import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv=start(target(), 8781)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1500,'height':1000}); route(ctx); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8781/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ setMode('edit'); render(); await new Promise(r=>setTimeout(r,300)); wsetNow().name='빈 기안'; work.ym='2026-07'; saveWork(); render(); }"""); pg.wait_for_timeout(400)
    pg.click('#navReview'); pg.wait_for_timeout(700)
    print('빈 기안:', pg.evaluate("[gianCurName(), document.getElementById('rvMonths').hidden?'띠 숨김':'띠 '+document.querySelectorAll('#rvMonths .tl-c').length]"))
    pg.click('#navReg'); pg.wait_for_timeout(400)
    pg.evaluate("""()=>{ work.lessons['2026-05']=[{name:'김가',school:'가초',program:'코딩',dates:'2',time:'13:50~14:50',amt:'40,000',per:'1'}]; work.roster=[{name:'김가',jumin:'9001011234567'}]; work.ym='2026-07'; saveWork(); render(); }"""); pg.wait_for_timeout(300)
    # 자료 등록 안에서 빈 달 누르기는 그대로(옮기지 않음)
    pg.click('#edMonths [data-tl="2026-08"]'); pg.wait_for_timeout(300); print('자료 등록 빈 달 클릭 → ym:', pg.evaluate("work.ym"))
    pg.click('#navPay'); pg.wait_for_timeout(700)
    print('지급 청구로:', pg.evaluate("[mode, work.ym, srcInternal]"), pg.inner_text('#msg')[:60])
    print('errors', errs); b.close()
finally: srv.kill()
