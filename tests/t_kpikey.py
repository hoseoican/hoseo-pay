import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv=start(target(), 8777)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(); route(ctx); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8777/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{const H=await histLoad(); H.groups['nb|lec|2026-06']={biz:'nb',part:'lec',ym:'2026-06',files:[],specs:{'a':{at:'x',rows:[{name:'김',amt:100000,it:0,lt:0,ins1:0,ins2:0,net:100000}]}}}; await histSave(); STAT.ym='2026-06'; setMode('stat'); render();}""")
    pg.wait_for_timeout(800); pg.focus('.st-kpi [data-kpi="ded"]'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    print('Enter →', pg.evaluate("STAT.kpiOpen"), pg.evaluate("document.querySelectorAll('table.st-ded').length")); print('errors',errs); b.close()
finally: srv.kill()
