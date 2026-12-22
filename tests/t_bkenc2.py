"""예전 「수기 입력 › 백업」 파일 불러오기(백업 · 복원 단추는 2026-12-22에 없앰):
엑셀(.xlsx) · 암호화 묶음(_암호화.zip)을 「데이터 백업·복원」 창의 [백업 파일 선택]으로 넣으면 지금 수기 입력 기안에 불러옴.
키 없는 PC는 키 입력 칸 → 틀린 키 안내 → 맞는 키로 복원. 수기 입력 화면에 끌어다 놓아도 됨. 수기 입력 화면에 백업 · 복원 단추가 없어야 함"""
import sys, os, base64; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT
from playwright.sync_api import sync_playwright
MARK = '9001011000009'  # 가짜 개인식별번호
# 예전 백업 엑셀과 같은 모양(시트 「백업정보」 · 「강사 명부」 · 「수업 2026-06」)을 화면의 XLSX로 만듦
MAKE = """(m) => { const w = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([['항목','값'],['프로그램','호서대학교 강사료·자문료 통합 처리 시스템 백업'],['작업 월','2026-06'],['강사 열 이름','주강사'],['사업명','시험 사업']]), '백업정보');
  XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([['이름','주민번호','소속','연락처','은행명','계좌번호','주소'],['시험강사',m,'프리랜서','010-0000-0000','가상은행','111-222','충남 가상시']]), '강사 명부');
  XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([['강사','학교명','프로그램','일자','시간','금액','일일차수','보조강사','보조 일자','보조 시간','보조 금액','일자확인'],['시험강사','가짜초','시험 수업','3, 10','13:00~15:00','40000','','','','','','']]), '수업 2026-06');
  return XLSX.write(w, { type: 'base64', bookType: 'xlsx' }); }"""
ENC = """async (b64) => { const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); const z = await bkEncWrap(new Blob([u]), { app: 'hoseo-pay', kind: 'manual', format: 1, version: APP_VERSION, created: new Date().toISOString(), roster: 1, months: 1 });
  const a = new Uint8Array(await z.arrayBuffer()); let s = ''; a.forEach(c => (s += String.fromCharCode(c))); return btoa(s); }"""
CLEAR = "work={ym:'2026-06',mainLabel:'주강사',proj:'',roster:[],lessons:{}}; saveWork(); render();"
ok = lambda c, t: (print(('통과 ' if c else '실패 ') + t), None if c else sys.exit('실패: ' + t))
srv = start(target(), 8780)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(accept_downloads=True); route(ctx); pg = ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8780/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("localStorage.removeItem('bkKey'); setMode('edit'); " + CLEAR)
    ok(pg.evaluate("!document.getElementById('eBackup') && !document.getElementById('eRestore') && !document.getElementById('eFile')"), '수기 입력 화면에 백업 · 복원 단추 없음')
    fx = os.path.join(OUT, '강사료자료_백업_20260601.xlsx'); open(fx, 'wb').write(base64.b64decode(pg.evaluate(MAKE, MARK)))
    # 1) 예전 수기 백업 엑셀 → 「데이터 백업·복원」 창
    pg.evaluate("$('bkBtn').click()"); pg.wait_for_timeout(500); pg.evaluate("$('bkFile').value = ''"); pg.set_input_files('#bkFile', fx); pg.wait_for_timeout(900)
    ok(pg.evaluate("(work.roster[0]||{}).jumin") == MARK and pg.evaluate("(work.lessons['2026-06']||[]).length") == 1 and not pg.evaluate("$('bkDlg').open"), '엑셀 백업을 [백업 파일 선택]으로 불러옴 · 창 닫힘')
    # 2) 암호화 묶음: 이 PC에 키가 있으면 바로
    key = pg.evaluate("(()=>{const k=bkKeyNewText(); localStorage.setItem('bkKey',k); return k})()")
    fz = os.path.join(OUT, '강사료자료_백업_20260601_암호화.zip'); raw = base64.b64decode(pg.evaluate(ENC, base64.b64encode(open(fx, 'rb').read()).decode())); open(fz, 'wb').write(raw)
    ok(b'xl/worksheets' not in raw and MARK.encode() not in raw, '암호화 묶음 안에 평문 없음')
    pg.evaluate(CLEAR); pg.evaluate("$('bkBtn').click()"); pg.wait_for_timeout(500); pg.evaluate("$('bkFile').value = ''"); pg.set_input_files('#bkFile', fz); pg.wait_for_timeout(1200)
    ok(pg.evaluate("(work.roster[0]||{}).jumin") == MARK, '암호화 수기 백업(키 있음) 불러옴')
    # 3) 키 없는 PC: 키 입력 칸 → 틀린 키 → 맞는 키
    pg.evaluate("localStorage.removeItem('bkKey'); " + CLEAR); pg.evaluate("if (!$('bkDlg').open) $('bkBtn').click()"); pg.wait_for_timeout(500); pg.evaluate("$('bkFile').value = ''"); pg.set_input_files('#bkFile', fz); pg.wait_for_timeout(900)
    ok(pg.evaluate("$('bkDlg').open") and pg.is_visible('#bkAsk'), '키 없는 PC: 키 입력 칸')
    pg.fill('#bkAskIn', pg.evaluate("bkKeyNewText()")); pg.click('#bkAskOk'); pg.wait_for_timeout(600)
    ok('맞지 않습니다' in pg.inner_text('#bkMsg'), '틀린 키 안내: ' + pg.inner_text('#bkMsg')[:24])
    pg.fill('#bkAskIn', key); pg.click('#bkAskOk'); pg.wait_for_timeout(1200)
    ok(pg.evaluate("(work.roster[0]||{}).jumin") == MARK and not pg.evaluate("$('bkDlg').open") and pg.evaluate("localStorage.getItem('bkKey')") == key, '맞는 키로 복원 · 창 닫힘 · 키 저장')
    # 4) 수기 입력 화면에 끌어다 놓기(엑셀 백업 → 불러오기, 암호화 묶음 → 복원 창을 거쳐 불러오기)
    DROP = "async ([b64, name]) => { const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); loadFiles([new File([u], name)]); }"
    pg.evaluate(CLEAR); pg.evaluate(DROP, [base64.b64encode(open(fx, 'rb').read()).decode(), os.path.basename(fx)]); pg.wait_for_timeout(900)
    ok(pg.evaluate("(work.roster[0]||{}).jumin") == MARK, '끌어다 놓기: 엑셀 백업')
    pg.evaluate(CLEAR); pg.evaluate(DROP, [base64.b64encode(raw).decode(), os.path.basename(fz)]); pg.wait_for_timeout(1500)
    ok(pg.evaluate("(work.roster[0]||{}).jumin") == MARK, '끌어다 놓기: 암호화 묶음')
    # 5) 데이터 백업 파일(암호화)은 예전처럼 같은 창에서 복원(확인 창 → 화면 다시 엶)
    with pg.expect_download() as d2: pg.evaluate("$('bkBtn').click(); setTimeout(() => $('bkNow').click(), 400)")
    f2 = os.path.join(OUT, 'data_enc.zip'); d2.value.save_as(f2); pg.wait_for_timeout(300)
    pg.evaluate("$('bkFile').value = ''"); pg.set_input_files('#bkFile', f2); pg.wait_for_timeout(2500)
    print('데이터 백업 복원 뒤 화면:', pg.evaluate("typeof APP_VERSION"))
    print('errors', errs); b.close()
finally: srv.kill()
