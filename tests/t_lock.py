"""PC 자료 잠금(07a, 가짜 Supabase): 첫 로그인 때 확인 창 → 백업 파일 → 저장 자료 암호화(암호 문구 · 백업 키도 잠긴 자료로),
「로그인 상태 유지」면 그날 자정까지 다시 열어도 자동, 자정이 지나면 로그인해야 열림(그 전에는 자료를 못 읽음),
틀린 비밀번호는 「맞지 않습니다」, 이 PC에서 처음 여는 계정은 암호 문구로 한 번 열기, 로그아웃하면 다시 잠김 (가짜 자료)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target
from fakesupa import Supa
from playwright.sync_api import sync_playwright
S = Supa()
SEED = """async()=>{
  const w = {ym: '2026-11', mainLabel: '주강사', proj: '초등 기안', roster: [{name: '홍길동', jumin: '9001011234567', acct: '111-222-333'}], lessons: {}};
  await idb.set('workSets', {cur: 'w1', curBy: {nb: 'w1'}, list: [{id: 'w1', biz: 'nb', name: '초등 기안', work: w, state: null}]}, true);
  await idb.set('workData', w, true);
  await idb.set('dbuf:x', new Uint8Array([1, 2, 3, 250]).buffer, true);
  localStorage.setItem('bkKey', bkKeyNewText());
}"""
CFG = """()=>{ $('gateCfg').click(); $('dbUrl').value = 'https://fakeprojectid0000abcd.supabase.co'; $('dbKey').value = 'sb_publishable_fake'; $('dbPass').value = '시험용암호문구1234'; $('dbSave').click(); }"""
LOGIN = "([n, p]) => { $('lgName').value = n; $('lgPw').value = p; $('lgGo').click(); }"
ST = """async()=>({ locked: LK.wrapped && !LK.key, lg: !$('gate').hidden && !$('lgForm').hidden, lk: !$('gate').hidden && !$('lkForm').hidden, gate: !$('gate').hidden,
  err: $('lgErr').textContent, lkErr: $('lkErr').textContent,
  ws: LK.wrapped && !LK.key ? null : ((await idb.get('workSets')) || {list: []}).list.map(x => x.name) })"""
RAW = """async()=>{ const a = await idb.raw('workSets'), b = await idb.raw('dbuf:x'), s = await idb.raw('lk:sec');
  return [!!(a && a.__lk), !!(b && b.__lk), !!(s && s.__lk), localStorage.getItem('dbPass'), localStorage.getItem('bkKey'), !!localStorage.getItem('lkWrap'), !!localStorage.getItem('lkDay'), JSON.stringify(a).includes('9001011234567')]; }"""
srv = start(target(), 8819)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); errs = []; dialogs = []
    ctx = b.new_context(viewport={'width': 1280, 'height': 860}, accept_downloads=True); route(ctx, gate=True); ctx.route(S.URL + '/**', S.handle)
    downloads = []
    def page():
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dialogs.append(d.message), d.accept()))
        pg.on('download', lambda d: downloads.append(d.suggested_filename)); pg.goto('http://localhost:8819/index.html'); pg.wait_for_timeout(1500); return pg
    a = page(); a.evaluate(SEED); a.reload(); a.wait_for_timeout(1500)
    a.evaluate(CFG); a.wait_for_timeout(700)
    a.evaluate(LOGIN, ['김관리', 'admin-pw-1234']); a.wait_for_timeout(5000)
    print('잠금 확인 창:', [m[:40] for m in dialogs], '| 백업 파일:', downloads)
    assert any('로그인 비밀번호로 잠급니다' in m for m in dialogs) and any('잠그기전' in d for d in downloads)
    r = a.evaluate(RAW); print('저장 자료(잠금 뒤):', r)
    assert r[:3] == [True, True, True] and r[3] is None and r[4] is None and r[5] and r[6] and not r[7], '암호화 · 비밀 값 옮김 · 그날 키'
    s = a.evaluate(ST); assert not s['gate'] and s['ws'] == ['초등 기안']
    assert a.evaluate("idb.get('dbuf:x').then(v => [...new Uint8Array(v)])") == [1, 2, 3, 250], '이진 자료도 그대로'
    k = a.evaluate("[lkSecGet('dbPass'), bkKeyText()]"); assert k[0] == '시험용암호문구1234' and k[1].startswith('HPK1-'), k
    # 다시 열기: 그날 키로 자동
    a.reload(); a.wait_for_timeout(3000); s = a.evaluate(ST); print('다시 열기(그날 자정 전):', s['locked'], s['gate'], s['ws']); assert not s['locked'] and not s['gate'] and s['ws'] == ['초등 기안']
    # 자정이 지남 + 창을 새로 엶 → 로그인해야 열림
    a.evaluate("()=>{ const d = JSON.parse(localStorage.getItem('lkDay')); d.until = Date.now() - 1000; localStorage.setItem('lkDay', JSON.stringify(d)); sessionStorage.clear(); }")
    a.close(); a = page(); a.wait_for_timeout(1500)
    s = a.evaluate(ST); print('자정 뒤:', s['locked'], s['lg']); assert s['locked'] and s['lg']
    a.evaluate(LOGIN, ['김관리', 'wrong-pw']); a.wait_for_timeout(1500); s = a.evaluate(ST); print('틀린 비밀번호:', s['err'][:30], s['locked']); assert '맞지 않습니다' in s['err'] and s['locked'] and not s['lk']
    a.evaluate(LOGIN, ['김관리', 'admin-pw-1234']); a.wait_for_timeout(4000); s = a.evaluate(ST); print('로그인 뒤:', s['locked'], s['gate'], s['ws']); assert not s['locked'] and not s['gate'] and s['ws'] == ['초등 기안']
    # 이 PC에서 처음 여는 계정(감싼 키 없음) → 암호 문구로 한 번
    a.evaluate("()=>{ const w = JSON.parse(localStorage.getItem('lkWrap')); w.users = {}; localStorage.setItem('lkWrap', JSON.stringify(w)); localStorage.removeItem('lkDay'); sessionStorage.clear(); }")
    a.close(); a = page(); a.wait_for_timeout(1500)
    a.evaluate(LOGIN, ['김관리', 'admin-pw-1234']); a.wait_for_timeout(2500); s = a.evaluate(ST); print('처음 여는 계정 → 암호 문구:', s['lk']); assert s['lk'] and s['locked']
    a.screenshot(path=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'lock_form.png'))
    a.fill('#lkPass', '틀린문구1234'); a.click('#lkGo'); a.wait_for_timeout(1500); assert '맞지 않습니다' in a.evaluate(ST)['lkErr']
    a.fill('#lkPass', '시험용암호문구1234'); a.click('#lkGo'); a.wait_for_timeout(5000)
    s = a.evaluate(ST); w = a.evaluate("Object.keys(JSON.parse(localStorage.getItem('lkWrap')).users)"); print('암호 문구로 연 뒤:', s['locked'], s['gate'], s['ws'], w)
    assert not s['locked'] and not s['gate'] and s['ws'] == ['초등 기안'] and w == ['김관리']
    # 로그아웃 → 다시 잠김
    a.evaluate("()=>ACC_ACT.out()"); a.wait_for_timeout(2500); s = a.evaluate(ST); print('로그아웃 뒤:', s['locked'], s['lg']); assert s['locked'] and s['lg']
    print('errors', errs); assert not errs; b.close()
finally: srv.kill()
