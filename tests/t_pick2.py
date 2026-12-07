import sys, subprocess, time
from playwright.sync_api import sync_playwright
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8766', '-d', (sys.argv[1] if len(sys.argv) > 1 else __import__('os').path.dirname(__import__('os').path.dirname(__import__('os').path.abspath(__file__))))], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(accept_downloads=True); pg = ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8766/index.html'); pg.wait_for_timeout(800)
    print('libs:', pg.evaluate("[typeof XLSX, typeof ExcelJS, typeof JSZip]"))
    with pg.expect_download() as dl:
      pg.evaluate("downloadXlsx(new Uint8Array([80,75,3,4]), '시험 파일')")
    print('download:', dl.value.suggested_filename)
    pg.wait_for_timeout(500)
    print('info:', pg.evaluate("document.getElementById('saveInfo').innerText")[:90])
    print('errors:', errs)
    b.close()
finally: srv.kill()
