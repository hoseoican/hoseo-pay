"""수기 입력 백업 암호화: 키 없음 → .xlsx, 키 있음 → _암호화.zip(평문 아님) → 키 없는 PC에서 [복원] 시 키 입력 → 복원. 데이터 백업·수기 백업 창구가 바뀌면 안내"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT
from playwright.sync_api import sync_playwright
MARK = '9001011000009'  # 가짜 개인식별번호
srv = start(target(), 8780)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(accept_downloads=True); route(ctx); pg = ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8780/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("m=>{localStorage.removeItem('bkKey'); work={ym:'2026-06',mainLabel:'주강사',proj:'',roster:[{name:'시험강사',jumin:m}],lessons:{}}; saveWork(); setMode('edit'); render(); bkHintSet();}", MARK)
    print('hint off:', pg.inner_text('#eBkHint')[:12])
    with pg.expect_download() as d: pg.evaluate("$('eBackup').click()")
    print('plain name:', d.value.suggested_filename.endswith('.xlsx'))
    key = pg.evaluate("(()=>{const k=bkKeyNewText(); localStorage.setItem('bkKey',k); bkHintSet(); return k})()")
    print('hint on:', pg.inner_text('#eBkHint'))
    with pg.expect_download() as d: pg.evaluate("$('eBackup').click()")
    nm = d.value.suggested_filename; f = os.path.join(OUT, 'man_enc.zip'); d.value.save_as(f); raw = open(f, 'rb').read()
    print('enc name:', nm.endswith('_암호화.zip'), '| xlsx inside visible:', b'xl/worksheets' in raw, '| btn back:', pg.inner_text('#eBackup'))
    # 데이터 백업 파일(암호화)을 수기 [복원]에 넣으면 안내
    with pg.expect_download() as d2: pg.evaluate("$('bkBtn').click(); $('bkNow').click()")
    f2 = os.path.join(OUT, 'data_enc.zip'); d2.value.save_as(f2); pg.evaluate("$('bkDlg').close()")
    pg.set_input_files('#eFile', f2); pg.wait_for_timeout(800)
    print('data→manual:', pg.inner_text('#bkMsg')[:20]); pg.evaluate("$('bkDlg').close()")
    # 수기 백업을 데이터 복원에 넣으면 안내
    pg.evaluate("$('bkBtn').click()"); pg.set_input_files('#bkFile', f); pg.wait_for_timeout(800)
    print('manual→data:', pg.inner_text('#bkMsg')[:30]); pg.evaluate("$('bkDlg').close()")
    # 키 없는 PC: 자료 비우고 키 지운 뒤 복원
    pg.evaluate("localStorage.removeItem('bkKey'); work={ym:'2026-06',mainLabel:'주강사',proj:'',roster:[],lessons:{}}; saveWork(); render();")
    pg.set_input_files('#eFile', f); pg.wait_for_timeout(800)
    print('ask open:', pg.evaluate("$('bkDlg').open"), pg.is_visible('#bkAsk'))
    pg.fill('#bkAskIn', pg.evaluate("bkKeyNewText()")); pg.click('#bkAskOk'); pg.wait_for_timeout(500)
    print('wrong key:', pg.inner_text('#bkMsg')[:25])
    pg.fill('#bkAskIn', key); pg.click('#bkAskOk'); pg.wait_for_timeout(1000)
    print('restored:', pg.evaluate("(work.roster[0]||{}).jumin") == MARK, '| dlg closed:', not pg.evaluate("$('bkDlg').open"), '| key saved:', pg.evaluate("localStorage.getItem('bkKey')") == key)
    print('errors', errs); b.close()
finally: srv.kill()
