"""인력 명단 불러오기(13f): 운영관리 인력 명단 엑셀 → 공용 강사 명단. 새로 추가 · 빈칸 채움 · 값 다름(고르기) · 변화 없음,
활동 사업 = 고른 사업(전체 명단에도), 예시 줄(비고 「예:」) 건너뜀, 확인 창 · 다시 열어도 남음"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT
from playwright.sync_api import sync_playwright
import openpyxl
x = os.path.join(OUT, 'roster_fake.xlsx'); wb = openpyxl.Workbook(); ws = wb.active
for r in [['구분','이름','연락처','이메일','지역','분야','비고(특이사항)'], ['주강사','홍길동','010-0000-0000','hong@example.com','천안','','예: 화·목 오전만 가능'],
          ['주강사','박신규','010-4444-4444','park@example.com','아산','',''], ['보조강사','김가상','010-2222-2222','kim@example.com','천안','',''],
          ['주강사','이시험','010-8888-3333','lee@example.com','아산','',''], ['주강사','최같음','010-5555-5555','','천안','','']]: ws.append(r)
wb.save(x)
SETUP = """() => {
  const R = (name, jumin, tel) => ({ name, jumin, org: '프리랜서', tel, bank: '가상은행', acct: '111-222-333', addr: '충남 가상시' });
  const W = (id, b, name, roster) => ({ id, biz: b, name, work: { ym: '2026-12', mainLabel: '주강사', proj: '', roster, lessons: {} }, state: null });
  wsets.list.push(W('t1', 'nb', '12월 1권역', [R('김가상', '880505-2000002', ''), R('이시험', '', '010-1111-3333'), R('최같음', '', '010-5555-5555')]));
  wsetsPersist(); poolRefresh();
}"""
srv = start(target(), 8814)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1400, 'height': 950}); route(ctx); errs = []; dlg = []
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dlg.append(d.message), d.accept()))
    pg.goto('http://localhost:8814/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate(SETUP); pg.wait_for_timeout(300)
    pg.evaluate("()=>{ const r = document.querySelector('#modes input[value=edit]'); r.checked = true; r.dispatchEvent(new Event('change')); ROS.view='all'; editView='ros'; render(); }"); pg.wait_for_timeout(300)
    pg.set_input_files('#poolImpFile', x); pg.wait_for_selector('#tmDlg.pimpd[open]')
    pg.select_option('#piBiz', 'vac'); pg.wait_for_timeout(200)
    st = pg.evaluate("PIMP.rows.map(r => [r.x.name, r.st, r.fill, r.diff, r.on])"); print('처리:', st)
    m = {r[0]: r for r in st}
    assert '홍길동' not in m, '예시 줄은 건너뜀'
    assert m['박신규'][1] == 'new' and m['김가상'][1] == 'fill' and m['김가상'][2] == ['tel'] and m['최같음'][1] == 'tag'
    assert m['이시험'][1] == 'diff' and m['이시험'][3] == ['tel'], '이름 + 연락처 뒤 4자리가 같으면 같은 사람 → 연락처 다름'
    # 이시험 연락처는 엑셀 값으로 고름
    i = [r[0] for r in st].index('이시험')
    pg.select_option(f'select[data-pip="{i}|tel"]', 'x'); pg.wait_for_timeout(100)
    pg.click('#piOk'); pg.wait_for_timeout(800)
    print('확인 창:', dlg[-1].replace('\n', ' / ')); assert '방학집중형' in dlg[-1] and '새로 추가 1명' in dlg[-1]
    P = pg.evaluate("Object.fromEntries(poolPeople().map(p => [p.name, [p.biz, p.best.tel]]))"); print('명단:', P)
    assert P['박신규'] == [['vac'], '010-4444-4444'] and P['김가상'] == [['nb', 'vac'], '010-2222-2222'] and P['최같음'][0] == ['nb', 'vac'] and P['이시험'][1] == '010-8888-3333'
    # 화면: 내 사업 / 전체 · 다시 열어도 남음
    assert pg.evaluate("document.querySelectorAll('#rosAll tbody tr[data-rall]').length") == 4
    pg.wait_for_timeout(1500); pg.reload(); pg.wait_for_timeout(2500)
    s2 = pg.evaluate("(poolPeople().find(p=>p.name==='박신규')||{}).biz"); print('다시 열기:', s2); assert s2 == ['vac']
    print('errors', errs); assert not errs; b.close()
finally: srv.kill()
