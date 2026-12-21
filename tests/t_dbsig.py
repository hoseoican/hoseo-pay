"""큰 수기 기안(강사 150명 · 서명 그림): 서명은 따로(sg|사업|해시, rev 'sg2', 사업 구분 = 그 사업) 올라가 기안 한 행이 작아짐 — 예전에는 「너무 커서 올리지 못함」.
같은 서명을 쓰는 두 기안은 서명을 한 번만 올림, 다른 PC가 받으면 서명 그림이 그대로, 다시 동기화해도 서버 그대로, 큰 내용은 압축해서 암호화('z:')
(가짜 서명 = 무작위 글자라 압축되지 않음 → 일부러 크게)"""
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target
from fakesupa import Supa
from playwright.sync_api import sync_playwright
S = Supa()
SEED = """async()=>{
  const rnd = n => { let t = ''; const c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; for (let i = 0; i < n; i++) t += c[(Math.random() * 64) | 0]; return t; };
  const roster = Array.from({length: 150}, (_, i) => ({name: '가상강사' + i, jumin: String(9001011000000 + i), sig: 'data:image/png;base64,' + rnd(45000), sigW: 300, sigH: 100}));
  const les = roster.map(r => ({name: r.name, school: '가짜초등학교', prog: '가짜 프로그램', dates: '11/3', time: '08:30~09:30', amt: 40000}));
  const w1 = {ym: '2026-11', mainLabel: '주강사', proj: '한마당', roster, lessons: {'2026-11': les}};
  const w2 = {ym: '2026-11', mainLabel: '주강사', proj: '한마당 추가', roster: roster.slice(0, 20).map(r => ({...r})), lessons: {'2026-11': les.slice(0, 20)}};
  await idb.set('workSets', {cur: 'w1', curBy: {nb: 'w1'}, list: [{id: 'w1', biz: 'nb', name: '가짜 한마당', work: w1, state: null}, {id: 'w2', biz: 'nb', name: '가짜 한마당 추가', work: w2, state: null}]}, true);
  await idb.set('workData', w1, true);
  return JSON.stringify(w1).length;
}"""
CFG = """()=>{ $('gateCfg').click(); $('dbUrl').value = 'https://fakeprojectid0000abcd.supabase.co'; $('dbKey').value = 'sb_publishable_fake'; $('dbPass').value = '시험용암호문구1234'; $('dbSave').click(); }"""
LOGIN = "([n, p]) => { $('lgName').value = n; $('lgPw').value = p; $('lgGo').click(); }"
ST = """async()=>{ const ws = (await idb.get('workSets')) || {list: []}; const w = ws.list.find(x => x.id === 'w1'), w2 = ws.list.find(x => x.id === 'w2');
  return {n: w ? w.work.roster.length : 0, sigOk: w ? w.work.roster.every(r => r.sig.startsWith('data:image/png;base64,') && r.sig.length === 45022) : false,
    same: w && w2 ? w2.work.roster.every((r, i) => r.sig === w.work.roster[i].sig) : false, n2: w2 ? w2.work.roster.length : 0, sub: $('dbState').textContent, note: DB.note || '', on: dbOn()}; }"""
srv = start(target(), 8799)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    def pc():
        ctx = b.new_context(); route(ctx, gate=True); ctx.route(S.URL + '/**', S.handle); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
        pg.goto('http://localhost:8799/index.html'); pg.wait_for_timeout(1500); return pg
    a = pc(); size = a.evaluate(SEED); a.reload(); a.wait_for_timeout(1500); print('기안 크기(글자):', size)
    a.evaluate(CFG); a.wait_for_timeout(600); a.evaluate(LOGIN, ['김관리', 'admin-pw-1234']); a.wait_for_timeout(15000)
    s = a.evaluate(ST); print('PC1:', s['note'][:60])
    rows = list(S.T['pay_store'].values()); sg = [r for r in rows if r['rev'] == 'sg2']; other = [r for r in rows if r['rev'] != 'sg2' and r['biz'] != '']; pool = [r for r in rows if r['biz'] == '']  # pool = 공용 강사 명단(사람마다 한 행)
    print('서버 행: 서명', len(sg), '· 그 밖', len(other), '| 가장 큰 기안 행', max(len(r['secret']) for r in other), '| 압축 표시', all(r['secret'].startswith('z:') for r in other if len(r['secret']) > 6000))
    assert s['on'] and '너무 커서' not in s['note'] and len(sg) == 150 and all(r['biz'] == 'nb' for r in sg) and len(other) == 2 and len(pool) == 150 and max(len(r['secret']) for r in other) < 200000
    # 예전 표시(rev 'sg' · 사업 구분에 해시가 들어간 행) → 다음 동기화에서 바른 사업 구분으로 다시 올림
    old = [r['id'] for r in sg[:3]]
    for i in old: S.T['pay_store'][i].update(rev='sg', biz='deadbeef')
    a.evaluate("dbSync(true)"); a.wait_for_timeout(6000)
    fx = [(S.T['pay_store'][i]['rev'], S.T['pay_store'][i]['biz']) for i in old]; print('예전 서명 행 바로잡음:', fx); assert fx == [('sg2', 'nb')] * 3
    revs = {i: x['rev'] for i, x in S.T['pay_store'].items()}
    a.evaluate("dbSync(true)"); a.wait_for_timeout(6000); same = revs == {i: x['rev'] for i, x in S.T['pay_store'].items()}; print('다시 동기화해도 서버 그대로:', same); assert same
    c = pc(); c.evaluate(CFG); c.wait_for_timeout(600); c.evaluate(LOGIN, ['김관리', 'admin-pw-1234']); c.wait_for_timeout(15000)
    s = c.evaluate(ST); print('PC2 받은 것: 강사', s['n'], '· 서명 그림 그대로', s['sigOk'], '| 둘째 기안', s['n2'], '· 같은 서명', s['same']); assert s['n'] == 150 and s['sigOk'] and s['n2'] == 20 and s['same']
    revs = {i: x['rev'] for i, x in S.T['pay_store'].items()}
    c.evaluate("dbSync(true)"); c.wait_for_timeout(6000); assert revs == {i: x['rev'] for i, x in S.T['pay_store'].items()}, 'PC2가 받은 뒤 다시 올리지 않음'
    # PC2에서 한 강사 서명을 바꿈 → 서명 한 행 + 기안 한 행만 늘어나거나 바뀜
    c.evaluate("async()=>{ const it = wsets.list.find(x => x.id === 'w1'); it.work.roster[3].sig = 'data:image/png;base64,' + 'Q'.repeat(30000) + 'x'; wsetsPersist(); }"); c.wait_for_timeout(5000)
    n_sg = sum(1 for r in S.T['pay_store'].values() if r['rev'] == 'sg2'); ch = [i for i in revs if S.T['pay_store'].get(i, {}).get('rev') != revs[i]]
    print('서명 하나 바꾼 뒤: 서명 행', n_sg, '· 바뀐 기안 행', len(ch)); assert n_sg == 151 and len(ch) == 1
    a.evaluate("dbSync(true)"); a.wait_for_timeout(8000); r3 = a.evaluate("async()=>{ const w = (await idb.get('workSets')).list.find(x => x.id === 'w1'); return w.work.roster[3].sig.length; }"); print('PC1이 받은 바꾼 서명 길이:', r3); assert r3 == 30023
    print('errors', errs); b.close()
finally: srv.kill()
