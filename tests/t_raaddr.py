import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv=start(target(), 8788)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1500,'height':1000}); route(ctx); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8788/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ setMode('edit'); render(); await new Promise(r=>setTimeout(r,300)); work.roster=[{name:'가나다',jumin:'9001012234567',tel:'010-9',bank:'우리',acct:'999',addr:'충남 아산시 배방읍 호서로 79번길 20, 101동 1001호'},{name:'정마',jumin:'',tel:'',bank:'',acct:'',addr:''}]; editView='ros'; ROS.view='all'; saveWork(); render(); }""")
    pg.wait_for_timeout(500)
    print(pg.evaluate("[[...document.querySelectorAll('.ra-t thead th')].map(t=>t.innerText).join('|'), ...[...document.querySelectorAll('.ra-t tbody tr')].map(r=>[...r.cells].map(c=>c.innerText).join('|'))]"))
    pg.locator('.ra-t').screenshot(path=os.path.join(OUT, 'raaddr.png'))
    print('errors', errs); b.close()
finally: srv.kill()
