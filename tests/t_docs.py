"""강사서류에서 불러오기(13i) · 명단의 그림(13h): 가짜 강사서류 서버(ping · sync · fget)로
접근 코드 틀림 → 연결 → 짝짓기(개인식별번호 / 이름 + 연락처 / 같은 이름 고르기 / 없음) → 빈칸만 채움 · 계좌 다름은 고르기(명단 계좌를 그대로 쓰면 통장 사본도 안 넣음)
→ 확인 창 → 저장(이 PC 명부 빈칸 · 명단 그림) → 지급신청서용 서명 · 통장 사본 → 동기화 단위 · 백업 → 새 자료 알림(바뀐 강사만 받음) → 그림 못 받음 · 지우기 · 열람자"""
import sys, os, io, json, base64; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
def pic(kind, n):
    im = Image.new('RGB', (900, 560) if kind == 'bk' else (600, 200), 'white'); d = ImageDraw.Draw(im)
    if kind == 'bk': d.rectangle([20, 20, 880, 540], outline='black', width=5); d.rectangle([60, 70, 200 + n * 60, 130], fill=(40, 60, 160))
    else: d.line([(80, 150), (180, 40), (260, 160), (360, 50), (500 - n * 10, 140)], fill='black', width=9)
    b = io.BytesIO(); im.save(b, 'PNG'); return base64.b64encode(b.getvalue()).decode()
F = lambda k, n: {'_fid': f'{k}{n}', 'ext': 'png'}
def man(i, name, rrn='', tel='', bank='', acct='', bk=0, sg=0, **k):
    im = {}
    if bk: im['bank'] = F('bk', bk)
    if sg: im['sign'] = F('sg', sg)
    return {'id': f'p{i}', 'rev': i, 'by': '강사 본인', 'updated': 1700000000000 + i, 'data': {'name': name, 'role': '주강사', 'rrn': rrn, 'phone': tel, 'address': '충남 가상시', 'bankName': bank, 'acctNo': acct, 'imgs': im, 'signAgree': {'at': 1} if sg else None, 'edu': [{'a': '서류에만 있는 학력'}], **k}}
PPL = [man(1, '홍가상', '900101-1000001', '010-0000-1111', '국민은행', '111-222-330', 1, 1), man(2, '김가상', '880202-2000002', '010-0000-2222', '농협', '111-222-331', 2, 2),
       man(3, '이가상', '910303-1000003', '010-0000-3333', '우리은행', '999-888-907', 3, 3), man(4, '박가상', '870404-2000004', '010-0000-4444', '우리은행', '111-222-333', 4, 4),
       man(5, '박가상', '970505-2000005', '010-0000-9999', '신한은행', '555-222-333', 5, 0), man(6, '남남이', '600101-1000009', '010-1', '국민', '1', 6, 6), man(7, '정명단', '920606-1000006', '010-0000-6666', '하나은행', '777-1', 7, 7)]
SV = {'code': 'fake-code-1', 'rev': 7, 'ppl': {x['id']: x for x in PPL}, 'log': [], 'bad': set()}
def gas(r):
    b = json.loads(r.request.post_data); SV['log'].append((b['action'], b.get('since'), b.get('fid')))
    ok = lambda o: r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({'ok': True, **o}, ensure_ascii=False))
    if b['code'] != SV['code']: return r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({'ok': False, 'error': 'code', 'message': '접근 코드가 맞지 않습니다'}))
    if b['action'] == 'ping': return ok({'version': 'fake'})
    if b['action'] == 'sync': return ok({'rev': SV['rev'], 'people': [x for x in SV['ppl'].values() if x['rev'] > b['since']]})
    if b['fid'] in SV['bad']: return r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({'ok': False, 'error': 'file', 'message': '파일이 없습니다'}))
    k, n = b['fid'][:2], int(b['fid'][2:]); return ok({'b64': pic('bk' if k == 'bk' else 'sig', n)})
SETUP = """async () => {
  const R = (name, jumin, tel, bank, acct, x) => ({ name, jumin, org: '프리랜서', tel, bank, acct, addr: '', ...x });
  const px = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  const W = (id, name, roster) => ({ id, biz: 'nb', name, work: { ym: '2026-12', mainLabel: '주강사', proj: '', roster, lessons: {} }, state: null });
  wsets.list.push(W('t1', '12월 가', [R('홍가상', '', '010-0000-1111', '', ''), R('김가상', '880202-2000002', '010-0000-2222', '농협', '111-222-331', { sig: px, sigW: 1, sigH: 1 }),
    R('이가상', '910303-1000003', '010-0000-3333', '신한은행', '111-222-332'), R('박가상', '', '', '', ''), R('최보조', '950505-2000007', '010-0000-5555', '국민은행', '1-2-3')]), W('t2', '12월 나', [R('홍가상', '', '', '', '')]));
  wsetsPersist(); poolRefresh(); await poolSet({ ...POOL.data, 'imp:nb|n정명단': { key: 'n정명단', name: '정명단', f: { tel: '010-0000-6666', org: '', jumin: '', bank: '', acct: '', addr: '' }, at: 1 } });
}"""
VIEW = "()=>{ const r = document.querySelector('#modes input[value=edit]'); r.checked = true; r.dispatchEvent(new Event('change')); ROS.view='all'; editView='ros'; render(); }"
ROWS = "Object.fromEntries(DC.rows.map(r => [dn(r.p.name), { how: r.how, cand: r.cand.length, fill: r.fill, adiff: r.adiff, bk: r.bk, sig: r.sig, on: r.on, n: docJob(r).n }]))"
srv = start(target(), 8826)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1366, 'height': 800}); route(ctx); errs = []; dlg = []; say = {'no': ''}
    ctx.route('https://hoseoican.github.io/hoseo_ops/config.js', lambda r: r.fulfill(status=200, content_type='application/javascript', headers={'Access-Control-Allow-Origin': '*'}, body="window.DOCS_API = 'https://script.google.com/macros/s/FAKE/exec';"))
    ctx.route('https://script.google.com/**', gas)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: (dlg.append(d.message), d.dismiss() if say['no'] and say['no'] in d.message else d.accept()))
    pg.goto('http://localhost:8826/index.html'); pg.wait_for_timeout(1500); pg.evaluate(SETUP); pg.wait_for_timeout(200); pg.evaluate(VIEW); pg.wait_for_timeout(300)
    # 1. 접근 코드: 틀리면 안내, 맞으면 목록
    pg.click('[data-act="docOpen"]'); pg.wait_for_selector('#dcCode'); pg.fill('#dcCode', 'wrong'); pg.press('#dcCode', 'Enter'); pg.wait_for_function("$('dcMsg').textContent")
    print('틀린 코드:', pg.inner_text('#dcMsg')); assert '맞지 않습니다' in pg.inner_text('#dcMsg') and pg.evaluate("docCode()") == ''
    pg.fill('#dcCode', SV['code']); pg.click('#dcGo'); pg.wait_for_selector('#dcBody tr')
    m = pg.evaluate(ROWS); [print(' ', k, v) for k, v in m.items()]
    assert m['홍가상'] == {'how': 't', 'cand': 0, 'fill': ['jumin', 'addr', 'acct', 'bank'], 'adiff': False, 'bk': 'new', 'sig': 'new', 'on': True, 'n': 6}
    assert m['김가상']['how'] == 'j' and m['김가상']['bk'] == 'new' and m['김가상']['sig'] == 'have' and m['김가상']['fill'] == ['addr']
    assert m['이가상']['adiff'] and m['이가상']['n'] == 2, '계좌가 다르면 고르기 전에는 주소 · 서명만(통장 사본 안 넣음)'
    assert m['박가상']['how'] == '' and m['박가상']['cand'] == 2 and not m['박가상']['on'] and m['최보조']['cand'] == 0 and m['최보조']['how'] == ''
    assert m['정명단']['how'] == 't' and m['정명단']['n'] >= 4
    # 우리 명단에 없는 강사 · 쓰지 않는 칸은 남기지 않음
    s = pg.evaluate("idb.get('docsLink').then(v => JSON.stringify(v))"); assert '남남이' not in s and '학력' not in s and '홍가상' in s
    # 2. 그림 미리 보기 · 크게 보기
    pg.wait_for_function("document.querySelectorAll('.dc-th img').length >= 5", timeout=15000)
    pg.click('tr:has(b:text-is("홍가상")) [data-dcimg="bk"]'); pg.wait_for_selector('#dcBig[open] img'); t = pg.inner_text('#dcBig'); print('크게:', t.replace('\n', ' ')); assert '111-222-330' in t; pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    assert not pg.evaluate("$('dcBig').open") and pg.evaluate("$('tmDlg').open")
    # 3. 보기 · 고르기
    pg.click('[data-dct="ask"]'); assert pg.evaluate("[...document.querySelectorAll('#dcBody tr b')].map(x=>x.textContent)") == ['이가상', '박가상']
    pg.select_option('tr:has(b:text-is("박가상")) [data-dcp="cand"]', '1' if pg.evaluate("DC.rows.find(r=>r.p.name==='박가상').cand[1].jumin") == '870404-2000004' else '0'); pg.wait_for_timeout(100)
    m = pg.evaluate(ROWS); assert m['박가상']['on'] and m['박가상']['n'] >= 5, m['박가상']
    pg.select_option('tr:has(b:text-is("이가상")) [data-dcp="pickAcct"]', '1'); m = pg.evaluate(ROWS); assert m['이가상']['n'] == 4
    pg.select_option('tr:has(b:text-is("이가상")) [data-dcp="pickAcct"]', ''); pg.click('[data-dct="all"]')
    print('단추:', pg.inner_text('#dcOk')); assert pg.inner_text('#dcOk') == '5명 불러오기'
    # 서명을 끄면 서명은 세지 않음 → 다시 켬
    pg.uncheck('[data-dco="sig"]'); assert pg.evaluate("docJob(DC.rows.find(r=>r.p.name==='이가상')).n") == 1; pg.check('[data-dco="sig"]')
    # 4. 확인 창에서 취소하면 그대로, 확인하면 저장. 그림 하나(정명단 서명)는 못 받음
    say['no'] = '불러와 공용'; pg.click('#dcOk'); pg.wait_for_timeout(200); assert pg.evaluate("Object.keys(PIMG.data).length") == 0 and pg.evaluate("$('tmDlg').open")
    say['no'] = ''; SV['bad'].add('sg7'); pg.evaluate("DC.img.clear()"); pg.click('#dcOk'); pg.wait_for_function("!$('tmDlg').open", timeout=20000); pg.wait_for_timeout(400)
    print('확인 창:', dlg[-1].replace('\n', ' / ')); print('안내:', pg.inner_text('#msg')); assert '통장 사본 4명' in dlg[-1] and '서명 4명' in dlg[-1] and '동의' in dlg[-1] and '정명단 서명' in pg.inner_text('#msg')
    P = pg.evaluate("Object.fromEntries(poolPeople().map(p => [dn(p.name), [p.key, p.best.jumin, p.best.bank, p.best.acct, p.best.addr, !!(poolImgP(p,'bk')||0), !!(poolImgP(p,'sig')||0)]]))"); [print(' ', k, v) for k, v in P.items()]
    assert P['홍가상'] == ['j9001011000001', '900101-1000001', '국민은행', '111-222-330', '충남 가상시', True, True] and P['박가상'][1] == '870404-2000004'
    assert P['이가상'][2:4] == ['신한은행', '111-222-332'] and P['이가상'][5:] == [False, True], '명단 계좌를 그대로 쓰면 통장 사본은 넣지 않음'
    assert P['정명단'][:1] == ['j9206061000006'] and P['정명단'][5:] == [True, False] and len(P) == 6
    # 이 PC의 두 기안 명부 빈칸도 채워지고, 있던 값은 그대로
    s = pg.evaluate("wsets.list.filter(w=>/^t[12]$/.test(w.id)).map(w => w.work.roster.filter(r=>r.name==='홍가상'||r.name==='이가상').map(r=>[r.name, r.jumin, r.acct]))"); print('명부:', s)
    assert s == [[['홍가상', '900101-1000001', '111-222-330'], ['이가상', '910303-1000003', '111-222-332']], [['홍가상', '900101-1000001', '111-222-330']]]
    # 5. 지급신청서용: 명부 줄에 그림이 없어도 명단 것을 씀, 줄에 있으면 그것
    s = pg.evaluate("[(bankFor('홍가상','900101-1000001')||{}).url?.slice(0,15), !!sigFor('홍가상','900101-1000001'), sigFor('김가상','880202-2000002').w, bankFor('이가상','910303-1000003'), bankFor('홍가상','')?.w]"); print('신청서용:', s)
    assert s[0] == 'data:image/jpeg' and s[1] and s[2] == 1 and s[3] is None and s[4] == 900
    pg.evaluate("()=>{ wsetOpen ? 0 : 0 }") if False else None
    # 6. 동기화 단위 · 다시 받기 · 백업
    s = pg.evaluate("""async()=>{ const L = await dbsLocal(), K = [...L.keys()].filter(k=>k.startsWith('pp|@img|')), o = L.get(K[0]); const h1 = await dbsHash(o);
      const keep = PIMG.data; await dbsApply([{key: 'pp|@img|jtest', obj: {name:'가짜', bk:'x', bkW:1, bkH:1, ver:'a'}}, {key: K[0], obj: null}]); const n = Object.keys(PIMG.data).length, t = !!PIMG.data.jtest; await poolImgSet(keep);
      const {blob} = await bkMakePlain(), z = await JSZip.loadAsync(blob), kv = JSON.parse(await z.file('backup.json').async('string')).kv;
      return [K.length, h1[0], dbsBiz(K[0], o), dbsLabel(K[0], o), t, n, 'poolImg' in kv, 'docsLink' in kv, 'tutorPool' in kv && !Object.keys(POOL.data).some(k=>k.startsWith('@img'))]; }"""); print('동기화 · 백업:', s)
    assert s[0] == 5 and s[1] == 'v' and s[2] == '' and '통장 사본' in s[3] and s[4] and s[5] == 5 and s[6] and not s[7] and s[8]
    # 7. 알림: 못 받은 정명단만 새 자료 → 이어서 홍가상 서류 그림이 바뀜(바뀐 강사만 받음)
    pg.wait_for_timeout(300); print('단추 알림:', pg.inner_text('#dcNew')); assert pg.inner_text('#dcNew') == '새 자료 1명'
    SV['bad'].clear(); SV['rev'] = 9; h = json.loads(json.dumps(SV['ppl']['p1'])); h['rev'] = 9; h['data']['imgs']['bank'] = F('bk', 8); SV['ppl']['p1'] = h; SV['log'].clear()
    pg.evaluate("()=>{ DC.at = 0; render(); }"); pg.wait_for_function("$('dcNew').textContent === '새 자료 2명'", timeout=8000); print('알림 요청:', SV['log']); assert SV['log'] == [('sync', 7, None)]
    pg.click('[data-act="docOpen"]'); pg.wait_for_selector('#dcBody tr'); m = pg.evaluate(ROWS); print('바뀐 뒤:', m['홍가상'], m['정명단']); assert m['홍가상']['bk'] == 'chg' and m['홍가상']['n'] == 0 and m['정명단']['n'] == 1 and m['김가상']['n'] == 0
    pg.click('#dcNo'); pg.wait_for_timeout(400); print('본 뒤 알림:', pg.inner_text('#dcNew')); assert pg.inner_text('#dcNew') == '새 자료 1명', '골라야 하는 것은 한 번 보면 세지 않음'
    # 8. 명단에서 보기 · 지우기(기안이 없는 강사)
    pg.click('tr[data-rall]:has(b:text-is("정명단"))'); pg.wait_for_timeout(200); pg.click('[data-act="bkPool"]'); pg.wait_for_selector('#bsDel'); pg.click('#bsDel'); pg.wait_for_timeout(500)
    print('지우기:', dlg[-1].replace('\n', ' / ')); assert '공용 강사 명단' in dlg[-1] and not pg.evaluate("Object.values(PIMG.data).some(v=>v.name==='정명단')")
    pg.click('[data-act="sigPool"]'); pg.wait_for_selector('#tmDlg.sigd[open]'); pg.wait_for_timeout(300); bx = pg.query_selector('#sgCv').bounding_box()
    pg.mouse.move(bx['x'] + 60, bx['y'] + 60); pg.mouse.down(); [pg.mouse.move(bx['x'] + 60 + i * 20, bx['y'] + 60 + (i % 3) * 25) for i in range(12)]; pg.mouse.up(); pg.click('#sgOk'); pg.wait_for_timeout(600)
    assert pg.evaluate("Object.values(PIMG.data).find(v=>v.name==='정명단').sigSrc") == 'draw'
    # 9. 다시 열어도 남음 · 열람자는 단추 없음 · 접근 코드는 잠그지 않은 PC에 남기지 않음
    pg.wait_for_timeout(1200); assert pg.evaluate("JSON.stringify({...localStorage}).includes('fake-code-1')") is False
    pg.reload(); pg.wait_for_timeout(2000); assert pg.evaluate("Object.keys(PIMG.data).length") == 5
    pg.evaluate("()=>{ DB.me = {name:'열람', role:'viewer', biz:['nb']}; }"); pg.evaluate(VIEW); pg.wait_for_timeout(300); assert pg.evaluate("!document.querySelector('[data-act=docOpen]')")
    print('errors', errs); assert not errs; b.close()
finally: srv.kill()
