"""Supabase 동기화: 서버에는 암호문만 — 신청서·강사 이력의 이름·생년월일·주민번호·계좌·금액이 평문 열에 없고 secret만 채워짐,
다른 PC(빈 브라우저)가 받으면 원래 내용 그대로, 예전 방식(평문 열이 채워진) 행은 다음 동기화에서 암호문으로 다시 올라가고 평문 열이 비워짐.
서버 대신 dbAll·dbUpsert·dbDelete를 화면 안의 가짜 표로 바꿔 시험(가짜 자료)"""
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target
from playwright.sync_api import sync_playwright
srv = start(target(), 8793)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(); route(ctx); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8793/index.html'); pg.wait_for_timeout(1500)
    r = pg.evaluate("""async()=>{
      window.__srv = {pay_apps: new Map(), pay_cvs: new Map(), pay_store: new Map()};
      dbMeta = async t => [...__srv[t].values()].map(x => ({id: x.id, rev: x.rev})); dbRows = async (t, ids) => ids.map(i => __srv[t].get(i)).filter(Boolean); DBS.reload = () => {}; dbMeCheck = async () => {};
      dbAll = async t => [...__srv[t].values()].map(x => JSON.parse(JSON.stringify(x)));
      dbUpsert = async (t, rows) => rows.forEach(x => __srv[t].set(x.id, {...(__srv[t].get(x.id) || {}), ...JSON.parse(JSON.stringify(x))}));
      dbDelete = async (t, ids) => ids.forEach(i => __srv[t].delete(i));
      await dbKeys('시험용암호문구1234', 'https://example.supabase.co');
      DB.cfg = {url: 'https://example.supabase.co', key: 'x'}; DB.ses = {access_token: 'x', exp: Date.now() + 3600e3}; DB.me = {uid: 'u1', name: '시험직원', role: 'admin', biz: [], active: true, must_change: false};
      await idb.set('dbSynced', null).catch(() => {});
      const app = {id: '시험-1', biz: 'nb', ym: '2026-11', name: '홍길동', jumin: '9001011234567', acct: '123-456-789', role: '주강사', program: '가짜 프로그램', place: '가짜초등학교', amt: 400000, notes: []};
      aisw.apps = [app]; aisw.cv = {'9001011234567': {name: '홍길동', edu: '가짜대학교'}};
      await dbSync();
      const rowsA = [...__srv.pay_apps.values()], rowsC = [...__srv.pay_cvs.values()];
      const plain = JSON.stringify([...rowsA, ...rowsC].map(({secret, ...rest}) => rest));
      const out = {nA: rowsA.length, nC: rowsC.length, plain,
        leak: ['홍길동', '900101', '1234567', '123-456', '가짜', '400000', '주강사'].filter(w => plain.includes(w)),
        meta: rowsA.map(x => [x.biz, x.ym, x.kind]), secret: rowsA.every(x => x.secret) && rowsC.every(x => x.secret),
        state: DB.note};
      // 다른 PC: 빈 브라우저가 받음
      aisw.apps = []; aisw.cv = {}; await idb.set('dbSynced', null);
      await dbSync();
      out.got = aisw.apps.map(a => [a.name, a.jumin, a.acct, a.amt, a.place]);
      out.gotCv = Object.entries(aisw.cv).map(([j, c]) => [j, c.name, c.edu]);
      // 예전 방식 행: 평문 열에 이름·금액, secret에는 주민번호·계좌만
      const id = rowsA[0].id, old = {id, biz: 'nb', ym: '2026-11', kind: 'lec', name: '홍길동', birth: '900101', role: '주강사', program: '가짜 프로그램', place: '가짜초등학교', amt: 400000,
        data: (({jumin, acct, ...d}) => d)(aisw.apps[0]), secret: await dbEnc({jumin: '9001011234567', acct: '123-456-789'})};
      __srv.pay_apps.set(id, old);
      await dbSync();
      const after = __srv.pay_apps.get(id);
      out.legacyFixed = !after.name && !after.birth && !after.amt && !after.place && Object.keys(after.data).length === 0 && !!after.secret;
      out.legacyDec = (({name, jumin, acct, amt}) => [name, jumin, acct, amt])(await dbDec(after.secret));
      out.appsAfter = aisw.apps.length;
      return out;}""")
    print('rows', r['nA'], r['nC'], '| meta', r['meta'], '| secret 있음', r['secret'])
    print('평문 열에 보이는 개인정보:', r['leak'])
    print('다른 PC가 받은 것:', r['got'], r['gotCv'])
    print('예전 방식 행 → 암호문으로:', r['legacyFixed'], r['legacyDec'], '| 신청서 수', r['appsAfter'])
    print('상태:', r['state'])
    assert r['nA'] == 1 and r['nC'] == 1 and r['secret'] and r['leak'] == [] and r['meta'] == [['nb', '2026-11', 'lec']]
    assert r['got'] == [['홍길동', '9001011234567', '123-456-789', 400000, '가짜초등학교']] and r['gotCv'] == [['9001011234567', '홍길동', '가짜대학교']]
    assert r['legacyFixed'] and r['legacyDec'] == ['홍길동', '9001011234567', '123-456-789', 400000] and r['appsAfter'] == 1
    print('errors', errs); b.close()
finally: srv.kill()
