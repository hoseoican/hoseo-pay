"""로그인 · 역할 · 사업별 접근(가짜 Supabase): 첫 관리자 등록 → 직원 관리에서 담당자(초등돌봄·교육) · 열람자(두 사업) 계정 만들기(초기 비밀번호 0000)
→ 담당자가 0000으로 로그인하면 새 비밀번호 창(바꾸기 전에는 자료를 못 받음) → 자기 사업 자료만 받고 올림, 다른 사업은 사업 선택 줄에서 숨김
→ 열람자는 받기만(고쳐도 안 올라감, 열람 전용 띠) → 틀린 비밀번호는 칸 아래 오류 · 이름 기억 · 최근 로그인 · 로그인 상태 유지 끔 = 창을 닫으면 로그아웃
→ 관리자가 초기화 · 사용 중지하면 그 PC가 끊김, 마지막 관리자는 내릴 수 없음 (가짜 자료)"""
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT
from fakesupa import Supa
from playwright.sync_api import sync_playwright
S = Supa()
SEED = """async()=>{
  const mk = (proj, nm) => ({ym: '2026-11', mainLabel: '주강사', proj, roster: [{name: nm, jumin: '9001011234567'}], lessons: {'2026-11': [{name: nm, school: '가짜초등학교', prog: '가짜 프로그램', dates: '11/3', time: '13:00~15:00', amt: 40000}]}});
  await idb.set('workSets', {cur: 'w1', curBy: {nb: 'w1', aisw: 'w2'}, list: [{id: 'w1', biz: 'nb', name: '초등 기안', work: mk('초등 기안', '홍길동'), state: null}, {id: 'w2', biz: 'aisw', name: '새싹 기안', work: mk('새싹 기안', '김가상'), state: null}]}, true);
  await idb.set('workData', mk('초등 기안', '홍길동'), true);
}"""
CFG = """()=>{ $('gateCfg').click(); $('dbUrl').value = 'https://fakeprojectid0000abcd.supabase.co'; $('dbKey').value = 'sb_publishable_fake'; $('dbPass').value = '시험용암호문구1234'; $('dbSave').click(); }"""
LOGIN = "([n, p]) => { $('lgName').value = n; $('lgPw').value = p; $('lgGo').click(); }"
ST = """async()=>{ const ws = LK.wrapped && !LK.key ? {list: []} : (await idb.get('workSets')) || {list: []};
  return {ws: ws.list.filter(x => x.work && (x.work.roster || []).length).map(x => x.name).sort(), who: $('accName').textContent, sub: $('dbState').textContent, on: dbOn(),
    lg: !$('gate').hidden && !$('lgForm').hidden, pw: !$('pwForm').hidden && (!$('gate').hidden || $('pwDlg').open), gate: !$('gate').hidden, setup: !$('gate').hidden && !$('gateSetup').hidden, off: !$('gateOff').hidden, err: $('lgErr').textContent, biz: [...document.querySelectorAll('#bizSel label')].filter(l => !l.hidden).map(l => l.querySelector('input').value),
    ro: !$('roBand').hidden, note: DB.note || '', bad: !!DB.bad}; }"""
srv = start(target(), 8797)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); errs = []; dialogs = []
    def pc(w=1280):
        ctx = b.new_context(viewport={'width': w, 'height': 860}); route(ctx, gate=True); ctx.route(S.URL + '/**', S.handle); pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dialogs.append(d.message.replace('\n', ' / ')[:90]), d.accept()))
        pg.goto('http://localhost:8797/index.html'); pg.wait_for_timeout(1500); return pg
    def revs(): return {i: x['rev'] for i, x in S.T['pay_store'].items()}
    # 1. 관리자: 첫 등록 → 자료 올림
    a = pc(); a.evaluate(SEED); a.reload(); a.wait_for_timeout(1500)
    s = a.evaluate(ST); print('로그인 전: 로그인 화면', s['gate'], '· 처음 쓰는 PC', s['setup'], '| 뒤쪽 화면 inert', a.evaluate("$('app').inert")); assert s['gate'] and s['setup'] and a.evaluate("$('app').inert")
    a.screenshot(path=os.path.join(OUT, 'auth_0_setup.png'))
    a.evaluate(CFG); a.wait_for_timeout(600); s = a.evaluate(ST); assert s['lg'], '연결 설정을 저장하면 로그인 창'
    a.screenshot(path=os.path.join(OUT, 'auth_1_login.png'))
    a.evaluate(LOGIN, ['김관리', 'short']); a.wait_for_timeout(1200); s = a.evaluate(ST); print('첫 관리자 · 짧은 비밀번호:', s['err']); assert '8자 이상' in s['err'] and s['lg']
    a.evaluate(LOGIN, ['김관리', 'admin-pw-1234']); a.wait_for_timeout(3500)
    s = a.evaluate(ST); assert not s['gate'] and not a.evaluate("$('app').inert"), '로그인하면 로그인 화면이 사라짐'
    print('관리자:', s['who'], '|', s['sub'], '| 확인 창', [d for d in dialogs if '첫 관리자' in d][:1])
    assert s['on'] and s['who'] == '김관리님' and s['sub'].startswith('관리자') and any('첫 관리자' in d for d in dialogs)
    biz = sorted(set(x['biz'] for x in S.T['pay_store'].values()) - {''}); print('서버 행의 사업 구분:', biz); assert biz == ['aisw', 'nb']
    # 2. 직원 관리: 계정 만들기
    a.evaluate("()=>{ $('dbBtn').click(); }"); a.wait_for_timeout(300); a.screenshot(path=os.path.join(OUT, 'auth_2_menu.png'))
    a.evaluate("()=>{ document.querySelector('[data-acc=staff]').click(); }"); a.wait_for_timeout(800)
    ADD = """async ([n, role, bz]) => { $('stNewName').value = n; $('stNewRole').value = role; $('stNewBiz').querySelectorAll('input').forEach(c => c.checked = bz.includes(c.value)); $('stAddBtn').click(); }"""
    a.evaluate(ADD, ['이담당', 'editor', ['nb']]); a.wait_for_timeout(1200); a.evaluate(ADD, ['최열람', 'viewer', ['nb', 'aisw']]); a.wait_for_timeout(1200)
    a.evaluate(ADD, ['이담당', 'editor', ['nb']]); a.wait_for_timeout(600)
    rows = a.evaluate("[...document.querySelectorAll('#stBody tr')].map(tr => [tr.querySelector('th').childNodes[0].textContent, tr.querySelector('select').value, [...tr.querySelectorAll('[data-st=biz]:checked')].map(c => c.value).join('+'), tr.querySelector('.st-s').textContent])")
    msg = a.evaluate("$('stMsg').textContent"); print('직원 목록:', rows, '| 같은 이름:', msg)
    assert rows == [['김관리', 'admin', '', '사용 중'], ['이담당', 'editor', 'nb', '비밀번호 변경 전'], ['최열람', 'viewer', 'nb+aisw', '비밀번호 변경 전']] and '같은 이름' in msg
    a.screenshot(path=os.path.join(OUT, 'auth_3_staff.png'))
    # 3. 담당자: 틀린 비밀번호 → 0000 → 새 비밀번호 → 자기 사업만
    e = pc(); e.evaluate(CFG); e.wait_for_timeout(600)
    e.evaluate(LOGIN, ['이담당', 'wrong']); e.wait_for_timeout(1200); s = e.evaluate(ST); print('틀린 비밀번호:', s['err']); assert '맞지 않습니다' in s['err'] and s['lg'] and not s['on']
    e.screenshot(path=os.path.join(OUT, 'auth_4_wrong.png'))
    e.evaluate(LOGIN, ['이담당', '0000']); e.wait_for_timeout(1500); s = e.evaluate(ST); print('0000 로그인 → 새 비밀번호 창:', s['pw'], '| 받은 자료', s['ws'], '| 동기화 가능', s['on']); assert s['pw'] and not s['on'] and s['ws'] == []
    e.screenshot(path=os.path.join(OUT, 'auth_5_newpw.png'))
    NEWPW = "([a, b]) => { $('pwNew').value = a; $('pwNew2').value = b; $('pwSave').click(); }"
    e.evaluate(NEWPW, ['0000', '0000']); e.wait_for_timeout(500); x = e.evaluate("$('pwErr').textContent"); assert '8자 이상' in x, x
    e.evaluate(NEWPW, ['editor-pw-1', 'editor-pw-2']); e.wait_for_timeout(500); x = e.evaluate("$('pwErr').textContent"); assert '서로 다릅니다' in x, x
    e.evaluate(NEWPW, ['editor-pw-1', 'editor-pw-1']); e.wait_for_timeout(5500)
    s = e.evaluate(ST); print('담당자:', s['who'], '|', s['sub'], '| 받은 기안', s['ws'], '| 보이는 사업', s['biz']); assert s['on'] and s['ws'] == ['초등 기안'] and s['biz'] == ['nb'] and s['sub'].startswith('담당자') and not s['ro']
    r0 = revs(); e.evaluate("async()=>{ work.lessons['2026-11'][0].amt = 45000; saveWork(); }"); e.wait_for_timeout(4000)
    ch = [S.T['pay_store'][i] for i in r0 if S.T['pay_store'][i]['rev'] != r0[i]]; print('담당자가 올린 행:', [(x['biz'], x['updated_by']) for x in ch]); assert [(x['biz'], x['updated_by']) for x in ch] == [('nb', '이담당')]
    # 3-2. 관리자가 사업 설정표 · 보험료 기준을 고치면 담당자는 한 번 받고, 그 뒤로는 다시 받지도 서버 것을 건드리지도 않음(관리자만 쓰는 자료)
    a.evaluate("async()=>{ await bizSetList(BIZ.map(x => x.key === 'nb' ? { ...x, full: '가짜 정식 명칭' } : x)); await insStdSet({ ...INS_STD, at: Date.now() }); await dbSync(true); }"); a.wait_for_timeout(2500)
    cfg0 = {i: x['rev'] for i, x in S.T['pay_store'].items() if x['biz'] == '@cfg'}; assert len(cfg0) >= 2, cfg0
    got = []
    for n in range(4):
        dialogs.clear(); e.evaluate("dbSync(true)" if n == 0 else "()=>{ DBS.askAt = 0; return dbSync(); }"); e.wait_for_timeout(4500)
        got.append([e.evaluate("bizCfg('nb').full"), len([d for d in dialogs if '바뀐 자료' in d or '지운' in d])])
    cfg1 = {i: x['rev'] for i, x in S.T['pay_store'].items() if x['biz'] == '@cfg'}; print('담당자가 설정을 받은 뒤 4번 동기화(값, 확인 창 수):', got, '| 서버 설정 행 그대로', cfg0 == cfg1)
    assert got[-1][0] == '가짜 정식 명칭' and sum(g[1] for g in got) <= 1 and cfg0 == cfg1
    rem = e.evaluate("[lsGet('lgLast', ''), lsJson('lgRecent'), !!localStorage.getItem('dbSes'), localStorage.getItem('dbSes').includes('editor-pw')]"); print('기억:', rem[:3], '| 비밀번호 저장 안 함:', not rem[3]); assert rem == ['이담당', ['이담당'], True, False]
    # 4. 열람자: 두 사업을 받지만 올리지 못함. 로그인 상태 유지 끔 → 새로 열면 로그아웃
    v = pc(); v.evaluate(CFG); v.wait_for_timeout(600)
    v.evaluate("()=>{ $('lgKeep').checked = false; }"); v.evaluate(LOGIN, ['최열람', '0000']); v.wait_for_timeout(1500); v.evaluate(NEWPW, ['viewer-pw-1', 'viewer-pw-1']); v.wait_for_timeout(5500)
    s = v.evaluate(ST); print('열람자:', s['who'], '|', s['sub'], '| 받은 기안', s['ws'], '| 보이는 사업', s['biz'], '| 열람 전용 띠', s['ro']); assert s['on'] and s['ws'] == ['새싹 기안', '초등 기안'] and s['biz'] == ['nb', 'aisw'] and s['ro']
    r0 = revs(); d0 = S.denied; v.evaluate("async()=>{ work.lessons['2026-11'][0].amt = 99999; saveWork(); }"); v.wait_for_timeout(5500)
    print('열람자가 고친 뒤 서버 그대로:', revs() == r0, '| 거부된 요청', S.denied - d0); assert revs() == r0 and S.denied == d0
    keep = v.evaluate("[!!localStorage.getItem('dbSes'), !!sessionStorage.getItem('dbSes')]"); assert keep == [False, True], keep
    v2 = v.context.new_page(); v2.goto('http://localhost:8797/index.html'); v2.wait_for_timeout(2500); s = v2.evaluate(ST); print('로그인 상태 유지 끔 · 새 창:', s['who']); assert s['who'] == '로그인' and not s['on']; v2.close()
    # 5. 관리자: 초기화 → 담당자 PC가 끊김, 예전 비밀번호로는 못 들어옴 / 사용 중지 / 마지막 관리자 보호
    a.evaluate("()=>stOpen()"); a.wait_for_timeout(1200)
    a.evaluate("()=>{ [...document.querySelectorAll('#stBody tr')].find(tr => tr.textContent.includes('이담당')).querySelector('[data-st=reset]').click(); }"); a.wait_for_timeout(1500)
    e.evaluate("dbSync(true)"); e.wait_for_timeout(2500); s = e.evaluate(ST); print('초기화 뒤 담당자 PC:', s['who'], '|', s['note'][:40]); assert not s['on']
    e.reload(); e.wait_for_timeout(2500)
    s = e.evaluate(ST); nm = e.evaluate("[$('lgName').value, $('lgRecentList').textContent]"); print('다시 열면 로그인 창 · 이름 채워짐:', s['lg'], nm); assert s['lg'] and nm[0] == '이담당' and '이담당' in nm[1]
    e.evaluate(LOGIN, ['이담당', 'editor-pw-1']); e.wait_for_timeout(1200); assert '맞지 않습니다' in e.evaluate(ST)['err']
    e.evaluate(LOGIN, ['이담당', '0000']); e.wait_for_timeout(1500); assert e.evaluate(ST)['pw']
    a.evaluate("()=>{ [...document.querySelectorAll('#stBody tr')].find(tr => tr.textContent.includes('최열람')).querySelector('[data-st=active]').click(); }"); a.wait_for_timeout(1500)
    v.evaluate("dbSync(true)"); v.wait_for_timeout(2500); s = v.evaluate(ST); print('사용 중지 뒤 열람자 PC:', s['who'], '|', s['note'][:40]); assert not s['on']
    last = a.evaluate("dbRpc('pay_staff_set', {p_uid: DB.me.uid, p_role: 'editor', p_biz: [], p_active: true}).then(() => 'ok', e => e.message)"); print('마지막 관리자 내리기:', last[:40]); assert '마지막 관리자' in last
    st = a.evaluate("[...document.querySelectorAll('#stBody tr')].map(tr => tr.querySelector('.st-s').textContent)"); assert st == ['사용 중', '비밀번호 변경 전', '사용 중지'], st
    # 로그인 표는 살아 있는데 서버에서 막힌 경우(실제 Supabase: 초기화 직후 한동안): 빈 목록을 「지운 자료」로 보지 않고 멈춤, 이 PC 자료는 그대로
    adm = next(m for m in S.staff.values() if m['name'] == '김관리'); adm['must_change'] = True; dialogs.clear()
    a.evaluate("dbSync(true)"); a.wait_for_timeout(2000); s = a.evaluate(ST); print('막힌 계정 동기화:', s['note'][:30], '| 새 비밀번호 창', s['pw'], '| 지운 자료 창', [d for d in dialogs if '지운' in d], '| 이 PC 기안', s['ws'])
    assert s['pw'] and not any('지운' in d for d in dialogs) and s['ws'] == ['새싹 기안', '초등 기안']
    adm['must_change'] = False; a.evaluate("()=>{ gateHide(); }")
    # 6. 로그아웃(확인 창) → 계정 단추가 「로그인」
    a.evaluate("()=>{ $('stDlg').close(); ACC_ACT.out(); }"); a.wait_for_timeout(500); s = a.evaluate(ST); print('로그아웃:', s['who'], '| 로그인 화면', s['lg']); assert s['who'] == '로그인' and not s['on'] and s['lg']
    # 7. 오프라인: 로그인 상태 없이 서버가 안 될 때 → 마지막에 로그인한 직원만 「오프라인으로 열기」
    S.down = True
    a.evaluate(LOGIN, ['이담당', 'whatever']); a.wait_for_timeout(1500); s = a.evaluate(ST); print('오프라인 · 다른 직원:', s['err'][:40], '| 열기 단추', s['off']); assert not s['off'] and '마지막에 로그인한 직원만' in s['err']
    a.evaluate(LOGIN, ['김관리', 'wrong-pw-1']); a.wait_for_timeout(1500); assert not a.evaluate(ST)['off']
    a.evaluate(LOGIN, ['김관리', 'admin-pw-1234']); a.wait_for_timeout(1500); s = a.evaluate(ST); print('오프라인 · 마지막 직원:', s['off']); assert s['off']
    a.screenshot(path=os.path.join(OUT, 'auth_6_offline.png'))
    a.evaluate("()=>{ $('gateOffGo').click(); }"); a.wait_for_timeout(500); s = a.evaluate(ST); print('오프라인으로 열기:', s['gate'], s['who'], '|', s['sub'], '| 동기화', s['on']); assert not s['gate'] and s['who'] == '김관리님' and '오프라인' in s['sub'] and not s['on']
    # 로그인 상태가 남아 있는 PC: 서버가 안 되면 바로 오프라인 → 서버가 돌아오고 창으로 돌아오면 다시 연결
    S.down = False; e2 = pc(); e2.evaluate(CFG); e2.wait_for_timeout(600); e2.evaluate(LOGIN, ['김관리', 'admin-pw-1234']); e2.wait_for_timeout(3500); assert e2.evaluate(ST)['on']
    S.down = True; e2.reload(); e2.wait_for_timeout(3000); s = e2.evaluate(ST); print('로그인 유지 PC · 서버 안 됨:', s['gate'], '|', s['sub']); assert not s['gate'] and '오프라인' in s['sub']
    S.down = False; e2.evaluate("dispatchEvent(new Event('focus'))"); e2.wait_for_timeout(3000); s = e2.evaluate(ST); print('다시 연결:', s['sub']); assert s['on'] and s['sub'].startswith('관리자')
    print('errors', errs); b.close()
finally: srv.kill()
