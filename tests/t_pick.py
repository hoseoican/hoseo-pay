import sys, subprocess, time
from playwright.sync_api import sync_playwright
import os; d = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', d], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    def run(ls):
      ctx = b.new_context(); pg = ctx.new_page()
      errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
      pg.goto('http://localhost:8765/index.html')
      if ls is not None:
        pg.evaluate(f"localStorage.setItem('pickSave','{ls}')"); pg.reload()
      pg.wait_for_timeout(800)
      r = pg.evaluate("[typeof showSaveFilePicker, document.getElementById('pick').checked, document.getElementById('pick').disabled, APP_VERSION]")
      ctx.close(); return r, errs
    for ls in [None, '0', '1']:
      print('pickSave=', ls, '->', *run(ls))
    # 켜고 끄기 기억
    ctx = b.new_context(); pg = ctx.new_page(); pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(500)
    pg.evaluate("document.getElementById('pick').scrollIntoView()")
    pg.evaluate("const c=document.getElementById('pick'); c.checked=true; c.dispatchEvent(new Event('change'))")
    pg.reload(); pg.wait_for_timeout(500)
    print('after turning on + reload:', pg.evaluate("document.getElementById('pick').checked"))
    b.close()
finally:
  srv.kill()
