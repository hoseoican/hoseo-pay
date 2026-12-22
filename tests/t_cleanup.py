"""화면 정리(2026.12.22-2): 없앤 기능이 화면에 없고, 남긴 것(날인란 · 자문료 직접 입력 · 가리기 기억 · 엑셀 가져오기 한 길)이 그대로 동작하는지. 가짜 자료만 씀"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT
from playwright.sync_api import sync_playwright
import openpyxl
srv = start(target(), 8820)
MODE = lambda v: "(()=>{ const r=document.querySelector('#modes input[value=\"%s\"]'); r.checked=true; r.dispatchEvent(new Event('change')); })()" % v
SEED = """async()=>{ localStorage.setItem('biz','nb'); setMode('edit'); await new Promise(r=>setTimeout(r,300));
  work.ym='2026-11'; work.roster=[{name:'홍길동',jumin:'9001011234567',bank:'국민',acct:'123-45-678901'},{name:'김철수',jumin:'9505052345678',bank:'농협',acct:'987-65-432109'}];
  work.lessons['2026-11']=[{name:'홍길동',school:'가상초등학교',program:'가나다 과학 교실',dates:'6, 7',time:'13:00~15:00',amt:'40,000',per:'',sName:'김철수',sDates:'6, 7',sTime:'13:00~15:00',sAmt:'20,000'}];
  saveWork(); render(); }"""
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1366, 'height': 768}, accept_downloads=True); route(ctx); pg = ctx.new_page(); errs = []; dlg = []; ans = [True]
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dlg.append(d.message), d.accept() if ans[0] else d.dismiss()))
    pg.goto('http://localhost:8820/index.html'); pg.wait_for_timeout(1500); pg.evaluate(SEED); pg.wait_for_timeout(500)
    # 1) 없앤 것: 파일명 줄 · 인쇄 · 통합 PDF · 인쇄 설정 · 수기 백업/복원 단추 · 인력 등록 강사료 직접 입력 표 · 서식 [기본값] 단추
    gone = pg.evaluate("['saveRow','btnPrint','optBox','widths','eBackup','eRestore','eFile','regLecBox','payFmtReset','payFeeFmtReset'].filter(id => document.getElementById(id))")
    txt = pg.evaluate("document.getElementById('app').textContent")
    print('없앤 요소:', gone or '없음', '| 통합 PDF 글자:', '통합 PDF' in txt, '| 인쇄 단추:', pg.locator('button:has-text("인쇄")').count())
    assert gone == [] and '통합 PDF' not in txt and pg.locator('#app button:has-text("인쇄")').count() == 0
    pg.evaluate(MODE('stat')); pg.wait_for_timeout(700)
    st = pg.inner_text('#paper'); print('처리 현황 사용 현황표 메뉴:', '사용 현황표 불러오기' in st or '사용 현황표 내보내기' in st, '| 기안을 수기 입력에 추가:', '기안을 수기 입력에 추가' in st)
    assert '사용 현황표 불러오기' not in st and '사용 현황표 내보내기' not in st and '기안을 수기 입력에 추가' in st
    # 2) 가리기: 처음에는 모두 꺼져 있고, 켠 것은 이 PC에서 기억
    ids = pg.evaluate("MASK_IDS"); on0 = pg.evaluate("MASK_IDS.filter(id => $(id).checked)"); print('가리기 칸:', ids, '| 처음 켜진 것:', on0)
    assert on0 == [] and set(ids) == {'mask', 'maskAcc', 'maskTel', 'eSec', 'hwMask', 'acqMask', 'payMask', 'appMask', 'regMask'}
    pg.click('#navReview'); pg.wait_for_timeout(600); pg.evaluate(MODE('info')); pg.wait_for_timeout(500)
    j0 = pg.evaluate("[...document.querySelectorAll('#paper table.data tbody td')].map(t=>t.textContent).find(t=>/^\\d{6}-\\d/.test(t))")
    pg.check('#mask'); pg.wait_for_timeout(400)
    j1 = pg.evaluate("[...document.querySelectorAll('#paper table.data tbody td')].map(t=>t.textContent).find(t=>/^\\d{6}-\\d/.test(t))")
    print('개인식별번호:', j0, '→', j1, '| 기억:', pg.evaluate("localStorage.getItem('hp_mask')")); assert '*' not in j0 and '*' in j1
    # 3) 날인란: 켜면 표에 칸이 생기고, 켠 상태 · 칸 이름을 기억
    pg.click('#tblOpt > summary'); pg.check('#stampOn'); pg.fill('#stamps', '결재(도장)'); pg.dispatch_event('#stamps', 'change'); pg.wait_for_timeout(400)
    heads = pg.evaluate("[...document.querySelectorAll('#paper table.data thead th')].map(t=>t.textContent.trim())"); print('날인란 켠 뒤 머리글 끝:', heads[-3:])
    assert heads[-1] == '결재(도장)'
    pg.reload(); pg.wait_for_timeout(1600); pg.click('#navReview'); pg.wait_for_timeout(700); pg.evaluate(MODE('info')); pg.wait_for_timeout(500)
    s = pg.evaluate("[$('stampOn').checked, $('stamps').value, $('mask').checked, $('maskAcc').checked]"); print('다시 열어도 기억:', s); assert s == [True, '결재(도장)', True, False]
    # 4) 날인란은 [통합 엑셀 저장] 엑셀에도 들어감
    with pg.expect_download(timeout=60000) as d: pg.click('#allBtn')
    fp = os.path.join(OUT, 'cleanup_all.xlsx'); d.value.save_as(fp); ws = openpyxl.load_workbook(fp)['강사정보']
    cells = [str(c) for r in ws.iter_rows(values_only=True) for c in r if c not in (None, '')]
    print('엑셀 강사정보 날인란:', [c for c in cells if '결재' in c]); assert '결재(도장)' in cells
    pg.uncheck('#mask'); pg.click('#tblOpt > summary'); pg.uncheck('#stampOn'); pg.wait_for_timeout(300)
    # 5) 엑셀 가져오기 한 길: 수기 입력 화면에 엑셀을 놓으면 [엑셀에서 수업 가져오기] 창
    pg.click('#navReg'); pg.wait_for_timeout(500); pg.evaluate("editView='les'; modeChrome('edit'); render()"); pg.wait_for_timeout(300)
    pg.set_input_files('#file', fp); pg.wait_for_timeout(1500)
    s = pg.evaluate("[$('tmDlg') && $('tmDlg').open, ($('tmDlg').querySelector('h3')||{}).textContent]"); print('놓았을 때:', s); assert s[0] and '수업 가져오기' in s[1]
    pg.evaluate("$('tmDlg').close()")
    # 6) 인력 등록의 직접 입력: 강사료 표는 없고, 자문료 표는 PC 자료(IndexedDB) 안에 저장
    pg.evaluate("localStorage.setItem('regFee', JSON.stringify([{n:'옛가상',j:'8001011234567',a:'100000'}]))"); pg.reload(); pg.wait_for_timeout(1600)
    s = pg.evaluate("(async()=>[localStorage.getItem('regFee'), (await idb.get('regFee')||[]).map(r=>r.n)])()"); print('예전 자리 → 옮김:', s); assert s == [None, ['옛가상']]
    pg.click('#appPartSel label:has(input[value="fee"])'); pg.wait_for_timeout(600); pg.evaluate(MODE('reg')); pg.wait_for_timeout(700)
    s = pg.evaluate("[!$('regFeeBox').hidden, !!document.getElementById('regLecBox'), [...document.querySelectorAll('#regFeeTbl input[data-k=n]')].map(i=>i.value)]"); print('자문료 직접 입력 표:', s); assert s[0] and not s[1] and '옛가상' in s[2]
    pg.click('#regFeeBox [data-reg="add"]'); pg.wait_for_timeout(200)
    last = pg.locator('#regFeeTbl input[data-k="n"]').last; last.fill('새가상'); last.dispatch_event('input'); last.dispatch_event('change'); pg.wait_for_timeout(500)
    s = pg.evaluate("(async()=>(await idb.get('regFee')).map(r=>r.n))()"); print('저장:', s); assert '새가상' in s
    ans[0] = False; n0 = len(dlg); pg.click('#regFeeBox [data-reg="wipe"]'); pg.wait_for_timeout(300)
    assert len(dlg) == n0 + 1 and pg.evaluate("regFee.length") == len(s), '삭제는 한 번 더 묻고, 취소하면 그대로'
    ans[0] = True
    # 7) 보험료 집계: 취합 목록에서 빼기 · 전체 비우기는 한 번 더 물음
    pg.click('#appPartSel label:has(input[value="lec"])'); pg.wait_for_timeout(500); pg.evaluate(MODE('ins')); pg.wait_for_timeout(600)
    pg.evaluate("insFiles = [{fname:'가.xlsx',group:'가',order:0,seq:0,people:[]},{fname:'나.xlsx',group:'나',order:1,seq:1,people:[]}]; renderFileList(); render()"); pg.wait_for_timeout(400)
    ans[0] = False; n0 = len(dlg); pg.click('#flist [data-del="0"]'); pg.wait_for_timeout(200); print('빼기 취소:', dlg[-1][:30], pg.evaluate("insFiles.length")); assert len(dlg) == n0 + 1 and pg.evaluate("insFiles.length") == 2
    pg.click('#insClear'); pg.wait_for_timeout(200); assert len(dlg) == n0 + 2 and pg.evaluate("insFiles.length") == 2
    ans[0] = True; pg.click('#insClear'); pg.wait_for_timeout(300); assert pg.evaluate("insFiles.length") == 0
    print('errors', errs); b.close()
finally: srv.kill()
