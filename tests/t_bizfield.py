"""사업 설정 칸(09b): 화면의 청구내역 서식 · 기본 학급 · 지급신청서 제목 · 내용 서식 · 소속 · 서명란 = 사업 설정 값.
화면에서 고치면 「이번만 적용 중」(다시 열면 사업 설정 값), [이 사업 설정으로 저장]은 확인 창 → 사업 설정(bizOv)에 저장, [되돌리기].
예전에 PC마다 따로 기억하던 값은 사업마다 한 번 어느 쪽을 쓸지 물음. 가짜 자료만 씀"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT
from playwright.sync_api import sync_playwright
srv = start(target(), 8822)
MODE = lambda v: "(()=>{ const r=document.querySelector('#modes input[value=\"%s\"]'); r.checked=true; r.dispatchEvent(new Event('change')); })()" % v
SEED = """async()=>{ setMode('edit'); await new Promise(r=>setTimeout(r,300));
  work.ym='2026-11'; work.roster=[{name:'홍길동',jumin:'9001011234567',bank:'국민',acct:'123-45-678901',addr:'가상시 가상로 1',tel:'010-0000-0000'}];
  work.lessons['2026-11']=[{name:'홍길동',school:'가상초등학교',program:'가나다 과학 교실',dates:'6, 7',time:'13:00~15:00',amt:'40,000',per:''}];
  saveWork(); render(); }"""
ST = "(f => { const w = document.querySelector(`.bf[data-bf=\"${f}\"]`); return [w.querySelector('input').value, w.classList.contains('on'), [...w.querySelectorAll('.bf-st button')].map(b => b.textContent)] })"
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    def page(ls=None):
        ctx = b.new_context(viewport={'width': 1366, 'height': 900}, accept_downloads=True); route(ctx); pg = ctx.new_page(); errs = []; dlg = []; ans = [True]
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dlg.append(d.message), d.accept() if ans[0] else d.dismiss()))
        pg.goto('http://localhost:8822/index.html'); pg.wait_for_timeout(800)
        for k, v in (ls or {}).items(): pg.evaluate("([k,v])=>localStorage.setItem(k,v)", [k, v])
        pg.reload(); pg.wait_for_timeout(1500); return pg, errs, dlg, ans
    # ---------- 1) 사업 설정 값이 칸에 보이고, 새 설정 항목(내용 서식 · 서명란 · 기본 학급)이 사업 관리에 있음
    pg, errs, dlg, ans = page({'biz': 'nb'}); pg.evaluate(SEED); pg.wait_for_timeout(500)
    print('사업 설정 항목:', pg.evaluate("['appFmt','boss','payClass'].map(k => [k in BIZ_FIELDS, BIZ_MINE.includes(k), bizCfg()[k]])"))
    assert pg.evaluate("['appFmt','boss','payClass'].every(k => k in BIZ_FIELDS && BIZ_MINE.includes(k) && !!document.getElementById('bm_' + k))")
    assert pg.evaluate("bizCfg().boss") == '' and '전수진' not in pg.content(), '서명란 기본 문구에 사람 이름이 없음'
    pg.click('#navReview'); pg.wait_for_timeout(600); pg.evaluate(MODE('pay')); pg.wait_for_timeout(700)
    s = pg.evaluate(ST + "('payFmt')"); print('청구내역 서식 칸:', s); assert s == [pg.evaluate("bizCfg().payFmt"), False, []]
    assert pg.evaluate("$('payClass').value") == '초등학교' and pg.evaluate("$('payMoreSum').textContent").startswith('<25.P4C')
    # ---------- 2) 화면에서 고치면 「이번만 적용 중」 — 표에 바로 쓰이고, 되돌리기는 한 번 더 물음
    pg.evaluate("$('payMore').open = true"); pg.fill('#payFmt', '{연도}년 {월}월 시험 서식 {이름}'); pg.wait_for_timeout(400)
    s = pg.evaluate(ST + "('payFmt')"); det = pg.evaluate("buildPayRows().rows[0].detail"); print('고친 뒤:', s, '| 청구내역:', det)
    assert s[1] and s[2] == ['이 사업 설정으로 저장', '되돌리기'] and det == '2026년 11월 시험 서식 홍O동' and pg.inner_text('.bf[data-bf="payFmt"] .bf-on') == '이번만 적용 중'
    assert pg.evaluate("bizCfg().payFmt").startswith('<25.P4C'), '아직 사업 설정은 그대로'
    ans[0] = False; pg.click('[data-bfundo="payFmt"]'); pg.wait_for_timeout(200); assert '되돌릴까요' in dlg[-1] and pg.evaluate("$('payFmt').value").startswith('{연도}년')
    ans[0] = True; pg.click('[data-bfundo="payFmt"]'); pg.wait_for_timeout(300); s = pg.evaluate(ST + "('payFmt')"); print('되돌리기:', s); assert s[0].startswith('<25.P4C') and not s[1]
    # ---------- 3) 저장하지 않은 값은 다시 열면 사업 설정 값
    pg.fill('#payFmt', '저장 안 한 서식 {이름}'); pg.fill('#payClass', '중학교'); pg.wait_for_timeout(300)
    pg.reload(); pg.wait_for_timeout(1500); pg.click('#navReview'); pg.wait_for_timeout(600); pg.evaluate(MODE('pay')); pg.wait_for_timeout(700)
    s = pg.evaluate("[$('payFmt').value.slice(0, 8), $('payClass').value, document.querySelectorAll('.bf.on').length, Object.keys(localStorage).filter(k => /^payFmt|^payClassDefault/.test(k))]"); print('다시 연 뒤:', s)
    assert s == ['<25.P4C.', '초등학교', 0, []]
    # ---------- 4) [이 사업 설정으로 저장]: 확인 창(취소하면 그대로) → 저장 → 사업 설정에 남음
    pg.evaluate("$('payMore').open = true"); pg.fill('#payFmt', '{연도}년 {월}월 새 서식 {이름}'); pg.wait_for_timeout(300)
    ans[0] = False; pg.click('[data-bfsave="payFmt"]'); pg.wait_for_timeout(300); print('저장 확인 창:', dlg[-1].replace('\n', ' / ')[:110])
    assert '모든 PC에 적용' in dlg[-1] and '바꿀 값: {연도}년 {월}월 새 서식 {이름}' in dlg[-1] and pg.evaluate("bizCfg().payFmt").startswith('<25.P4C')
    ans[0] = True; pg.click('[data-bfsave="payFmt"]'); pg.wait_for_timeout(600)
    s = pg.evaluate("(async()=>[bizCfg().payFmt, (await idb.get('bizOv')).nb.payFmt, !!BIZ_OV.nb.at, document.querySelectorAll('.bf.on').length, $('msg').textContent])()"); print('저장 뒤:', s)
    assert s[0] == s[1] == '{연도}년 {월}월 새 서식 {이름}' and s[2] and s[3] == 0 and '사업 설정에 저장했습니다' in s[4]
    pg.reload(); pg.wait_for_timeout(1500); assert pg.evaluate("bizCfg().payFmt") == '{연도}년 {월}월 새 서식 {이름}', '다시 열어도 남음'
    # ---------- 5) 지급신청서(증빙): 제목은 강사료 · 자문료가 따로, 서명란이 비면 확인할 것에 뜨고 이름 자리를 비운 문구로 나옴
    pg.click('#navReview'); pg.wait_for_timeout(600); pg.evaluate(MODE('app')); pg.wait_for_timeout(800)
    s = pg.evaluate("[$('appTitle').value, $('appMoreSum').textContent, $('appBoss').value, document.querySelector('.bf[data-bf=appBoss]').classList.contains('need'), CHK.items.map(x => x.who)]"); print('지급신청서:', s)
    assert s[0] == pg.evaluate("bizCfg().appLec") and s[2] == '' and s[3] and '서명란' in s[4] and '사업책임자 :' in pg.inner_text('#paper') and '(인 또는 서명)' in pg.inner_text('#paper')
    pg.click('#chkBox [data-chk="%d"]' % s[4].index('서명란')); pg.wait_for_timeout(300)
    assert pg.evaluate("[$('appMore').open, document.activeElement.id]") == [True, 'appBoss'], '[고치러 가기] → 접힌 칸이 펼쳐지고 서명란에 커서'
    pg.keyboard.type('사업책임자 : 홍가상 (인 또는 서명)'); pg.wait_for_timeout(300)
    assert '홍가상' in pg.inner_text('#paper') and '서명란' not in pg.evaluate("CHK.items.map(x => x.who)")
    pg.click('[data-bfsave="appBoss"]'); pg.wait_for_timeout(600); assert pg.evaluate("bizCfg().boss") == '사업책임자 : 홍가상 (인 또는 서명)'
    with pg.expect_download(timeout=60000) as d: pg.evaluate("exportApp()")
    import openpyxl; fp = os.path.join(OUT, 'bizfield_app.xlsx'); d.value.save_as(fp)
    cells = [str(c) for ws in openpyxl.load_workbook(fp) for r in ws.iter_rows(values_only=True) for c in r if c]
    print('지급신청서 엑셀:', [c for c in cells if '홍가상' in c or '지급 신청서' in c][:3]); assert any('홍가상' in c for c in cells) and any(c == pg.evaluate("bizCfg().appLec") for c in cells)
    pg.click('#appPartSel label:has(input[value="fee"])'); pg.wait_for_timeout(600); pg.evaluate(MODE('app')); pg.wait_for_timeout(500)
    assert pg.evaluate("$('appTitle').value") == pg.evaluate("bizCfg().appFee"), '자문료 제목은 따로'
    pg.click('#appPartSel label:has(input[value="lec"])'); pg.wait_for_timeout(500)
    # ---------- 6) {연도}: 칸에는 원문, 쓸 때 지금 달의 연도(다른 사업으로 바꾸면 그 사업 값)
    pg.click('#bizSel label:has(input[value="aisw"])'); pg.wait_for_timeout(900)
    s = pg.evaluate("[biz, $('appTitle').value, bfText('appTitle'), $('payFmt').value]"); print('AISW:', s)
    assert s[0] == 'aisw' and '{연도}' in s[1] and '{연도}' not in s[2] and s[2].endswith('디지털새싹 강사 인건비 지급 신청서') and s[3] == pg.evaluate("bizCfg('aisw').payFmt")
    # ---------- 7) 열람 전용 계정: 저장 단추 없음(되돌리기만)
    pg.click('#bizSel label:has(input[value="nb"])'); pg.wait_for_timeout(900); pg.evaluate(MODE('pay')); pg.wait_for_timeout(600)
    pg.evaluate("DB.me = { name: '열람가상', role: 'viewer', biz: ['nb'], active: true }; bfLoad(); $('payMore').open = true"); pg.fill('#payClass', '고등학교'); pg.wait_for_timeout(300)
    s = pg.evaluate(ST + "('payClass')"); print('열람자:', s); assert s[1] and s[2] == ['되돌리기']
    pg.evaluate("DB.me = null")
    print('errors', errs)
    # ---------- 8) 예전에 이 PC가 따로 기억하던 값: 물어볼 것으로 옮기고(예전 자리는 비움), 사업 설정과 다르면 한 번 물음
    OLD = {'biz': 'nb', 'payFmt': '<옛>_{지출일}_PC가 기억한 서식_{이름}', 'appBoss': '사업책임자 : 옛가상 (인 또는 서명)', 'appOrg': '프리랜서', 'payClassDefault': '초등학교', 'appFmt': '', 'appTitle_aisw': '2026년 디지털새싹 강사 인건비 지급 신청서', 'payFmt_aisw': 'AISW PC 서식 {월}월'}
    pg, errs, dlg, ans = page(OLD)
    s = pg.evaluate("[Object.keys(localStorage).filter(k => /^(payFmt|appBoss|appOrg|appFmt|appTitle|payClassDefault)/.test(k)), JSON.parse(localStorage.getItem('hp_bfPend')||'{}'), bfPendList().map(x => x.key).sort(), $('bfDlg').open]"); print('옮김:', s)
    assert s[0] == [] and s[2] == ['boss', 'payFmt'] and s[3], '같은 값(소속 · 기본 학급) · 빈 값은 묻지 않음, AISW 것은 그 사업을 열 때'
    assert sorted(s[1].keys()) == ['aisw', 'nb'] and list(s[1]['aisw'].keys()) == ['payFmt'], '사업 설정과 같은 값은 바로 치움({연도}가 숫자로 기억된 제목 포함), 다른 사업 것은 그 사업을 열 때 물음'
    rows = pg.evaluate("[...document.querySelectorAll('#bfBody tr')].map(tr => [tr.cells[0].textContent, tr.cells[1].textContent.trim(), tr.cells[2].textContent.trim(), (tr.querySelector('input:checked')||{}).value||''])"); print('물음 창:', rows)
    assert [r[3] for r in rows] == ['pc', 'pc'], '사업 설정이 처음 값 그대로면 이 PC 값을 먼저 골라 둠'
    assert pg.evaluate("bfGet('payFmt')") == OLD['payFmt'], '답하기 전에는 이 PC 값이 그대로 쓰임'
    # [나중에] → 이번만 적용 중으로 계속, 다시 열면 또 물음
    pg.click('#bfLater'); pg.wait_for_timeout(300); pg.click('#navPay'); pg.wait_for_timeout(600); pg.evaluate(MODE('pay')); pg.wait_for_timeout(500)
    s = pg.evaluate(ST + "('payFmt')"); print('나중에:', s); assert s[0] == OLD['payFmt'] and s[1]
    pg.reload(); pg.wait_for_timeout(1700); assert pg.evaluate("$('bfDlg').open"), '다시 열면 한 번 더 물음'
    # 서명란은 이 PC 값, 서식은 사업 설정 값으로 → 확인 창 → 저장
    pg.check('#bfBody input[name="bf_payFmt"][value="biz"]'); n0 = len(dlg); pg.click('#bfGo'); pg.wait_for_timeout(700)
    print('확인 창:', dlg[-1].replace('\n', ' / ')[:120]); assert len(dlg) == n0 + 1 and '이 PC 값 1개' in dlg[-1] and '지워집니다' in dlg[-1]
    s = pg.evaluate("[$('bfDlg').open, bizCfg().boss, bizCfg().payFmt.slice(0, 8), bfPendList().length, 'nb' in JSON.parse(localStorage.getItem('hp_bfPend')||'{}'), Object.keys(bfTmp).length]"); print('저장 뒤:', s)
    assert s == [False, OLD['appBoss'], '<25.P4C.', 0, False, 0]
    pg.reload(); pg.wait_for_timeout(1700); assert not pg.evaluate("$('bfDlg').open") and pg.evaluate("bizCfg().boss") == OLD['appBoss'], '다시 묻지 않음'
    # 다른 사업을 열면 그 사업 것을 물음({연도}가 숫자로 기억된 제목은 같은 값으로 봄)
    pg.click('#bizSel label:has(input[value="aisw"])'); pg.wait_for_timeout(1200)
    s = pg.evaluate("[$('bfDlg').open, bfPendList().map(x => x.key), $('bfNote').textContent.slice(0, 12)]"); print('AISW를 열면:', s); assert s[0] and s[1] == ['payFmt'] and s[2].startswith('AISW교육센터')
    pg.click('#bfAllBiz'); pg.click('#bfGo'); pg.wait_for_timeout(600); assert not pg.evaluate("$('bfDlg').open") and pg.evaluate("localStorage.getItem('hp_bfPend')") in ('{}', None)
    print('errors', errs); b.close()
finally: srv.kill()
