"""화면 구성(2026.12.22-2): 표가 첫 화면에 보이는지, 화면마다 그 화면 줄만 보이는지, 달 띠 · 다른 기안 합산 접기 · 일괄 변경 줄 · 끌어다 놓기 안내 · 키보드 · 좁은 창. 가짜 자료만 씀"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT
from playwright.sync_api import sync_playwright
srv = start(target(), 8821)
MODE = lambda v: "(()=>{ const r=document.querySelector('#modes input[value=\"%s\"]'); r.checked=true; r.dispatchEvent(new Event('change')); })()" % v
SEED = """async()=>{ localStorage.setItem('biz','nb'); setMode('edit'); await new Promise(r=>setTimeout(r,300));
  work.ym='2026-11'; work.roster=[{name:'홍길동',jumin:'9001011234567',bank:'국민',acct:'123-45-678901'},{name:'김철수',jumin:'9505052345678',bank:'농협',acct:'987-65-432109'}];
  const L = m => [{name:'홍길동',school:'가상초등학교',program:'가나다 과학 교실',dates:'6, 7',time:'13:00~15:00',amt:'40,000',per:'',sName:'김철수',sDates:'6, 7',sTime:'13:00~15:00',sAmt:'20,000'},{name:'김철수',school:'가상초등학교',program:'라마바 미술',dates:'8',time:'13:00~15:00',amt:'40,000',per:''}];
  ['2026-03','2026-04','2026-05','2026-06','2026-07','2026-08','2026-09','2026-10','2026-11','2026-12','2027-01','2027-02'].forEach(k => work.lessons[k] = L());
  saveWork(); render(); }"""
TOP = "(()=>{ const t = [...document.querySelectorAll('#paper table')].find(x => x.getClientRects().length); return t ? Math.round(t.getBoundingClientRect().top + scrollY) : null })()"
ROWS = "[...document.querySelectorAll('#optCard > [id$=Row]')].filter(e => getComputedStyle(e).display !== 'none').map(e => e.id)"
# 화면 전체가 옆으로 밀리는지: 문서 너비와 #main 안쪽 너비 둘 다(#main 은 자기 안에서 밀리므로 문서만 보면 놓침)
OVER = "Math.max(document.documentElement.scrollWidth - innerWidth, $('main').scrollWidth - $('main').clientWidth)"
PRIM = "[...document.querySelectorAll('#main button')].filter(b => b.getClientRects().length && getComputedStyle(b).backgroundColor === 'rgb(137, 23, 26)' && getComputedStyle(b).backgroundImage === 'none').map(b => b.textContent.trim())"
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1366, 'height': 768}, accept_downloads=True); route(ctx); pg = ctx.new_page(); errs = []; dlg = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dlg.append(d.message), d.accept()))
    pg.goto('http://localhost:8821/index.html'); pg.wait_for_timeout(1500); pg.evaluate(SEED); pg.wait_for_timeout(600)
    pg.click('#navReview'); pg.wait_for_timeout(700)
    # 1) 화면마다: 표 시작 높이(1366×768 한 화면 = 768) · 보이는 줄 · 주 단추 수 · 가로 넘침
    want = {'edit': ['editRow'], 'hwp': ['hwpRow'], 'info': ['toolRow'], 'days': ['toolRow'], 'ins': ['insRow'], 'acq': ['acqRow'], 'pay': ['payRow'], 'app': ['appRow'], 'reg': ['regRow'], 'stat': []}
    limit = {'edit': 600, 'hwp': 440, 'info': 460, 'days': 460, 'acq': 460, 'pay': 460, 'app': 700, 'reg': 380}
    for m in ['edit', 'hwp', 'info', 'days', 'ins', 'acq', 'pay', 'app', 'reg', 'stat']:
        pg.evaluate(MODE(m)); pg.wait_for_timeout(700)
        top = pg.evaluate(TOP); rows = pg.evaluate(ROWS); prim = pg.evaluate(PRIM); over = pg.evaluate(OVER)
        d = pg.evaluate("[document.body.dataset.mode, document.body.dataset.src, document.body.dataset.part]")
        print(f'{m}: 표 시작 {top} · 줄 {rows} · 주 단추 {prim} · 넘침 {over} · {d}')
        assert rows == want[m], (m, rows)
        assert d[0] == m and d[2] == 'lec' and over <= 0
        assert len(prim) <= 1, (m, prim)
        if m in limit: assert top is not None and top <= limit[m], (m, top)
    assert pg.evaluate("getComputedStyle($('optCard')).display") == 'none'   # 처리 현황은 표 위 줄 없음
    # 2) 시트 고르기 · 연도/월 칸은 엑셀로 불러온 기안에서만(수기 자료는 고른 달을 따름)
    pg.evaluate(MODE('pay')); pg.wait_for_timeout(600)
    s = pg.evaluate("[document.body.dataset.src, $('payYear').getClientRects().length, $('payYear').value, $('payMonth').value, $('drop').getClientRects().length]"); print('수기 자료 · 지급 청구:', s)
    assert s == ['man', 0, '2026', '11', 0]
    # 3) 달 띠(내역 검토): 12달 모두 건수가 보이고(잘리지 않음), 다른 달을 누르면 연도/월도 따라감
    pg.evaluate(MODE('info')); pg.wait_for_timeout(600)
    chips = pg.evaluate("[...document.querySelectorAll('#rvMonths .tl-c')].map(c => [c.querySelector('.tl-l').textContent, (c.querySelector('.tl-b')||{}).textContent||'', c.scrollWidth <= c.clientWidth + 1, c.classList.contains('tl-cur')])")
    print('달 띠:', [(c[0], c[1]) for c in chips], '| 한 줄 높이:', pg.evaluate("Math.round($('rvMonths').getBoundingClientRect().height)"))
    assert len(chips) == 12 and all(c[2] for c in chips) and [c[0] for c in chips if c[3]] == ['11월'] and all(c[1] for c in chips)
    assert pg.evaluate("$('rvMonths').getBoundingClientRect().height") <= 60 and pg.evaluate("document.querySelector('#rvMonths .tl-cur').getAttribute('aria-current')") == 'true'
    pg.click('#rvMonths [data-rvm="2026-09"]'); pg.wait_for_timeout(800)
    pg.evaluate(MODE('pay')); pg.wait_for_timeout(600)
    s = pg.evaluate("[work.ym, $('payYear').value, $('payMonth').value]"); print('9월로:', s); assert s == ['2026-09', '2026', '9']
    pg.evaluate(MODE('app')); pg.wait_for_timeout(500); assert pg.evaluate("$('appMonth').value") == '9'
    pg.evaluate(MODE('reg')); pg.wait_for_timeout(500); assert pg.evaluate("$('regMonth').value") == '9'
    # 4) 수기 입력: 달 띠는 위 상자(#edMonths), 그 달 작업 상자는 표 위 · 일괄 변경 줄은 줄을 고른 때만(표가 밀리지 않음)
    pg.evaluate("editView='les'"); pg.evaluate(MODE('edit')); pg.wait_for_timeout(700)
    s = pg.evaluate("[!$('edMonths').hidden, document.querySelectorAll('#edMonths .tl-c').length, !!document.querySelector('#tlBox .ma'), !document.querySelector('#tlBox .tl-c')]"); print('수기 입력 달 띠:', s); assert s == [True, 12, True, True]
    pg.click('#edMonths [data-tl="2026-11"]'); pg.wait_for_timeout(500); assert pg.evaluate("work.ym") == '2026-11'
    t0 = pg.evaluate(TOP); hid0 = pg.evaluate("document.querySelector('.bulkbar[data-bulk=les]').hidden")
    pg.check('#paper input.bsel[data-bs="les"][data-i="0"]'); pg.wait_for_timeout(300)
    t1 = pg.evaluate(TOP); s = pg.evaluate("[document.querySelector('.bulkbar[data-bulk=les]').hidden, document.querySelector('.bulkbar[data-bulk=les] .bcnt').textContent, document.querySelector('#eLes .eh-drop').hidden]")
    print('일괄 변경 줄: 처음 숨김', hid0, '→ 고른 뒤', s, '| 표 시작', t0, '→', t1); assert hid0 and s == [False, '1', True] and t0 == t1
    pg.click('.bulkbar[data-bulk="les"] [data-bulk-act="none"]'); pg.wait_for_timeout(300); assert pg.evaluate("document.querySelector('.bulkbar[data-bulk=les]').hidden") and pg.evaluate(TOP) == t0
    pg.evaluate("editView='ros'; modeChrome('edit'); render()"); pg.wait_for_timeout(300); assert pg.evaluate("$('edMonths').hidden")   # 강사 명부에는 달 띠 없음
    # 5) 다른 기안 강사료 합산: 같은 달 다른 기안이 없으면 줄이 없고, 있으면 한 줄 요약 + [고르기]
    pg.click('#navReview'); pg.wait_for_timeout(600); pg.evaluate(MODE('info')); pg.wait_for_timeout(700)
    print('다른 기안 없음 → 합산 줄 숨김:', pg.evaluate("$('insX').hidden")); assert pg.evaluate("$('insX').hidden")
    pg.evaluate("""async()=>{ const w2 = JSON.parse(JSON.stringify(work)); w2.proj = '둘째 기안'; wsets.list.push({id:'wT2', biz, name:'둘째 기안', work:w2, state:null, at:'x'}); wsetsPersist(); INSX.cache = {}; render(); }"""); pg.wait_for_timeout(900)
    s = pg.evaluate("[$('insX').hidden, $('ixList').hidden, document.querySelector('#insX [data-ixopen]').textContent, document.querySelector('#insX [data-ixopen]').getAttribute('aria-expanded'), Math.round($('insX').getBoundingClientRect().height)]"); print('접힌 합산 줄:', s)
    assert s[:4] == [False, True, '고르기', 'false'] and s[4] <= 48
    pg.click('#insX [data-ixopen]'); pg.wait_for_timeout(300)
    s = pg.evaluate("[$('ixList').hidden, document.querySelector('#insX [data-ixopen]').textContent, document.activeElement.dataset.ixopen]"); print('펼침:', s); assert s == [False, '접기', '1']
    pg.check('#insX [data-ix="둘째 기안"]'); pg.wait_for_timeout(700); pg.click('#insX [data-ixopen]'); pg.wait_for_timeout(300)
    print('고른 뒤 요약:', pg.inner_text('#insX .ix-sum')); assert '둘째 기안' in pg.inner_text('#insX .ix-sum')
    # 6) 끌어다 놓기 안내: 화면마다 다른 글
    hints = {}
    for m in ['hwp', 'ins', 'info']:
        pg.evaluate(MODE(m)); pg.wait_for_timeout(400); hints[m] = pg.evaluate("dropHint()")
    pg.evaluate(MODE('edit')); pg.wait_for_timeout(400)
    hints['edit'] = pg.evaluate("(editView='les', dropHint())"); hints['ros'] = pg.evaluate("(editView='ros', ROS.view='cur', dropHint())"); hints['pool'] = pg.evaluate("(ROS.view='all', dropHint())"); pg.evaluate("ROS.view='cur'; editView='les'")
    for k, v in hints.items(): print('  놓기 안내', k, '→', v)
    assert '지급신청서' in hints['hwp'] and '취합' in hints['ins'] and '수업 가져오기' in hints['edit'] and '강사 카드' in hints['ros'] and '공용 강사 명단' in hints['pool'] and len(set(hints.values())) == 6
    pg.evaluate("document.dispatchEvent(new DragEvent('dragenter', {bubbles: true, dataTransfer: (()=>{ const d = new DataTransfer(); d.items.add(new File(['x'], 'a.xlsx')); return d })()}))"); pg.wait_for_timeout(200)
    s = pg.evaluate("[$('overlay').classList.contains('on'), $('overlayText').textContent]"); print('덮개:', s); assert s[0] and s[1] == hints['edit']
    pg.evaluate("dragDepth = 0; $('overlay').classList.remove('on')")
    # 7) 엑셀로 불러온 기안: 파일 이름 줄 · 시트 고르기 · 연도/월 칸이 보임
    pg.click('#navReview'); pg.wait_for_timeout(600); pg.evaluate(MODE('info')); pg.wait_for_timeout(600)
    with pg.expect_download(timeout=60000) as d: pg.click('#allBtn')
    fp = os.path.join(OUT, 'layout_all.xlsx'); d.value.save_as(fp); pg.set_input_files('#file', fp); pg.wait_for_timeout(1800)
    s = pg.evaluate("[document.body.dataset.src, $('drop').getClientRects().length > 0, $('drop').classList.contains('loaded'), $('sheet').getClientRects().length > 0, Math.round($('drop').getBoundingClientRect().height)]"); print('엑셀 기안 · 인적사항:', s)
    assert s[:4] == ['xls', True, True, True] and s[4] <= 48
    pg.evaluate(MODE('pay')); pg.wait_for_timeout(700); assert pg.evaluate("$('payYear').getClientRects().length > 0 && $('payMonth').getClientRects().length > 0")
    pg.evaluate(MODE('info')); pg.wait_for_timeout(400)
    # 8) 통합 엑셀 저장: 넣을 시트는 단추 옆 ▾에서 고름, 바깥을 누르거나 Esc로 닫힘
    pg.click('#allPop > summary'); pg.wait_for_timeout(200); s = pg.evaluate("[$('allPop').open, ['allInfo','allDays','allIns','allAcq'].map(id => $(id).getClientRects().length > 0)]"); print('시트 고르기:', s); assert s == [True, [True] * 4]
    pg.keyboard.press('Escape'); pg.wait_for_timeout(150); assert not pg.evaluate("$('allPop').open")
    pg.click('#allPop > summary'); pg.click('#phName'); pg.wait_for_timeout(150); assert not pg.evaluate("$('allPop').open")
    # 9) 키보드: 건너뛰기 링크 · 왼쪽 메뉴(Enter) · 강사료/자문료(화살표)
    hid = pg.evaluate("document.querySelector('a.skip').getBoundingClientRect().bottom <= 0"); pg.focus('a.skip')
    s = pg.evaluate("[document.body.firstElementChild.className, document.querySelector('a.skip').getBoundingClientRect().top >= 0]"); print('건너뛰기 링크: 평소 숨김', hid, '· 맨 앞 · 포커스하면 보임', s); assert hid and s == ['skip', True]
    pg.keyboard.press('Enter'); pg.wait_for_timeout(150); assert pg.evaluate("location.hash") == '#main'
    pg.focus('#navPay'); pg.keyboard.press('Enter'); pg.wait_for_timeout(600); s = pg.evaluate("[mode, $('navPay').getAttribute('aria-current'), $('navReview').getAttribute('aria-current')]"); print('Enter 지급 청구:', s); assert s == ['pay', 'page', None]
    pg.focus('#appPartSel input:checked'); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(500); assert pg.evaluate("appPart") == 'fee' and pg.evaluate("document.body.dataset.part") == 'fee'
    pg.keyboard.press('ArrowLeft'); pg.wait_for_timeout(500); assert pg.evaluate("appPart") == 'lec'
    # 10) 좁은 창(노트북 화면 배율 125% ≈ 1093px): 위로 올라간 메뉴가 낮고, 가로로 넘치지 않음. 전화기 너비도 넘치지 않음
    for w, h in [(1093, 614), (390, 844)]:
        pg.set_viewport_size({'width': w, 'height': h}); pg.wait_for_timeout(400)
        for m in ['info', 'edit', 'pay', 'stat']:
            pg.evaluate(MODE(m)); pg.wait_for_timeout(500)
            over = pg.evaluate(OVER); side = pg.evaluate("Math.round($('side').getBoundingClientRect().height)")
            print(f'  너비 {w} · {m}: 넘침 {over} · 위 메뉴 높이 {side}'); assert over <= 0
            if w == 1093: assert side <= 180, side
    pg.screenshot(path=os.path.join(OUT, 'layout_narrow.png'))
    # 11) 조금 좁은 창(1280 · 1200): 제목 줄이 두 줄로 넘어가지 않고(단계 → 사업 로고 순으로 숨김), 넓은 서식은 서식 상자 안에서만 가로로 밀림
    HEAD = "(()=>{ const h = $('pageHead'), l = h.querySelector('.ph-l'), a = $('actBar'); const vis = [...a.children].some(e => e.getClientRects().length); return [Math.round(h.getBoundingClientRect().height), vis && a.getBoundingClientRect().top > l.getBoundingClientRect().bottom - 6, getComputedStyle($('phStep')).display, getComputedStyle($('bizLogo')).display] })()"
    for w, logo in [(1366, True), (1280, True), (1200, False)]:
        pg.set_viewport_size({'width': w, 'height': 768}); pg.wait_for_timeout(400)
        for m in ['edit', 'info', 'days', 'ins', 'acq', 'pay', 'app', 'reg', 'stat']:
            pg.evaluate(MODE(m)); pg.wait_for_timeout(450)
            hd = pg.evaluate(HEAD); over = pg.evaluate(OVER); box = pg.evaluate("[$('paper').parentElement.id, $('paperBox').scrollWidth - $('paperBox').clientWidth]")
            if m in ('ins', 'stat'): print(f'  너비 {w} · {m}: 제목 줄 {hd} · 넘침 {over} · 서식 상자 {box}')
            assert hd[0] <= 64 and not hd[1], (w, m, hd)
            assert over <= 0 and box[0] == 'paperBox', (w, m, over, box)
            assert (hd[2] != 'none') == (w > 1340) and (hd[3] != 'none') == logo, (w, hd)
            if m == 'info' and w == 1280: assert box[1] > 0, '서식(A4 가로)이 창보다 넓으면 서식 상자 안에서 밀림'
    # 12) 표 위 줄: 설명(ⓘ)이 혼자 다음 줄에 남지 않음(칸과 한 묶음), 자문료에는 「기본 학급」과 그 설명이 함께 숨음
    pg.set_viewport_size({'width': 1280, 'height': 768}); pg.evaluate(MODE('pay')); pg.wait_for_timeout(600)
    TG = "[...document.querySelectorAll('#payRow .tool .tg')].map(g => { const k = [...g.children].filter(e => e.getClientRects().length).map(e => Math.round(e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2)); return [g.hidden, k.length, k.length ? Math.max(...k) - Math.min(...k) : 0]; })"
    g = pg.evaluate(TG); print('묶음(강사료):', g); assert len(g) == 2 and all(not x[0] and x[1] == 2 and x[2] <= 4 for x in g)
    pg.evaluate("(()=>{ const r = document.querySelector('#appPartSel input[value=fee]'); r.checked = true; r.dispatchEvent(new Event('change', {bubbles: true})); })()"); pg.wait_for_timeout(600)
    g = pg.evaluate(TG); print('묶음(자문료):', g); assert g[0][0] is True and g[0][1] == 0 and not g[1][0]
    pg.evaluate("(()=>{ const r = document.querySelector('#appPartSel input[value=lec]'); r.checked = true; r.dispatchEvent(new Event('change', {bubbles: true})); })()"); pg.wait_for_timeout(500)
    # 13) 지급신청서 등록: 지울 신청서가 없으면 삭제 단추는 눌리지 않음
    pg.evaluate(MODE('hwp')); pg.wait_for_timeout(600); d = pg.evaluate("[$('hwWipeM').disabled, $('hwWipeAll').disabled, $('hwWipeM').title]"); print('신청서 삭제 단추(없을 때):', d); assert d[0] and d[1] and '없습니다' in d[2]
    print('errors', errs); b.close()
finally: srv.kill()
