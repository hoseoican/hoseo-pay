"""화면 점검(회귀 시험 아님): 로그인 · 연결 설정 · 새 비밀번호 · 직원 관리 · 사업 관리 창과 계정 단추를 axe-core(WCAG 2 AA)로 검사하고,
긴 이름 · 직원 40명 · 좁은 폭(1280 · 1000 · 390)에서 창이 화면 밖으로 넘치는지 확인.  python3 tests/audit_auth.py"""
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, L
from fakesupa import Supa
from playwright.sync_api import sync_playwright
AXE = open(os.path.join(L, 'axe-core/axe.min.js')).read(); S = Supa()
RUN = """async sel => { const r = await axe.run(sel, {runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa']}); return r.violations.map(v => v.id + ': ' + v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ') + ' — ' + (v.nodes[0].any[0] || v.nodes[0].all[0] || {message: ''}).message); }"""
OVER = """sel => { const e = document.querySelector(sel), r = e.getBoundingClientRect(); return [Math.round(r.width), innerWidth, e.scrollWidth > e.clientWidth + 1, r.right > innerWidth + 1 || r.left < -1]; }"""
srv = start(target(), 8798); bad = 0
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    for w in (1280, 1000, 390):
        ctx = b.new_context(viewport={'width': w, 'height': 800}); route(ctx, gate=True); ctx.route(S.URL + '/**', S.handle); pg = ctx.new_page(); pg.on('dialog', lambda d: d.accept())
        pg.goto('http://localhost:8798/index.html'); pg.wait_for_timeout(1200); pg.add_script_tag(content=AXE)
        def check(name, sel, shot=None):
            global bad
            v = pg.evaluate(RUN, sel); o = pg.evaluate(OVER, sel); bad += len(v) + (1 if o[2] or o[3] else 0)
            print(f'  [{w}] {name}: 위반 {len(v)} · 너비 {o[0]}/{o[1]} · 안 넘침 {not o[2] and not o[3]}'); [print('     -', x) for x in v]
            if shot: pg.screenshot(path=os.path.join(OUT, f'audit_{shot}_{w}.png'))
        check('로그인 화면(처음 쓰는 PC)', '#gate', 'setup')
        pg.evaluate("()=>{ $('gateCfg').click(); }"); pg.wait_for_timeout(300); check('연결 설정', '#dbDlg', 'cfg')
        pg.evaluate("()=>{ $('dbUrl').value = 'https://fakeprojectid0000abcd.supabase.co'; $('dbKey').value = 'sb_publishable_fake'; $('dbPass').value = '시험용암호문구1234'; $('dbSave').click(); }"); pg.wait_for_timeout(600)
        pg.evaluate("()=>{ lsSetJson('lgRecent', ['남궁민수황보제갈선우독고', '김가', 'Maximilian Alexander']); lgRecentDraw(); $('lgCaps').hidden = false; lgErr('lgErr', '이름 또는 비밀번호가 맞지 않습니다.'); }"); pg.wait_for_timeout(300); check('로그인 화면(최근 3명 · 오류)', '#gate', 'login')
        pg.evaluate("([n, p]) => { $('lgName').value = n; $('lgPw').value = p; $('lgGo').click(); }", ['김관리', 'admin-pw-1234']); pg.wait_for_timeout(2500)
        if w == 1280:   # 직원 40명 · 긴 이름
            import uuid
            for i in range(40):
                u = str(uuid.uuid4()); S.staff[u] = {'uid': u, 'name': ('남궁민수황보제갈선우독고탁' if i % 7 == 0 else '직원') + str(i), 'role': ['editor', 'viewer', 'admin'][i % 3], 'biz': [['nb'], ['aisw'], ['nb', 'aisw'], []][i % 4], 'active': i % 5 != 0, 'must_change': i % 4 == 0, 'init_pw': None}
        check('계정 단추(로그인 후)', '.sidefoot')
        pg.evaluate("()=>{ $('dbBtn').click(); }"); pg.wait_for_timeout(300); check('계정 메뉴', '.accwrap', 'menu')
        pg.evaluate("()=>{ document.querySelector('[data-acc=staff]').click(); }"); pg.wait_for_timeout(900); check('직원 관리(41명)', '#stDlg', 'staff')
        pg.evaluate("()=>{ $('stDlg').close(); document.querySelector('[data-acc=biz]').click(); }"); pg.wait_for_timeout(300)
        pg.evaluate("()=>{ $('bmAdd').click(); $('bm_name').value = '아주 긴 이름의 시험 사업 '.repeat(4); }"); check('사업 관리(추가)', '#bmDlg', 'biz')
        pg.evaluate("()=>{ $('bmDlg').close(); pwOpen(false); lgErr('pwErr', '두 칸의 비밀번호가 서로 다릅니다'); }"); pg.wait_for_timeout(300); check('비밀번호 변경', '#pwDlg', 'pw')
        pg.evaluate("()=>{ $('pwDlg').close(); DB.me.role = 'viewer'; dbBizAllow(); }"); check('열람 전용 띠', '#roBand')
        ctx.close()
    b.close()
finally: srv.kill()
print('걸린 것', bad)
