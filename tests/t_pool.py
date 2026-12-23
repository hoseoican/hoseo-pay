"""공용 강사 명단(13d, 예전 전체 명부를 합침): 여러 사업의 수기 기안 명부 → 한 사람 한 줄 · 활동 사업 표시, 개인식별번호가 같으면 한 사람,
값이 다르면 「다름」, 사업 거르기 · 내 사업/전체, 명단에서 고치면 두 사업 기안 명부 모두에 반영(확인 창), 활동 사업 직접 더하기, 다시 열어도 남음"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target
from playwright.sync_api import sync_playwright
SETUP = """() => {
  const R = (name, jumin, tel) => ({ name, jumin, org: '프리랜서', tel, bank: '가상은행', acct: '111-222-333', addr: '충남 가상시' });
  const W = (id, b, name, roster) => ({ id, biz: b, name, work: { ym: '2026-12', mainLabel: '주강사', proj: '', roster, lessons: {} }, state: null });
  wsets.list.push(W('t1', 'nb', '12월 1권역', [R('홍길동', '900101-1000001', '010-1111-1111'), R('김가상', '880505-2000002', '010-2222-2222')]));
  wsets.list.push(W('t2', 'vac', '1월 방학', [R('홍길동', '900101-1000001', '010-9999-9999'), R('이시험', '', '010-3333-3333')]));
  wsetsPersist(); poolRefresh();
}"""
srv = start(target(), 8808)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(); route(ctx); errs = []; dlg = []
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dlg.append(d.message), d.accept()))
    pg.goto('http://localhost:8808/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate(SETUP); pg.wait_for_timeout(300)
    P = pg.evaluate("poolPeople().map(p => [p.name, p.biz, p.diff, p.gians.length])"); print('명단:', P)
    hong = next(x for x in P if x[0] == '홍길동'); assert hong[1] == ['nb', 'vac'] and hong[2] == ['tel'] and hong[3] == 2
    assert len(P) == 3 and next(x for x in P if x[0] == '이시험')[1] == ['vac']
    assert len(pg.evaluate("Object.keys(POOL.data)")) == 4, '사업 조각 4개(nb 2 · vac 2)'
    # 화면: 수기 입력 → 강사 명부 → 공용 강사 명단
    pg.evaluate("()=>{ const r = document.querySelector('#modes input[value=edit]'); r.checked = true; r.dispatchEvent(new Event('change')); }"); pg.wait_for_timeout(300)
    pg.evaluate("()=>{ ROS.view = 'all'; editView = 'ros'; render(); }"); pg.wait_for_timeout(300)
    s = pg.evaluate("[document.querySelectorAll('#rosAll tbody tr[data-rall]').length, [...document.querySelectorAll('[data-pfb]')].map(x=>x.textContent)]"); print('화면:', s)
    assert s[0] == 3 and s[1][:2] == ['앵커늘봄학교 고도화 1권역', '방학집중형']
    pg.evaluate("()=>document.querySelector('[data-pfb=vac]').click()"); pg.wait_for_timeout(200)
    assert pg.evaluate("document.querySelectorAll('#rosAll tbody tr[data-rall]').length") == 2, '방학집중형만'
    pg.evaluate("()=>document.querySelector('[data-pfb=vac]').click()")
    # 고치기: 연락처 맞추고 활동 사업에 소외지역형 더함 → 두 사업 기안 모두 반영
    k = pg.evaluate("poolPeople().find(p=>p.name==='홍길동').key")
    pg.evaluate(f"()=>document.querySelector('tr[data-rall=\"{k}\"]').click()"); pg.wait_for_timeout(200)
    pg.evaluate("()=>{ document.querySelector('#paper input[data-rf=tel]').value = '010-5555-5555'; document.querySelector('#paper input[data-pb=rural]').checked = true; document.querySelector('#paper [data-rsave]').click(); }")
    pg.wait_for_timeout(700)
    print('확인 창:', dlg[-1].replace('\n', ' / ')); assert '기안 2곳' in dlg[-1] and '소외지역형' in dlg[-1]
    s = pg.evaluate("[wsets.list.filter(w=>w.id[0]==='t').map(w=>w.work.roster.find(r=>r.name==='홍길동').tel), poolPeople().find(p=>p.name==='홍길동').biz, poolPeople().find(p=>p.name==='홍길동').diff]")
    print('반영:', s); assert s == [['010-5555-5555', '010-5555-5555'], ['nb', 'vac', 'rural'], []]
    # 다시 열어도 남음(IndexedDB)
    pg.wait_for_timeout(1800); pg.reload(); pg.wait_for_timeout(2500)
    s = pg.evaluate("(poolPeople().find(p=>p.name==='홍길동')||{}).biz"); print('다시 열기:', s); assert s == ['nb', 'vac', 'rural']
    # 가져오기 목록에 공용 명단 사람이 들어감(다른 사업 강사)
    pg.evaluate("()=>setBiz('nb')"); pg.wait_for_timeout(300)
    s = pg.evaluate("rosPeople().then(P => P.map(p => p.name))"); print('가져오기 목록(1권역):', s); assert '이시험' in s
    # 다른 PC에서 명단으로 고친 값(더 새로움) → 「명단에서 고친 정보 반영」 → 이 PC 명부에 반영
    pg.evaluate(f"()=>{{ POOL.data['@edit|{k}'] = {{ key: '{k}', name: '홍길동', f: {{ ...poolPeople().find(p=>p.name==='홍길동').best, tel: '010-7777-7777' }}, at: Date.now() + 5000 }}; }}")
    assert pg.evaluate("poolPeople().filter(p=>p.pend.length).length") == 1
    pg.evaluate("()=>{ const r = document.querySelector('#modes input[value=edit]'); r.checked = true; r.dispatchEvent(new Event('change')); ROS.view = 'all'; editView = 'ros'; render(); }"); pg.wait_for_timeout(300)
    pg.evaluate("()=>document.querySelector('[data-act=poolPend]').click()"); pg.wait_for_timeout(600)
    s = pg.evaluate("[wsets.list.filter(w=>w.id[0]==='t').map(w=>w.work.roster.find(r=>r.name==='홍길동').tel), poolPeople().filter(p=>p.pend.length).length]")
    print('반영 단추:', s); assert s == [['010-7777-7777', '010-7777-7777'], 0]
    print('errors', errs); assert not errs; b.close()
finally: srv.kill()
