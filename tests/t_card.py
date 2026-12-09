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
    # 5) 서명 창: 서명 칸을 누르면 열림 → 마우스로 그리기·되돌리기·바꾸기 확인·그림 파일·지우기·저장 안 하고 닫기 확인
    pg.evaluate("setMode('edit'); editView='ros'; render()"); pg.wait_for_timeout(300)
    assert not pg.query_selector('#rosCur [data-act="delSig"]'), '× 버튼은 없어짐'
    print('서명 칸:', pg.eval_on_selector_all('#rosCur button[data-act="sigEdit"]', 'a=>a.map(b=>b.querySelector("img")?"그림":b.innerText)'))
    old = pg.evaluate("work.roster.find(x=>x.name==='홍길동').sig")
    pg.click('#rosCur button[data-act="sigEdit"][data-i="0"]'); pg.wait_for_selector('#tmDlg.sigd[open]')
    bb = pg.query_selector('#sgCv').bounding_box()
    def stroke(pts):
      pg.mouse.move(bb['x'] + pts[0][0] * bb['width'], bb['y'] + pts[0][1] * bb['height']); pg.mouse.down()
      for x, y in pts[1:]: pg.mouse.move(bb['x'] + x * bb['width'], bb['y'] + y * bb['height'], steps=6)
      pg.mouse.up()
    stroke([(0.2, 0.6), (0.3, 0.3), (0.4, 0.65), (0.5, 0.35), (0.6, 0.6)]); stroke([(0.65, 0.5), (0.8, 0.45)]); stroke([(0.1, 0.1), (0.15, 0.12)])
    n = pg.evaluate("sigSt.strokes.length"); pg.click('#sgUndo'); print('획:', n, '→ 되돌린 뒤', pg.evaluate("sigSt.strokes.length"))
    pg.screenshot(path=os.path.join(OUT, 'sig_draw.png'))
    n0 = len(pg.evaluate("window._cf||[]")); pg.click('#sgOk'); pg.wait_for_timeout(500)
    r = pg.evaluate("(()=>{const r=work.roster.find(x=>x.name==='홍길동'); return [r.sigSrc, r.sig!==%s, r.sigW, r.sigH, !!document.querySelector('#tmDlg[open]')]})()" % repr(old))
    print('그려서 저장:', r, '| 확인:', [m[:30] for m in pg.evaluate("window._cf||[]")[n0:]])
    assert r[0] == 'draw' and r[1] and r[2] > 50 and not r[4] and any('바꿀까요' in m for m in pg.evaluate("window._cf||[]")[n0:]), r
    # 그림 파일로(서명 없는 김철수)
    pg.click('#rosCur button[data-act="sigEdit"][data-i="1"]'); pg.wait_for_selector('#tmDlg.sigd[open]')
    assert not pg.query_selector('#sgDel')   # 서명이 없으면 지우기 버튼 없음
    pg.click('#tmDlg [data-sgm="file"]'); pg.set_input_files('#sgFile', F('sig_fake.png')); pg.wait_for_timeout(500)
    pg.click('#sgOk'); pg.wait_for_timeout(500)
    print('파일로 저장:', pg.evaluate("(()=>{const r=work.roster.find(x=>x.name==='김철수'); return [r.sigSrc, !!r.sig]})()"))
    # 그린 뒤 저장 안 하고 닫기 → 확인, 서명은 그대로
    pg.click('#rosCur button[data-act="sigEdit"][data-i="1"]'); pg.wait_for_selector('#tmDlg.sigd[open]'); bb = pg.query_selector('#sgCv').bounding_box()
    stroke([(0.3, 0.5), (0.6, 0.5)]); n0 = len(pg.evaluate("window._cf||[]")); pg.click('#sgNo'); pg.wait_for_timeout(200)
    print('저장 안 하고 닫기 확인:', [m[:25] for m in pg.evaluate("window._cf||[]")[n0:]], '| 서명 그대로:', pg.evaluate("work.roster.find(x=>x.name==='김철수').sigSrc"))
    # 지우기(한 번 더 확인)
    pg.click('#rosCur button[data-act="sigEdit"][data-i="1"]'); pg.wait_for_selector('#tmDlg.sigd[open]'); pg.click('#sgDel'); pg.wait_for_timeout(300)
    print('서명 지운 뒤:', pg.evaluate("work.roster.map(r=>[r.name,!!r.sig])"), '| 확인:', (pg.evaluate("(window._cf||[]).slice(-1)[0]") or '')[:30])
    assert pg.evaluate("!work.roster.find(x=>x.name==='김철수').sig")
    # 홍길동은 다시 카드 서명으로(뒤 시험이 카드 서명을 씀)
    pg.evaluate("(()=>{const r=work.roster.find(x=>x.name==='홍길동'); r.sig=%s; saveWork(); render();})()" % repr(old))
    # 6) 「(인 서명)」 줄 카드 + 사진·손글씨 카드(글자 없음): 파일 이름에서 이름·구분·강좌, 서명은 펜 선에서, 값은 카드 그림 보며 직접 입력
    pg.set_input_files('#cardFile', [F('card_d.pdf'), F('박가상_가나다_과학_교실_보조강사_2일차.pdf')])
    pg.wait_for_selector('#tmDlg.cardd[open]', timeout=30000)
    st = pg.evaluate("cardState.P.map(p=>[p.name,p.role,p.courses.join('|'),!!p.sig,!!p.manual,!!p.edit,!!p.preview,p.jumin,p.date])")
    print('인 서명·사진 카드:', st)
    assert st[0][:4] == ['이영희', '주강사', '마바사 체육 교실', True] and not st[0][4], st[0]
    assert st[1][:7] == ['박가상', '보조강사', '가나다 과학 교실', True, True, True, True] and st[1][7] == '', st[1]
    print('직접 입력 칸:', pg.eval_on_selector_all('#tmDlg tr.cd-ed input[data-cdf]', 'a=>a.map(i=>i.dataset.cdf.split("|")[1])'))
    for f, v in [('jumin', '931212-1234567'), ('org', '가상초등학교'), ('tel', '01077778888'), ('bank', '농협'), ('acct', '301-0000-1111-21')]:
      sel = f'#tmDlg input[data-cdf="1|{f}"]'; pg.fill(sel, v); pg.press(sel, 'Tab'); pg.wait_for_timeout(150)
    pg.set_input_files('#tmDlg input[data-cds="1"]', F('sig_fake.png')); pg.wait_for_timeout(600)
    pg.click('#tmDlg img[data-cdz="1"]'); pg.wait_for_timeout(200)
    zoom = pg.evaluate("!document.getElementById('cdZoom').hidden"); pg.click('#cdZoom'); pg.wait_for_timeout(100)
    print('크게 보기:', zoom, '| 닫힘:', pg.evaluate("document.getElementById('cdZoom').hidden"))
    pg.screenshot(path=os.path.join(OUT, 'card_manual.png'))
    pg.click('#cdOk'); pg.wait_for_timeout(800)
    r = pg.evaluate("(()=>{ const r=work.roster.find(x=>x.name==='박가상'); return r&&[r.jumin,r.org,r.tel,r.bank,r.acct,!!r.sig]; })()")
    print('직접 입력 반영:', r)
    assert zoom and r == ['9312121234567', '가상초등학교', '010-7777-8888', '농협', '301-0000-1111-21', True], r
    # 7) 시간 두 구간 → 일일 차수 2
    print('일일 차수:', pg.evaluate("[derivePer('08:30~09:30, 16:30~17:30'), derivePer('13:50~15:30'), derivePer('09:00~09:40'), derivePer('')]"))
    assert pg.evaluate("derivePer('08:30~09:30, 16:30~17:30')") == 2
    # 8) 은행명 칸 이름 자리에 은행을 적은 카드 · 글자마다 띄어 쓴 이메일 (가짜 줄)
    r = pg.evaluate("""(()=>{ const mk=t=>({t, n:t.replace(/\\s+/g,'')});
      const L=['홍길동 보조강사( )','E-mail:','h o n g 1 2 3 @ e x a m p l e . c o m 휴대전화','010-0000-1234',
        '필수 * 국민은행( , 계좌번호: 123-45-678901 예금주 성명, : 홍길동 )','성 명: 홍길동 (인 서명)'].map(mk);
      const c=cardParse(L,'',''); return [c.email,c.bank,c.acct,c.holder]; })()""")
    print('은행 칸·띄어 쓴 이메일:', r)
    assert r == ['hong123@example.com', '국민은행', '123-45-678901', '홍길동'], r
    print('errors', errs); b.close()
finally: srv.kill()
