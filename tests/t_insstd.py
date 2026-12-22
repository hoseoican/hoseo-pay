"""보험료 기준(적용 시작 연월별, 06 · 19f) + 사업 담당자 권한(00b bizOv · 19f):
기본 2026 기준 = 예전 고정값과 같은 계산, 2027 줄 추가(요율 바꿈) → 연도별 계산 · 표시 이름 · 없는 해 안내, 지우기 확인,
담당자 계정은 자기 사업만 보이고 관리자 칸은 잠김, 담당자가 고친 칸은 bizOv에만(사업 설정표 원본은 그대로), 다시 열어도 남음"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target
from playwright.sync_api import sync_playwright
srv = start(target(), 8818)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1300, 'height': 900}); route(ctx); errs = []; dlg = []
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dlg.append(d.message), d.accept()))
    pg.goto('http://localhost:8818/index.html'); pg.wait_for_timeout(1500)
    s = pg.evaluate("[insCalc(1000000, '2026-11').g, insCalc(1000000, '2026-11').i, insCalc(2000000, '2026-11').g, insLbl('2026-11').g, insLbl('2026-11').i]"); print('2026 기본:', s)
    assert s == [10640, 2660, 12910, '고용보험료(0.8%)', '산재보험료(0.33%)']
    # 보험료 기준 탭: 기준 추가(다음 7월 = 2026-07) → 고용 0.9 · 산재 0.35
    pg.evaluate("()=>{ bmOpen(); bmTab('ins'); }"); pg.wait_for_timeout(200)
    pg.click('#biAdd'); assert pg.input_value('[data-bi="0|y"]') == '2026-07'
    assert pg.evaluate("[document.querySelectorAll('#biHead th').length, !!document.querySelector('[data-bi=\"0|emp\"]')]") == [3, False], '기본은 적용 시작 · 필요경비율만'
    pg.screenshot(path=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'insstd_min.png'))
    pg.click('#biMore'); pg.wait_for_timeout(100)
    pg.fill('[data-bi="0|emp"]', '0.9'); pg.fill('[data-bi="0|acc"]', '0.35'); pg.click('#biSave'); pg.wait_for_timeout(500)
    print('확인 창:', dlg[-1].split('\n')[0]); assert '2026년 1월 · 2026년 7월부터' in dlg[-1]
    s = pg.evaluate("[insCalc(2000000, '2026-07').g, insCalc(2000000, '2026-07').i, insCalc(2000000, '2026-06').g, insLbl('2026-08').g, insStdNote('2027-08'), insStdNote('2027-03'), insStdY(2026).from]"); print('기간별:', s)
    assert s[0] == 14520 and s[1] == 5640 and s[2] == 12910 and s[3] == '고용보험료(0.9%)' and '2027년 7월 보험료 기준' in s[4] and s[5] == '' and s[6] == '2026-07'
    pg.reload(); pg.wait_for_timeout(1800)
    assert pg.evaluate("insLbl('2026-09').g") == '고용보험료(0.9%)', '다시 열어도 남음'
    # 지우기(확인 창) → 저장
    pg.evaluate("()=>{ bmOpen(); bmTab('ins'); }"); pg.wait_for_timeout(200)
    pg.click('[data-bidel="0"]'); pg.click('#biSave'); pg.wait_for_timeout(500)
    assert any('2026년 7월부터 적용하는 보험료 기준을 지울까요' in m for m in dlg) and pg.evaluate("insStdY('2026-09').from") == '2026-01'
    pg.evaluate("()=>$('bmDlg').close()")
    # 담당자 계정(방학집중형만)
    pg.evaluate("()=>{ DB.me = { role: 'editor', biz: ['vac'], name: '김담당' }; bmOpen(); }"); pg.wait_for_timeout(200)
    s = pg.evaluate("[[...document.querySelectorAll('#bmBody tr')].map(t=>t.dataset.k), $('bmAdd').hidden]"); print('담당자 목록:', s); assert s == [['vac'], True]
    pg.evaluate("()=>bmPick('vac')"); pg.wait_for_timeout(100)
    s = pg.evaluate("[$('bm_name').disabled, $('bm_full').disabled, $('bm_payFmt').disabled, $('bmOnBtn').hidden, $('bmLock').hidden]"); print('잠금:', s); assert s == [True, True, False, True, False]
    pg.fill('#bm_payFmt', '{월}월 {이름} 방학 강사료'); pg.click('#bmSave'); pg.wait_for_timeout(500)
    s = pg.evaluate("[bizCfg('vac').payFmt, BIZ_LIST.find(x=>x.key==='vac').payFmt === bizCfg('vac').payFmt, BIZ_OV.vac.by, $('bmWho').textContent]"); print('담당자 저장:', s)
    assert s[0] == '{월}월 {이름} 방학 강사료' and s[1] is False and s[2] == '김담당' and '김담당' in s[3]
    pg.evaluate("()=>{ $('bmDlg').close(); DB.me = null; }"); pg.wait_for_timeout(1500); pg.reload(); pg.wait_for_timeout(1800)
    assert pg.evaluate("bizCfg('vac').payFmt") == '{월}월 {이름} 방학 강사료', '다시 열어도 남음'
    s = pg.evaluate("[dbsBiz('bz|vac'), dbsBiz('bz|ins'), dbsBiz('bz|list')]"); print('동기화 사업 구분:', s); assert s == ['vac', '@cfg', '@cfg']
    pg.evaluate("()=>{ bmOpen(); bmTab('ins'); }"); pg.wait_for_timeout(200); pg.screenshot(path=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'insstd.png'))
    print('errors', errs); assert not errs; b.close()
finally: srv.kill()
