"""응답 시간 상자(19d): 관리자만 보임, 로그인 · 동기화는 실행 + 회선, 화면 전환은 실행만(회선 –), 누르면 최근 5건, 담당자에게는 안 보임 (가짜 자료 · 가짜 서버)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT
from fakesupa import Supa
from playwright.sync_api import sync_playwright
S = Supa()
CFG = """()=>{ $('gateCfg').click(); $('dbUrl').value = 'https://fakeprojectid0000abcd.supabase.co'; $('dbKey').value = 'sb_publishable_fake'; $('dbPass').value = 'test-pass-1234'; $('dbSave').click(); }"""
LOGIN = "([n, p]) => { $('lgName').value = n; $('lgPw').value = p; $('lgGo').click(); }"
BOX = "[!$('perfBox').hidden, $('perfNow').innerText.replace(/\\n/g, ' / '), $('perfList').hidden, $('perfList').innerText.split('\\n').length]"
srv = start(target(), 8803)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    def pc():
        ctx = b.new_context(); route(ctx, gate=True); ctx.route(S.URL + '/**', S.handle); pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept()); pg.goto('http://localhost:8803/index.html'); pg.wait_for_timeout(1500); return pg
    a = pc(); a.evaluate(CFG); a.wait_for_timeout(600); a.evaluate(LOGIN, ['김관리', 'admin-pw-1234']); a.wait_for_timeout(3500)
    r = a.evaluate(BOX); print('관리자 로그인 뒤:', r); assert r[0] and '실행:' in r[1] and '회선:' in r[1] and '회선: –' not in r[1] and r[2]
    a.evaluate("()=>{ document.querySelector('#modes input[value=stat]').click(); }"); a.wait_for_timeout(800)
    r = a.evaluate(BOX); print('화면 전환 뒤:', r); assert '회선: –' in r[1]
    a.evaluate("dbSync(true)"); a.wait_for_timeout(1500)
    a.evaluate("()=>$('perfBox').click()"); a.wait_for_timeout(200); r = a.evaluate(BOX); txt = a.evaluate("$('perfList').innerText")
    print('펼침:', r[2] is False, '|', txt.replace('\n', ' / ')); assert not r[2] and '로그인' in txt and '화면 · 처리 현황' in txt and '동기화' in txt
    a.screenshot(path=os.path.join(OUT, 'perf_open.png'))
    a.evaluate("()=>{ document.querySelector('[data-acc=staff]').click(); }"); a.wait_for_timeout(700)
    a.evaluate("()=>{ $('stNewName').value='이담당'; $('stNewRole').value='editor'; $('stNewBiz').querySelectorAll('input').forEach(c => c.checked = c.value === 'nb'); $('stAddBtn').click(); }"); a.wait_for_timeout(1500)
    e = pc(); e.evaluate(CFG); e.wait_for_timeout(600); e.evaluate(LOGIN, ['이담당', '0000']); e.wait_for_timeout(1500)
    e.evaluate("()=>{ $('pwNew').value='editor-pw-1'; $('pwNew2').value='editor-pw-1'; $('pwSave').click(); }"); e.wait_for_timeout(4000)
    r = e.evaluate(BOX); print('담당자:', r[0], e.evaluate("dbOn()")); assert not r[0] and e.evaluate("dbOn()")
    print('errors', errs); b.close()
finally: srv.kill()
