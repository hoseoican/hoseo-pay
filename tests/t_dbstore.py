"""Supabase 작업 자료 동기화(pay_store): PC 두 대가 가짜 Supabase 서버(네트워크 요청을 가로챔)에 연결.
PC1의 수기 입력 기안(명부·서명·수업)·불러온 기안(시트 내용)·처리 현황(명세·보험료 제외·예산)·한글 양식이 암호문으로만 올라가고,
PC2가 연결하면 그대로 받아 화면을 다시 엶. 이후 PC2에서 고친 것 → PC1이 확인 창을 거쳐 받음, PC1에서 지운 명세 → PC2에서 확인 후 지워짐.
같은 내용을 되풀이해 올리지 않음(다시 동기화해도 서버 표시 rev가 그대로). 두 PC가 같은 기안을 함께 고치면 덮어쓰지 않고 확인 창(받기 / 올리기), 서버 표시가 달라진 행은 바꾸지 않음. 가입이 열린 프로젝트는 경고(가짜 자료)"""
import sys, os, json, re; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from urllib.parse import urlparse, parse_qs
from serve import start, route, target
from playwright.sync_api import sync_playwright
T = {'pay_apps': {}, 'pay_cvs': {}, 'pay_meta': {}, 'pay_store': {}}; CFG = {'signup': False, 'anon': 0}
def supa(r):
    q = r.request; u = urlparse(q.url); qs = parse_qs(u.query); path = u.path
    def js(o, st=200): r.fulfill(status=st, content_type='application/json', body=json.dumps(o), headers={'Access-Control-Allow-Origin': '*'})
    if q.method == 'OPTIONS': return r.fulfill(status=204, headers={'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*'})
    if path == '/auth/v1/token': return js({'access_token': 'tok', 'refresh_token': 'ref', 'expires_in': 3600, 'user': {'email': json.loads(q.post_data).get('email', 's@example.com')}})
    if path == '/auth/v1/settings': return js({'disable_signup': not CFG['signup']})
    if q.headers.get('authorization') != 'Bearer tok': CFG['anon'] += 1; return js({'message': 'permission denied', 'code': '42501'}, 401)
    t = path.rsplit('/', 1)[1]; tb = T[t]; pk = 'k' if t == 'pay_meta' else 'id'
    ids = None
    if 'id' in qs: v = qs['id'][0]; ids = [v[3:]] if v.startswith('eq.') else re.match(r'in\.\((.*)\)', v).group(1).split(',')
    if 'k' in qs: ids = [qs['k'][0][3:]]
    if q.method == 'GET':
        rows = [tb[i] for i in sorted(tb) if ids is None or i in ids]
        off = int(qs.get('offset', ['0'])[0]); rows = rows[off:off + int(qs.get('limit', ['100000'])[0])]
        sel = qs.get('select', ['*'])[0]
        if sel != '*': rows = [{k: x.get(k) for k in sel.split(',')} for x in rows]
        return js(rows)
    if q.method == 'POST':
        b = json.loads(q.post_data); b = b if isinstance(b, list) else [b]; pref = q.headers.get('prefer', ''); new = []
        for x in b:
            if 'ignore-duplicates' in pref and x[pk] in tb: continue
            tb[x[pk]] = {**tb.get(x[pk], {}), **x}; new.append({'id': x[pk]})
        return js(new if 'representation' in pref else None, 201)
    if q.method == 'PATCH':   # 조건(id·rev)이 맞는 행만 바꿈
        b = json.loads(q.post_data); hit = [i for i in ids if i in tb and ('rev' not in qs or tb[i]['rev'] == qs['rev'][0][3:])]
        for i in hit: tb[i] = {**tb[i], **b}
        return js([{'id': i} for i in hit])
    if q.method == 'DELETE':
        for i in ids or []: tb.pop(i, None)
        return js(None, 204)
SEED = """async()=>{
  const sig = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  const work = {ym: '2026-11', mainLabel: '주강사', proj: '가짜 기안', roster: [{name: '홍길동', jumin: '9001011234567', bank: '가짜은행', acct: '123-456-789', sig, sigW: 1, sigH: 1}],
    lessons: {'2026-11': [{name: '홍길동', school: '가짜초등학교', prog: '가짜 프로그램', dates: '11/3, 11/5', time: '13:00~15:00', amt: 40000}]}};
  await idb.set('workSets', {cur: 'w1', curBy: {nb: 'w1'}, list: [{id: 'w1', biz: 'nb', name: '11월 집합교육', work, state: null}]}, true);
  await idb.set('workData', work, true);
  const buf = new Uint8Array(3000).map((_, i) => (i * 7) % 251).buffer;
  await idb.set('drafts', {cur: '', list: [{id: 'd1', biz: 'nb', name: '본원', fname: '2026년 11월 강사료 본원.xlsx', state: {ex: ['3'], lo: [], fo: [], note: {}, fname: '본원'}, at: '2026-12-01T00:00:00.000Z'}]}, true);
  await idb.set('dbuf:d1', buf, true);
  await idb.set('payHist', {groups: {'nb|lec|2026-11': {biz: 'nb', part: 'lec', ym: '2026-11', files: [{id: 'f1', kind: 'pay', name: '가짜파일.xlsx', at: '2026-12-01T00:00:00.000Z', size: 10, gian: '본원'}],
      specs: {'본원': {at: '2026-12-01T00:00:00.000Z', paid: false, rows: [{name: '홍길동', amt: 240000, it: 21120, ins1: 630}], lines: []},
              '집합형돌봄': {at: '2026-12-02T00:00:00.000Z', paid: true, rows: [{name: '홍길동', amt: 400000}], lines: []}},
      noIns: {'집합형돌봄': '2026-12-02T00:00:00.000Z'}}},
    budget: {nb: {lec: {'2026': {amt: 50000000, extra: []}}}}}, true);
  await idb.set('hwpOutTpl', {nb: {name: '가짜양식.hwpx', buf: new Uint8Array([80, 75, 3, 4, 9, 9]).buffer}}, true);
}"""
CONNECT = """async()=>{ $('dbBtn').click(); $('dbUrl').value = 'https://fakeprojectid0000abcd.supabase.co'; $('dbKey').value = 'sb_publishable_fake';
  $('dbEmail').value = 'staff@example.com'; $('dbPw').value = 'pw-fake'; $('dbPass').value = '시험용암호문구1234'; $('dbConnect').click(); }"""
STATE = """async()=>{ const ws = await idb.get('workSets'), dr = await idb.get('drafts'), H = await idb.get('payHist'), hw = await idb.get('hwpOutTpl'), b = await idb.get('dbuf:d1');
  const w = ws && ws.list.find(x => x.id === 'w1'), g = H && H.groups && H.groups['nb|lec|2026-11'];
  return {ws: w && [w.name, w.work.roster[0].name, w.work.roster[0].jumin, w.work.roster[0].acct, (w.work.roster[0].sig || '').length, w.work.lessons['2026-11'][0].school, w.work.lessons['2026-11'][0].amt],
    nWs: ws ? ws.list.length : 0, cur: ws && ws.cur,
    dr: dr && dr.list.map(d => [d.id, d.name, d.fname, d.state && d.state.ex]), buf: b ? [b.byteLength, new Uint8Array(b)[100], b instanceof ArrayBuffer] : null,
    specs: g ? Object.keys(g.specs || {}).sort() : null, amt: g && g.specs['본원'] && g.specs['본원'].rows[0].amt, files: g && (g.files || []).map(f => f.name), noIns: g && Object.keys(g.noIns || {}),
    budget: H && H.budget && H.budget.nb.lec['2026'].amt, hw: hw && hw.nb && [hw.nb.name, new Uint8Array(hw.nb.buf).length],
    bar: (document.body.innerText.match(/11월 집합교육/) || []).length, db: $('dbState').textContent, warn: !$('dbWarn').hidden}; }"""
srv = start(target(), 8796)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); errs = []; dialogs = []; SAY = {'clash': True}   # clash: 충돌 창에서 [확인](다른 PC 내용 받기) / False = [취소](이 PC 내용 올리기)
    def pc():
        ctx = b.new_context(); route(ctx); ctx.route('https://fakeprojectid0000abcd.supabase.co/**', supa); pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dialogs.append(d.message.replace('\n', ' / ')[:150]), d.dismiss() if ('함께 고쳐' in d.message and not SAY['clash']) else d.accept()))
        pg.goto('http://localhost:8796/index.html'); pg.wait_for_timeout(1500); return pg
    # PC1: 자료를 넣고 연결
    p1 = pc(); p1.evaluate(SEED); p1.reload(); p1.wait_for_timeout(1500)
    CFG['signup'] = True; p1.evaluate(CONNECT); p1.wait_for_timeout(3000)
    s1 = p1.evaluate(STATE); print('PC1 상태:', s1['db'], '| 가입 열림 경고', s1['warn'])
    rows = list(T['pay_store'].values()); plain = json.dumps([{k: v for k, v in x.items() if k != 'secret'} for x in rows], ensure_ascii=False)
    leak = [w for w in ['홍길동', '900101', '123-456', '가짜', '본원', '집합', '2026-11', 'nb', '240000'] if w in plain]
    print('서버 행', len(rows), '| 열', sorted(rows[0].keys()), '| 평문에 보이는 것', leak)
    assert len(rows) == 7 and sorted(rows[0].keys()) == ['id', 'rev', 'secret', 'updated_at', 'updated_by'] and leak == [] and s1['warn']
    CFG['signup'] = False
    # PC2: 빈 PC가 연결 → 받아서 화면을 다시 엶
    p2 = pc(); p2.evaluate(CONNECT); p2.wait_for_timeout(5000)
    s2 = p2.evaluate(STATE); print('PC2 받은 것:', {k: s2[k] for k in ['ws', 'nWs', 'dr', 'buf', 'specs', 'amt', 'files', 'noIns', 'budget', 'hw', 'bar', 'warn']}); print('PC2 상태:', s2['db'])
    assert s2['ws'] == ['11월 집합교육', '홍길동', '9001011234567', '123-456-789', s1['ws'][4], '가짜초등학교', 40000] and s2['nWs'] == 1
    assert s2['dr'] == [['d1', '본원', '2026년 11월 강사료 본원.xlsx', ['3']]] and s2['buf'] == [3000, (100 * 7) % 251, True]
    assert s2['specs'] == ['본원', '집합형돌봄'] and s2['amt'] == 240000 and s2['files'] == ['가짜파일.xlsx'] and s2['noIns'] == ['집합형돌봄'] and s2['budget'] == 50000000
    assert s2['hw'] == ['가짜양식.hwpx', 6] and s2['bar'] >= 1 and not s2['warn'] and 'DB 연결됨' in s2['db']
    # 되풀이해 올리지 않음
    revs = {i: x['rev'] for i, x in T['pay_store'].items()}
    p2.evaluate("dbSync(true)"); p2.wait_for_timeout(1500); p1.evaluate("dbSync(true)"); p1.wait_for_timeout(1500)
    same = revs == {i: x['rev'] for i, x in T['pay_store'].items()}; print('다시 동기화해도 서버 그대로:', same); assert same
    # PC2에서 수업 금액을 고침 → 자동으로 올라감 → PC1은 확인 창을 거쳐 받음
    p2.evaluate("""async()=>{ work.lessons['2026-11'][0].amt = 45000; saveWork(); }"""); p2.wait_for_timeout(4000)
    n = sum(1 for i in revs if T['pay_store'][i]['rev'] != revs[i]); print('PC2가 올린 행:', n); assert n == 1
    dialogs.clear(); p1.evaluate("dbSync()"); p1.wait_for_timeout(4000)
    s1 = p1.evaluate(STATE); print('PC1 확인 창:', dialogs, '| 받은 금액', s1['ws'][6]); assert s1['ws'][6] == 45000 and any('다른 PC에서 바뀐 자료 1건' in d for d in dialogs)
    # PC1에서 명세 하나를 지움 → PC2에서 확인 후 지워짐 (다른 기안 명세는 그대로)
    p1.evaluate("""async()=>{ const H = await histLoad(); delete H.groups['nb|lec|2026-11'].specs['본원']; await histSave(); }"""); p1.wait_for_timeout(4000)
    print('서버 행(지운 뒤):', len(T['pay_store'])); assert len(T['pay_store']) == 6
    dialogs.clear(); p2.evaluate("dbSync(true)"); p2.wait_for_timeout(4000)
    s2 = p2.evaluate(STATE); print('PC2 확인 창:', dialogs, '| 남은 명세', s2['specs']); assert s2['specs'] == ['집합형돌봄'] and any('다른 PC에서 지운 자료 1건' in d for d in dialogs)
    # 충돌 1: 두 PC가 같은 기안을 함께 고침 → 나중 PC에 확인 창, [확인] = 먼저 올린 내용을 받음(덮어쓰지 않음)
    EDIT = "async v => { work.lessons['2026-11'][0].amt = v; saveWork(); }"
    p1.evaluate(EDIT, 50000); p1.wait_for_timeout(4000)
    dialogs.clear(); p2.evaluate(EDIT, 60000); p2.wait_for_timeout(6000)
    s2 = p2.evaluate(STATE); c = [d for d in dialogs if '함께 고쳐' in d]; print('충돌 창(받기):', c, '| PC2 금액', s2['ws'][6]); assert len(c) == 1 and 'staff@example.com' in c[0] and s2['ws'][6] == 50000
    # 충돌 2: [취소] = 이 PC 내용을 올림 → 다른 PC가 받으면 그 내용
    p1.evaluate(EDIT, 70000); p1.wait_for_timeout(4000)
    SAY['clash'] = False; dialogs.clear(); p2.evaluate(EDIT, 80000); p2.wait_for_timeout(5000)
    c = [d for d in dialogs if '함께 고쳐' in d]; p1.evaluate("dbSync(true)"); p1.wait_for_timeout(4000); s1 = p1.evaluate(STATE)
    print('충돌 창(올리기):', len(c), '| PC1이 받은 금액', s1['ws'][6]); assert len(c) == 1 and s1['ws'][6] == 80000
    # 올리는 순간 서버 표시(rev)가 달라져 있으면 바꾸지 않음
    r = p1.evaluate("async()=>{ const id = (await dbMeta('pay_store'))[0].id; return [await dbUpdateIf('pay_store', {id, rev: 'x1', secret: 'zz'}, '틀린표시'), (await dbInsertNew('pay_store', [{id, rev: 'x2', secret: 'zz'}])).length]; }")
    print('표시가 다른 행 바꾸기 · 이미 있는 행 새로 넣기:', r); assert r == [False, 0] and all(x['secret'] != 'zz' for x in T['pay_store'].values())
    print('로그인 없이 표에 접근한 요청:', CFG['anon']); assert CFG['anon'] == 0
    print('errors', errs); b.close()
finally: srv.kill()
