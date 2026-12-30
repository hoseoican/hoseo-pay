"""수업 자료 모양 「연수 · 강의」(00b LES_KIND — 강사연수 강사료처럼 학교 수업이 아닌 사업):
사업 관리에서 고르면 수업 표 · 월별 출강 내역이 「강사 · 장소 · 연수 프로그램명」, 보조강사 칸 없음, 단가를 비우면 기본 단가(100,000),
보험 공제 없음(내역 검토는 인적사항 · 출강 내역만), 엑셀 가져오기는 두 벌의 머리글을 모두 읽음. 학교 수업 사업은 그대로. 가짜 자료만 씀"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT
from playwright.sync_api import sync_playwright
import openpyxl
srv = start(target(), 8828)
MODE = lambda v: "(()=>{ const r=document.querySelector('#modes input[value=\"%s\"]'); r.checked=true; r.dispatchEvent(new Event('change')); })()" % v
HEAD = "[...document.querySelectorAll('#paper table.m-edit thead th')].map(t=>t.textContent.trim()).filter(Boolean)"
STEPS = "[...document.querySelectorAll('#revFlow [data-rev]')].map(b=>b.dataset.rev)"
# 가져올 엑셀을 화면 안에서 만들어 [엑셀에서 수업 가져오기]에 넣음
IMP = """([fname, head, rows]) => { const w = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([[], head, ...rows]), '월별 수업 일수');
  lesImpOpen(fname, XLSX.write(w, { type: 'array', bookType: 'xlsx' })); }"""
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1500, 'height': 1000}, accept_downloads=True); route(ctx); pg = ctx.new_page(); errs = []; dlg = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dlg.append(d.message[:120]), d.accept()))
    pg.goto('http://localhost:8828/index.html'); pg.wait_for_timeout(1500)

    # 1) 사업 관리: 1권역을 복사해 새 사업 → 수업 자료 모양 「연수 · 강의」
    pg.evaluate("()=>{ bmOpen(); $('bmAdd').click(); }")
    s = pg.evaluate("[$('bm_kind').value, $('bmUnitRow').hidden, $('bmKindNote').hidden, $('bm_ins').checked, $('bm_ins').disabled, $('bm_acqHead').closest('.fld').hidden]")
    print('복사한 처음 모습:', s); assert s == ['class', True, True, True, False, False], s
    pg.fill('#bm_name', '시험 강사연수'); pg.fill('#bm_word', '시험 강사연수'); pg.fill('#bm_appFmt', '{월}월 강사연수({구분})')
    pg.select_option('#bm_kind', 'train')
    s = pg.evaluate("[$('bmUnitRow').hidden, $('bmKindNote').hidden, $('bm_ins').checked, $('bm_ins').disabled, $('bm_acqHead').closest('.fld').hidden, $('bm_unit').placeholder]")
    print('연수 · 강의를 고르면:', s); assert s == [False, False, False, True, True, '비우면 100,000'], s
    pg.select_option('#bm_kind', 'class')   # 되돌리면 보험 공제 체크도 되돌아옴
    assert pg.evaluate("[$('bm_ins').checked, $('bm_ins').disabled, $('bmUnitRow').hidden]") == [True, False, True]
    pg.select_option('#bm_kind', 'train')
    pg.evaluate("()=>$('bmSave').click()"); pg.wait_for_timeout(700)
    k = pg.evaluate("(BIZ.find(x=>x.name==='시험 강사연수')||{}).key"); print('추가:', k, '|', pg.evaluate("$('bmMsg').textContent"))
    c = pg.evaluate(f"(({{kind, ins, unit}}) => [kind, ins, unit])(bizCfg('{k}'))"); assert c == ['train', False, ''], c
    assert '연수 · 강의' in pg.evaluate(f"document.querySelector('#bmBody tr[data-k={k}] small').textContent")
    assert pg.evaluate(f"[isTrain('{k}'), isTrain('nb'), trainUnit('{k}'), lesW('{k}').place, lesW('nb').place]") == [True, False, 100000, '장소', '학교명']
    pg.evaluate("()=>$('bmDlg').close()")

    # 2) 수기 입력: 낱말 · 보조강사 칸 없음 · 강사 구분 칸 숨김 · 단가를 비우면 100,000
    pg.evaluate(f"""async()=>{{ setBiz('{k}'); setMode('edit'); await new Promise(r=>setTimeout(r,300));
      work.ym='2026-11'; work.roster=[{{name:'홍길동',jumin:'9001011234567',bank:'국민',acct:'123-45-678901',addr:'충남 가상시 1'}},{{name:'김철수',jumin:'9505052345678',bank:'농협',acct:'987-65-432109',addr:'충남 가상시 2'}}];
      work.lessons['2026-11']=[{{name:'홍길동',school:'가상대학교 강의동 201호',program:'가나다 역량 강화 연수',dates:'6, 13',time:'10:00~12:00',amt:'',per:'',sName:'',sDates:'',sTime:'',sAmt:''}},
        {{name:'김철수',school:'가상연수원 대강당',program:'라마바 안전 연수',dates:'20',time:'13:00~16:00',amt:'150,000',per:'',sName:'',sDates:'',sTime:'',sAmt:''}}];
      saveWork(); render(); }}""")
    pg.wait_for_timeout(500)
    h = pg.evaluate(HEAD); print('수업 표:', h[:10])
    assert h[:10] == ['연번', '강사', '장소', '연수 프로그램명', '일자', '시간', '단가(원)', '일일차수', '차수', '총액(원)'], h
    assert not any('보조' in x for x in h) and pg.locator('#paper table.m-edit input[data-f=sName]').count() == 0
    assert pg.evaluate("$('eMain').closest('label').hidden") and pg.evaluate("document.querySelector('#paper input[data-f=amt]').placeholder") == '100,000'
    t = pg.evaluate("[$('c-tot-0').textContent, $('c-tot-1').textContent, $('c-sum').textContent, $('c-ssum')]"); print('총액:', t)
    assert t == ['400,000', '450,000', '850,000', None], t      # 홍길동: 100,000 × (2일 × 2시간) / 김철수: 150,000 × 3시간
    assert '보조' not in pg.evaluate("[...document.querySelectorAll('#paper .bulkbar[data-bulk=les] .bcol option')].map(o=>o.textContent).join(',')")
    assert '기본 단가(100,000원)' in pg.evaluate("document.querySelector('#paper .eh-line .tipbody').textContent")
    pg.screenshot(path=os.path.join(OUT, 'train_edit.png'))

    # 3) 기본 단가를 사업 관리에서 바꾸면 단가를 비운 수업이 그 값으로
    pg.evaluate(f"()=>{{ bmOpen(); bmPick('{k}'); }}"); pg.fill('#bm_unit', '30,000'); pg.evaluate("()=>$('bmSave').click()"); pg.wait_for_timeout(700); pg.evaluate("()=>$('bmDlg').close()")
    assert pg.evaluate(f"[bizCfg('{k}').unit, trainUnit('{k}'), $('c-tot-0').textContent, document.querySelector('#paper input[data-f=amt]').placeholder]") == ['30000', 30000, '120,000', '30,000']
    pg.evaluate(f"()=>{{ bmOpen(); bmPick('{k}'); }}"); assert pg.input_value('#bm_unit') == '30,000'
    pg.fill('#bm_unit', ''); pg.evaluate("()=>$('bmSave').click()"); pg.wait_for_timeout(700); pg.evaluate("()=>$('bmDlg').close()")
    assert pg.evaluate(f"[trainUnit('{k}'), $('c-tot-0').textContent]") == [100000, '400,000']

    # 4) 화면이 쓰는 표(메모리 엑셀)의 머리글도 같은 낱말, 첫 줄 안내문은 비움
    d = pg.evaluate("XLSX.utils.sheet_to_json(buildInternalWb().w.Sheets['월별 수업 일수'], {header:1, defval:''}).slice(0, 3)"); print('월별 수업 일수:', d[1][:9], '| 첫 줄', [x for x in d[0] if x])
    assert d[1][:9] == ['연번', '강사', '장소', '연수 프로그램명', '일자', '시간', '금액', '차수', '총액'] and not any(d[0]) and d[2][1] == '홍길동' and d[2][6] == '100,000', d

    # 5) 내역 검토: 단계는 강사 인적사항 · 월별 출강 내역 둘, 취득신고 칸 없음
    pg.click('#navReview'); pg.wait_for_timeout(800)
    s = pg.evaluate(STEPS); print('내역 검토 단계:', s, '|', pg.evaluate("mode")); assert s == ['info', 'days'] and pg.evaluate("mode") == 'info'
    ic = pg.evaluate("lastInfo.cols"); print('인적사항 칸:', ic); assert '취득신고' not in ic and '청구액' in ic and '검증' in ic
    assert pg.evaluate("lastInfo.raw.map(r => r[lastInfo.cols.indexOf('청구액')])") == ['450,000', '400,000']
    assert '1/2' in pg.inner_text('#nextBar') and '월별 출강 내역' in pg.inner_text('#nextBar')
    pg.evaluate(MODE('days')); pg.wait_for_timeout(900)
    dc = pg.evaluate("lastDays.cols"); print('출강 내역 칸:', dc); assert dc[:4] == ['연번', '강사', '장소', '연수 프로그램명'] and '보조강사' not in dc
    assert pg.input_value('#note') == '' and '2/2' in pg.inner_text('#nextBar') and '대량청구 일괄등록' in pg.inner_text('#nextBar')
    assert pg.evaluate("['allIns','allAcq'].map(id => $(id).closest('label').hidden || $(id).checked)") == [True, True] and pg.evaluate("[$('allIns').checked, $('allAcq').checked, $('allInsNote').hidden]") == [False, False, True]
    pg.fill('#q', '김철수'); pg.click('#qGo'); pg.wait_for_timeout(500)   # 성명 조회가 「강사」 칸에서 찾음
    assert pg.evaluate("lastDays.data.length") == 1; pg.click('#qClear'); pg.wait_for_timeout(400); assert pg.evaluate("lastDays.data.length") == 2
    pg.screenshot(path=os.path.join(OUT, 'train_days.png'))
    with pg.expect_download(timeout=60000) as dl: pg.evaluate("exportAll()")
    f = os.path.join(OUT, 'train_all.xlsx'); dl.value.save_as(f); wbx = openpyxl.load_workbook(f)
    cells = {n: [str(c.value) for row in wbx[n].iter_rows(min_row=1, max_row=6) for c in row if c.value is not None] for n in wbx.sheetnames}; print('통합 엑셀 시트:', wbx.sheetnames)
    assert len(wbx.sheetnames) == 2 and any('연수 프로그램명' in v and '장소' in v and '강사' in v for v in cells.values()) and not any('취득신고' in v or '보조강사' in v for v in cells.values()), cells

    # 6) 지급 청구: 산재 · 고용보험 공제 없이 기타소득세만, 「보험료 제외」 체크 칸은 숨김
    pg.evaluate(MODE('pay')); pg.wait_for_timeout(900)
    r = pg.evaluate("[...document.querySelectorAll('#paper table.m-pay tbody tr')].filter(tr=>!tr.classList.contains('sum')).map(tr=>{ const c=[...tr.cells].map(td=>td.textContent.trim().replace(/,/g,'')); return [c[1], +c[6], c[7], c[8], +c[9], +c[11]]; })"); print('지급 청구:', r)
    assert sorted(r) == [['김철수', 450000, '', '', 39600, 410400], ['홍길동', 400000, '', '', 35200, 364800]], r
    assert pg.evaluate("[insOn(), insBiz(), $('payNoIns').closest('label').hidden]") == [False, False, True]

    # 7) 지급신청서: {구분}은 「강사」, 산출근거는 단가 × 시간 × 일수
    pg.evaluate(MODE('app')); pg.wait_for_timeout(900)
    a = pg.evaluate("[...document.querySelectorAll('#paper table tbody tr')].map(tr=>[...tr.cells].map(td=>td.innerText.trim())).filter(c=>c.length > 8).map(c=>[c[2], c[6], c[7]])"); print('지급신청서:', a)
    assert ['홍길동', '11월 강사연수(강사)', '100,000원*2시간*2일'] in a and ['김철수', '11월 강사연수(강사)', '150,000원*3시간*1일'] in a, a

    # 8) 처리 현황: 반영하면 보험료 0, 진행 표에 보험료 집계 · 취득신고 열이 없음
    pg.evaluate(MODE('edit')); pg.wait_for_timeout(500)
    pg.evaluate("()=>[...document.querySelectorAll('#paper button')].find(x => x.textContent.trim() === '처리 현황에 반영').click()"); pg.wait_for_timeout(1500)
    rec = pg.evaluate("(async()=>{ const g = (await histLoad()).groups[histKey(biz, 'lec', '2026-11')]; return Object.values(g.specs)[0].rows.map(r => [r.name, r.amt, r.ins1 || 0, r.ins2 || 0, r.net]); })()"); print('처리 현황 기록:', rec)
    assert sorted(rec) == [['김철수', 450000, 0, 0, 410400], ['홍길동', 400000, 0, 0, 364800]], rec
    assert pg.evaluate("statSteps().map(s => s[0])") == ['days', 'pay', 'app', 'reg']

    # 9) 엑셀에서 수업 가져오기: 연수 낱말 머리글 · 학교 수업 낱말 머리글 모두 읽음, 강사 구분 줄은 없음
    pg.evaluate(IMP, ['2026년 12월 강사연수.xlsx', ['연번', '강사', '장소', '연수 프로그램명', '일자', '시간', '금액', '차수', '총액'], [['1', '홍길동', '가상대학교 세미나실', '사아자 디지털 연수', '4, 11', '10:00~12:00', '100,000', '4', '400,000'], ['2', '이영희', '가상연수원', '차카타 놀이 연수', '18', '14:00~16:00', '', '2', '']]])
    pg.wait_for_timeout(600)
    s = pg.evaluate("[document.querySelector('#tmDlg .li-lab').hidden, [...document.querySelectorAll('#tmDlg .li-tbl thead th')].slice(0, 3).map(t=>t.textContent), document.querySelectorAll('#tmDlg .li-tbl tbody tr').length]"); print('가져오기 창:', s)
    assert s == [True, ['강사', '장소', '연수 프로그램명'], 2], s
    pg.click('#tmOk'); pg.wait_for_timeout(800)
    L = pg.evaluate("work.lessons['2026-12'].map(x => [x.name, x.school, x.program, x.dates, x.amt])"); print('가져온 12월:', L, '|', pg.inner_text('#msg')[:70])
    assert [x[:3] for x in L] == [['홍길동', '가상대학교 세미나실', '사아자 디지털 연수'], ['이영희', '가상연수원', '차카타 놀이 연수']] and pg.evaluate("work.mainLabel") == '주강사' and '주강사' not in pg.inner_text('#msg'), L
    pg.evaluate(IMP, ['2027년 1월 강사료.xlsx', ['연번', '주강사', '학교명', '프로그램', '일자', '시간', '금액', '차수', '총액'], [['1', '김철수', '가상대학교 강당', '파하 학교 수업 낱말 파일', '8', '10:00~12:00', '50,000', '2', '100,000']]])
    pg.wait_for_timeout(600); assert pg.evaluate("document.querySelector('#tmDlg .li-lab').hidden"); pg.click('#tmOk'); pg.wait_for_timeout(800)
    assert pg.evaluate("work.lessons['2027-01'].map(x => [x.name, x.school, x.program])") == [['김철수', '가상대학교 강당', '파하 학교 수업 낱말 파일']]

    # 10) 보조강사가 이미 적힌 수업이 있으면 칸이 보임(보이지 않는 값이 합계에 들어가지 않게)
    pg.evaluate("()=>{ curLessons()[0].sName = '김철수'; saveWork(); render(); }"); pg.wait_for_timeout(400)
    assert '보조강사' in pg.evaluate(HEAD) and pg.locator('#paper table.m-edit input[data-f=sName]').count() == 1
    pg.evaluate("()=>{ curLessons()[0].sName = ''; saveWork(); render(); }"); pg.wait_for_timeout(400); assert '보조강사' not in pg.evaluate(HEAD)

    # 11) 학교 수업 사업(1권역)은 그대로, 취득신고 화면을 보다가 연수 사업으로 오면 강사 인적사항으로
    pg.evaluate("""async()=>{ setBiz('nb'); setMode('edit'); await new Promise(r=>setTimeout(r,300));
      work.ym='2026-11'; work.roster=[{name:'홍길동',jumin:'9001011234567',bank:'국민',acct:'123-45-678901'}];
      work.lessons['2026-11']=[{name:'홍길동',school:'가상초등학교',program:'가나다 과학 교실',dates:'6',time:'14:00~15:00',amt:'',per:'',sName:'',sDates:'',sTime:'',sAmt:''}];
      saveWork(); render(); }"""); pg.wait_for_timeout(500)
    h = pg.evaluate(HEAD); print('1권역 수업 표:', h[:5], '…', h[10:15])
    assert h[:4] == ['연번', '주강사', '학교명', '프로그램'] and h[10:15] == ['보조강사', '보조 일자', '보조 시간', '단가(원)', '보조 총액(원)'] and not pg.evaluate("$('eMain').closest('label').hidden")
    assert pg.evaluate("[$('c-tot-0').textContent, document.querySelector('#paper input[data-f=amt]').placeholder]") == ['40,000', '40,000']
    d = pg.evaluate("XLSX.utils.sheet_to_json(buildInternalWb().w.Sheets['월별 수업 일수'], {header:1, defval:''}).slice(0, 2)")
    assert d[1][:4] == ['연번', '주강사', '학교명', '프로그램'] and '초등학생의 수업은' in d[0][3], d
    pg.click('#navReview'); pg.wait_for_timeout(800); pg.evaluate(MODE('info')); pg.wait_for_timeout(700)
    assert pg.evaluate(STEPS) == ['info', 'days', 'ins', 'acq'] and '취득신고' in pg.evaluate("lastInfo.cols") and pg.evaluate("statSteps().map(s => s[0])") == ['days', 'ins', 'acq', 'pay', 'app', 'reg']
    assert pg.evaluate("['allIns','allAcq'].map(id => $(id).closest('label').hidden)") == [False, False]
    pg.evaluate(MODE('days')); pg.wait_for_timeout(700); assert '초등학생의 수업은' in pg.input_value('#note') and pg.evaluate("lastDays.cols.slice(0, 4)") == ['연번', '주강사', '학교명', '프로그램']
    pg.evaluate(MODE('acq')); pg.wait_for_timeout(700); assert pg.evaluate("mode") == 'acq'
    pg.evaluate(f"()=>setBiz('{k}')"); pg.wait_for_timeout(900)
    print('취득신고 화면에서 연수 사업으로:', pg.evaluate("mode"), pg.evaluate(STEPS)); assert pg.evaluate("mode") == 'info' and pg.evaluate(STEPS) == ['info', 'days']

    # 12) 다시 열어도 남음. 담당자 칸에 예전 보험 공제 값이 남아 있어도 연수 · 강의는 공제하지 않음
    pg.evaluate(f"async()=>{{ await bizSetOv('{k}', {{ ins: true, unit: '20000', by: '시험', at: Date.now() }}); }}"); pg.wait_for_timeout(300)
    assert pg.evaluate(f"[bizCfg('{k}').ins, trainUnit('{k}')]") == [False, 20000]
    pg.reload(); pg.wait_for_timeout(1800)
    s = pg.evaluate(f"[biz === '{k}', bizCfg('{k}').kind, bizCfg('{k}').ins, trainUnit('{k}'), $('allIns').checked, $('allAcq').checked]"); print('다시 열기:', s); assert s == [True, 'train', False, 20000, False, False], s
    # 개인별 신청서 내용 문구(사업 설정 hwpLine): 연수 · 강의 사업에서만 칸이 보이고, 적어 두면 한글 신청서 「내용」 = 문구 + 「- 프로그램명」 줄
    LINE = '{학년도}년도 가상 {학기} 강사연수'
    pg.evaluate(f"()=>{{ bmOpen(); bmPick('{k}'); }}"); assert not pg.evaluate("$('bmLineRow').hidden")
    # 비워 두면 기본 문구, 학년도 · 학기는 귀속 연월로(3~7월 1학기 · 8월 여름방학 · 9~12월 2학기 · 1~2월 겨울방학 = 앞 학년도), 넷째 값으로 바꿀 수 있음
    Lf = lambda y, t: f'{y}년도 앵커늘봄학교 {t} 프로그램 강사연수'
    assert pg.evaluate("[trainLine(), trainLine(biz, 2026, 12), trainLine(biz, '2027', '2'), trainLine(biz, 2027, 3), trainLine(biz, 2026, 7), trainLine(biz, 2026, 8), trainLine(biz, 2026, 9), trainLine(biz, 2026, 12, '겨울방학'), trainLine(biz, 2026, 7, '없는말')]") == [Lf('{학년도}', '{학기}'), Lf(2026, '2학기'), Lf(2026, '겨울방학'), Lf(2027, '1학기'), Lf(2026, '1학기'), Lf(2026, '여름방학'), Lf(2026, '2학기'), Lf(2026, '겨울방학'), Lf(2026, '1학기')]
    assert pg.evaluate("$('bm_hwpLine').placeholder") == '{학년도}년도 앵커늘봄학교 {학기} 프로그램 강사연수'
    pg.fill('#bm_hwpLine', '  ' + LINE + ' '); pg.evaluate("()=>$('bmSave').click()"); pg.wait_for_timeout(700)
    pg.evaluate("()=>{ bmPick('nb'); }"); assert pg.evaluate("$('bmLineRow').hidden"); pg.evaluate("()=>$('bmDlg').close()")
    assert pg.evaluate(f"[trainLine(), trainLine('nb'), bizCfg('{k}').hwpLine]") == [LINE, '', LINE]
    pg.evaluate(MODE('edit')); pg.wait_for_timeout(500); pg.evaluate("()=>{ work.ym = '2026-12'; saveWork(); render(); }"); pg.wait_for_timeout(400)
    pg.evaluate("()=>applyInternal()"); pg.wait_for_timeout(300); pg.evaluate(MODE('app')); pg.wait_for_timeout(900); assert pg.evaluate("[$('appYear').value, $('appMonth').value]") == ['2026', '12']
    v = pg.evaluate("(()=>{ const R = hwOutRows(); return R ? R.rows.map(p => { const v = hwOutValues(p); return [v.contentLine, v.programList.length > 0, v.programList.join('|') === p.programList.join('|')]; }) : null; })()"); print('신청서 값:', str(v)[:200])
    assert v and all(x == ['2026년도 가상 2학기 강사연수', True, True] for x in v), v
    # 학기 칸(18f): 12월은 겹치는 달 → 자동 2학기 + 알림, 「겨울방학」으로 바꾸면 그 기안 · 달에 기억되고 신청서 문구가 바뀜
    T = "[!$('hwTermBox').hidden, $('hwTerm').value, $('hwTerm').options[0].text, $('hwTermPrev').textContent, !$('hwTermNote').hidden, termLine()]"
    pg.evaluate("render()"); pg.wait_for_timeout(300)      # hwOutRows가 잠깐 인적사항 화면을 그려 보므로 다시 그림(실제 저장 흐름 hwOutPlan도 다시 그림)
    t = pg.evaluate(T); print('학기 칸:', t); assert t == [True, '', '자동: 2학기', '내용: 2026년도 가상 2학기 강사연수', True, '2026년도 가상 2학기 강사연수'], t
    n0 = len(dlg); assert pg.evaluate("termConfirm()") and len(dlg) == n0 + 1 and '겹치는 달' in dlg[-1] and '겨울방학' in dlg[-1]
    pg.select_option('#hwTerm', '겨울방학'); pg.wait_for_timeout(700)
    t = pg.evaluate(T); assert t == [True, '겨울방학', '자동: 2학기', '내용: 2026년도 가상 겨울방학 강사연수', False, '2026년도 가상 겨울방학 강사연수'], t
    n0 = len(dlg); assert pg.evaluate("termConfirm()") and len(dlg) == n0      # 직접 고른 뒤에는 묻지 않음
    assert pg.evaluate("(()=>{ const R = hwOutRows(); return hwOutValues(R.rows[0]).contentLine; })()") == '2026년도 가상 겨울방학 강사연수'; pg.evaluate("render()")
    assert pg.evaluate("(async()=>{ const H = await histLoad(); return Object.values(H.groups).map(g => g.term).filter(Boolean).map(t => Object.values(t)).flat(); })()") == ['겨울방학']
    assert any(k.startswith('hs|') and v and v.get('term') == '겨울방학' for k, v in pg.evaluate("(async()=>[...(await dbsLocal()).entries()])()"))      # 다른 PC로 가는 단위에 들어감
    pg.evaluate(MODE('pay')); pg.wait_for_timeout(600); assert pg.evaluate("$('hwTermBox').hidden || $('hwOutRow').offsetParent === null")
    pg.reload(); pg.wait_for_timeout(1800); assert pg.evaluate("trainLine()") == LINE
    print('확인 창:', len(dlg), '개'); print('errors', errs); assert not errs
    b.close()
finally: srv.kill()
