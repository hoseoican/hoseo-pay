"""강사 카드(PDF) → 강사 명부: 글자·서명 읽기, 같은 사람 카드 합치기, 새 기안(○월 집합교육) 자동 만들기, 한 장씩 넣기, 값 다름 고르기
fixtures/card_*.pdf 는 가짜 자료(실제 개인정보 없음)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv = start(target(), 8781)
F = lambda n: os.path.join(FIX, n)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(); route(ctx); pg = ctx.new_page(); errs = []; dlg = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: (dlg.append(d.message[:80]), d.accept()))
    pg.goto('http://localhost:8781/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ localStorage.setItem('biz','nb'); setMode('edit'); await new Promise(r=>setTimeout(r,300)); }""")
    n0 = pg.evaluate("wsBizList().length")
    # 1) 세 장 한꺼번에 (홍길동 1·2일차 → 한 사람, 김철수 서명 없음)
    pg.set_input_files('#cardFile', [F('card_a.pdf'), F('card_b.pdf'), F('card_c.pdf')])
    pg.wait_for_selector('#tmDlg.cardd[open]', timeout=30000)
    print('창 제목:', pg.inner_text('#tmDlg h3'))
    print('넣을 기안:', pg.eval_on_selector('#cdTgt', 'e=>e.value'), '| 새 이름:', pg.eval_on_selector('#cdNew', 'e=>e.value'))
    rows = pg.eval_on_selector_all('#tmDlg .cd-t tbody tr', 'rs=>rs.map(r=>r.innerText.replace(/\\s+/g," "))')
    for r in rows: print(' 줄:', r)
    print('서명 그림:', pg.eval_on_selector_all('#tmDlg .cd-sig img', 'a=>a.map(i=>i.naturalWidth+"x"+i.naturalHeight)'))
    st = pg.evaluate("cardState.P.map(p=>[p.name,p.role,p.jumin,p.org,p.addr,p.tel,p.bank,p.acct,p.date,p.courses.join('|'),p.files.length,!!p.sig,p.warn.join('|')])")
    for s in st: print(' 읽음:', s)
    assert st[0][:9] == ['홍길동','주강사','9001011234567','가나초등학교','충남 천안시 동남구 가상로 12','010-0000-1234','국민','123-45-678901','2026-11-21'], st[0]
    assert st[0][9] == '가나다 과학 교실' and st[0][10] == 2 and st[0][11], st[0]
    assert st[1][0] == '김철수' and st[1][1] == '보조강사' and st[1][9] == '다라마 미술 놀이' and not st[1][11] and '서명' in st[1][12], st[1]
    pg.click('#cdOk'); pg.wait_for_timeout(800)
    w = pg.evaluate("({name: wsetNow().name, n: wsBizList().length, ym: work.ym, ros: work.roster.map(r=>[r.name,r.jumin,r.bank,r.acct,!!r.sig,r.sigW>0]), les: Object.values(work.lessons).flat().length, view: editView})")
    print('반영 후:', w, '| 상태 줄:', pg.inner_text('#msg'))
    assert w['name'] == '11월 집합교육' and w['n'] == n0 + 1 and w['ym'] == '2026-11' and w['les'] == 0 and w['view'] == 'ros', w
    assert len(w['ros']) == 2 and w['ros'][0][4] and not w['ros'][1][4], w
    print('명부 서명 칸:', pg.eval_on_selector_all('#rosCur td.ros-sigc', 'a=>a.map(t=>t.querySelector("img")?"그림":t.innerText)'))
    pg.screenshot(path=os.path.join(OUT, 'card_roster.png'), full_page=True)
    # 2) 다른 기안으로 옮긴 뒤 한 장만 다시 넣기 → 같은 달 기안이 기본, 새 기안 안 생김. 값 다름(계좌) 고르기
    pg.evaluate("""()=>{ const r=work.roster.find(x=>x.name==='홍길동'); r.acct='999-99-999999'; saveWork(); }""")
    pg.evaluate("window.prompt=()=>'다른 기안'; window.confirm=()=>false; wsetAdd(); window.confirm=(m)=>{window._cf=(window._cf||[]).concat(m);return true}")
    pg.wait_for_timeout(300); print('지금 기안:', pg.evaluate("wsetNow().name"))
    pg.set_input_files('#cardFile', [F('card_a.pdf')])
    pg.wait_for_selector('#tmDlg.cardd[open]', timeout=30000)
    sel = pg.eval_on_selector('#cdTgt', 'e=>e.options[e.selectedIndex].text')
    print('한 장 넣기 기본 기안:', sel)
    assert sel.startswith('11월 집합교육'), sel
    print('다름 표시:', pg.eval_on_selector_all('#tmDlg .cd-df > div', 'a=>a.map(d=>d.innerText.replace(/\\s+/g," "))'))
    pg.select_option('#tmDlg select[data-cdk="0|acct"]', 'keep')
    print('버튼:', pg.inner_text('#cdOk'), '| 사용 가능:', pg.eval_on_selector('#cdOk', 'e=>!e.disabled'))
    assert pg.eval_on_selector('#cdOk', 'e=>e.disabled')   # 모두 유지 → 반영할 내용 없음
    pg.click('#cdNo'); pg.wait_for_timeout(300)
    r = pg.evaluate("({g: wsetNow().name, n: wsBizList().length})")
    print('취소 뒤:', r)
    assert r['g'] == '다른 기안' and r['n'] == n0 + 2, r   # 새 기안 안 생김
    # 3) 이번에는 카드 값으로 → 바꾸기 전에 한 번 더 확인
    pg.set_input_files('#cardFile', [F('card_a.pdf')])
    pg.wait_for_selector('#tmDlg.cardd[open]', timeout=30000)
    pg.click('#cdOk'); pg.wait_for_timeout(800)
    r = pg.evaluate("({g: wsetNow().name, acct: work.roster.find(x=>x.name==='홍길동').acct, cf: (window._cf||[]).slice(-1)[0]||''})")
    assert r['g'] == '11월 집합교육', r
    print('카드 값으로:', r['acct'], '| 확인 창:', r['cf'][:40].replace('\n', ' '))
    assert r['acct'] == '123-45-678901' and '카드 값으로 바꿉니다' in r['cf'], r
    # 4) 화면에 끌어다 놓기(loadFiles) — PDF는 강사 카드로
    pg.evaluate("setMode('days')"); pg.wait_for_timeout(200)
    pg.evaluate("""async()=>{ const b=await (await fetch('tests/fixtures/card_c.pdf')).arrayBuffer(); loadFiles([new File([b],'card_c.pdf',{type:'application/pdf'})]); }""")
    pg.wait_for_selector('#tmDlg.cardd[open]', timeout=30000)
    print('끌어다 놓기 창:', pg.inner_text('#tmDlg h3')); pg.click('#cdNo')
    # 5) 서명 지우기(한 번 더 확인)
    pg.evaluate("setMode('edit'); editView='ros'; render()"); pg.wait_for_timeout(300)
    pg.click('#rosCur button[data-act="delSig"]'); pg.wait_for_timeout(300)
    print('서명 지운 뒤:', pg.evaluate("work.roster.map(r=>[r.name,!!r.sig])"), '| 확인:', (pg.evaluate("(window._cf||[]).slice(-1)[0]") or '')[:30])
    # 6) 시간 두 구간 → 일일 차수 2
    print('일일 차수:', pg.evaluate("[derivePer('08:30~09:30, 16:30~17:30'), derivePer('13:50~15:30'), derivePer('09:00~09:40'), derivePer('')]"))
    assert pg.evaluate("derivePer('08:30~09:30, 16:30~17:30')") == 2
    print('errors', errs); b.close()
finally: srv.kill()
