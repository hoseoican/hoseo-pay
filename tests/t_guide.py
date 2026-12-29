"""쉽게 따라가기(23b · 2026.12.22-2): 다음 단계 띠 · 빈 화면 안내 · 확인할 것 목록([고치러 가기]) · 따라 하기([건너뛰기] · Esc) ·
처리 현황 「진행」 표의 [이어서 하기] · [하기] · [예정일대로 지출 처리]. 가짜 자료만 씀"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT
from playwright.sync_api import sync_playwright
srv = start(target(), 8823)
MODE = lambda v: "(()=>{ const r=document.querySelector('#modes input[value=\"%s\"]'); r.checked=true; r.dispatchEvent(new Event('change')); })()" % v
SEED = """async()=>{ localStorage.setItem('biz','nb'); setMode('edit'); await new Promise(r=>setTimeout(r,300));
  work.ym='2026-11'; work.roster=[{name:'홍길동',jumin:'9001011234567',bank:'국민',acct:'123-45-678901'},{name:'김철수',jumin:'95050523',bank:'없는은행',acct:'987-65-432109'}];
  work.lessons['2026-11']=[{name:'홍길동',school:'가상초등학교',program:'가나다 과학 교실',dates:'6, 7',time:'13:00~15:00',amt:'40,000',per:'',sName:'김철수',sDates:'6, 7',sTime:'13:00~15:00',sAmt:'20,000'}];
  saveWork(); render(); }"""
NB = "(()=>{ const b = $('nextBar'); return b.hidden ? null : [b.querySelector('.nb-k').textContent, b.querySelector('.nb-sum b').textContent, [...b.querySelectorAll('[data-next]')].map(x => x.dataset.next)] })()"
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1366, 'height': 768}, accept_downloads=True); route(ctx); pg = ctx.new_page(); errs = []; dlg = []; ans = [True]
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dlg.append(d.message), d.accept() if ans[0] else d.dismiss()))
    pg.goto('http://localhost:8823/index.html'); pg.wait_for_timeout(1500)
    # ---------- 1) 빈 화면 안내: 자료가 없으면 무엇을 먼저 할지 + 바로 가는 단추
    pg.evaluate("localStorage.setItem('biz','nb')"); pg.evaluate(MODE('info')); pg.wait_for_timeout(700)
    s = pg.evaluate("[(document.querySelector('#paper .emptybox h3')||{}).textContent, [...document.querySelectorAll('#paper .emptybox [data-empty]')].map(b => b.dataset.empty), $('msg').textContent]"); print('빈 화면(내역 검토):', s)
    assert s[0] == '아직 불러온 자료가 없습니다' and s[1] == ['edit', 'hwp', 'file'] and s[2] == ''
    pg.evaluate(MODE('ins')); pg.wait_for_timeout(500); assert pg.inner_text('#paper .emptybox h3') == '보험료를 집계할 자료가 없습니다'
    pg.evaluate(MODE('pay')); pg.wait_for_timeout(500); pg.click('#paper [data-empty="hwp"]'); pg.wait_for_timeout(500); assert pg.evaluate("mode") == 'hwp'
    pg.evaluate(MODE('info')); pg.wait_for_timeout(500); pg.click('#paper [data-empty="edit"]'); pg.wait_for_timeout(500); assert pg.evaluate("[mode, editView]") == ['edit', 'les']
    pg.click('#appPartSel label:has(input[value="fee"])'); pg.wait_for_timeout(500); pg.evaluate(MODE('pay')); pg.wait_for_timeout(500)
    print('빈 화면(자문료):', pg.inner_text('#paper .emptybox h3')); assert '자문료 지급신청서가 없습니다' in pg.inner_text('#paper .emptybox h3')
    print('자문료 순서:', pg.evaluate(NB)); assert pg.evaluate(NB)[2] == ['hwp', 'app']
    pg.click('#appPartSel label:has(input[value="lec"])'); pg.wait_for_timeout(500)
    # ---------- 2) 다음 단계 띠: 지금 몇 번째 · [이전] [다음]으로 한 달 처리 순서를 끝까지
    pg.evaluate(SEED); pg.wait_for_timeout(600); pg.evaluate("editView='les'"); pg.evaluate(MODE('edit')); pg.wait_for_timeout(600)
    seq = []
    for i in range(12):
        s = pg.evaluate(NB)
        if not s: break
        seq.append((pg.evaluate("mode + (mode === 'edit' ? ':' + editView : '')"), s[0], s[1]))
        nxt = pg.locator('#nextBar .b-sub[data-next]')
        if not nxt.count(): break
        nxt.click(); pg.wait_for_timeout(650)
    for x in seq: print('  단계', x)
    print('끝:', pg.evaluate("[mode, $('nextBar').hidden]"))
    assert [x[0] for x in seq] == ['edit:les', 'edit:ros', 'info', 'days', 'ins', 'acq', 'pay', 'app', 'reg'] and pg.evaluate("[mode, $('nextBar').hidden]") == ['stat', True]
    assert seq[0][1] == '자료 등록 1/2' and seq[2][1] == '내역 검토 1/4' and seq[6][1] == '지급 청구 1/3'
    pg.evaluate(MODE('pay')); pg.wait_for_timeout(600); pg.click('#nextBar .ghost[data-next]'); pg.wait_for_timeout(600); assert pg.evaluate("mode") == 'acq', '[이전]'
    assert pg.evaluate("getComputedStyle($('nextBar')).position") == 'fixed' and pg.evaluate("Math.round(innerHeight - $('nextBar').getBoundingClientRect().bottom)") == 0
    # 보험료 제외 기안 · 보험료를 공제하지 않는 사업은 보험료 단계가 빠짐
    pg.evaluate(MODE('days')); pg.wait_for_timeout(500); assert pg.evaluate(NB)[2] == ['info', 'ins']
    pg.evaluate("(async()=>{ await insSkipSet(true); render(); })()"); pg.wait_for_timeout(600); s = pg.evaluate(NB); print('보험료 제외 기안 · 출강 내역 다음:', s[2]); assert s[2] == ['info', 'pay'] and s[0] == '내역 검토 2/2'
    pg.evaluate("(async()=>{ await insSkipSet(false); render(); })()"); pg.wait_for_timeout(600)
    # ---------- 3) 확인할 것 목록: 붉은 한 줄 대신 「확인할 것 n건」 + [고치러 가기]
    pg.evaluate(MODE('pay')); pg.wait_for_timeout(800)
    s = pg.evaluate("[!$('chkBox').hidden, $('chkBox').open, document.querySelector('#chkBox summary').textContent, [...document.querySelectorAll('#chkBox li')].map(li => [li.querySelector('b').textContent, li.querySelector('span').textContent, li.querySelector('button').textContent]), $('msg').textContent, getComputedStyle($('msg')).color]")
    print('확인할 것(지급 청구):', s[:4]); print('  상태 줄:', s[4])
    assert s[0] and s[1] and s[2].startswith('확인할 것 1건') and s[3] == [['김철수', '개인식별번호 앞 0 보정, 은행코드 없음', '고치러 가기']] and '확인 필요' not in s[4]
    pg.click('#chkBox [data-chk="0"]'); pg.wait_for_timeout(500)
    s = pg.evaluate("[document.activeElement.dataset.bank, document.activeElement.closest('tr').classList.contains('chk-hit')]"); print('[고치러 가기] → 그 줄 은행 칸:', s); assert s == ['김철수', True]
    pg.keyboard.press('Control+a'); pg.keyboard.type('농협'); pg.keyboard.press('Tab'); pg.wait_for_timeout(600)
    s = pg.evaluate("[...document.querySelectorAll('#chkBox li')].map(li => li.querySelector('span').textContent)"); print('은행을 고친 뒤:', s); assert s == ['개인식별번호 앞 0 보정']
    pg.click('#chkBox [data-chk="0"]'); pg.wait_for_timeout(700)   # 개인식별번호는 강사 명부에서 고침
    s = pg.evaluate("[mode, editView, document.activeElement.dataset.f, document.activeElement.closest('tr').querySelector('input[data-f=name]').value]"); print('[고치러 가기] → 강사 명부:', s); assert s == ['edit', 'ros', 'jumin', '김철수']
    pg.keyboard.press('Control+a'); pg.keyboard.type('9505052345678'); pg.keyboard.press('Tab'); pg.wait_for_timeout(500)
    pg.click('#navPay'); pg.wait_for_timeout(600); pg.evaluate(MODE('pay')); pg.wait_for_timeout(700)
    print('모두 고친 뒤:', pg.evaluate("[$('chkBox').hidden, CHK.items.length]")); assert pg.evaluate("[$('chkBox').hidden, CHK.items.length]") == [True, 0]
    # 4건 이상이면 접어 두고, 사용자가 펼친 상태는 다시 그려도 유지
    pg.evaluate("for (let i = 0; i < 5; i++) work.roster.push({name:'가상'+i, jumin:'', bank:'없는은행', acct:'1'}), work.lessons['2026-11'].push({name:'가상'+i, school:'가', program:'나', dates:'6', time:'13:00~14:00', amt:'40,000', per:''}); saveWork(); maybeApplyInternal(); render()"); pg.wait_for_timeout(800)
    s = pg.evaluate("[$('chkBox').open, document.querySelector('#chkBox summary span').textContent]"); print('5건:', s); assert s == [False, '확인할 것 5건']
    pg.click('#chkBox summary'); pg.wait_for_timeout(200); pg.evaluate("render()"); pg.wait_for_timeout(300); assert pg.evaluate("$('chkBox').open")
    pg.evaluate(MODE('reg')); pg.wait_for_timeout(600); assert pg.evaluate("CHK.items.length") == 5 and '13자리' in pg.evaluate("CHK.items[0].what")
    pg.evaluate(MODE('acq')); pg.wait_for_timeout(600); assert pg.evaluate("CHK.items.length") == 5
    pg.evaluate(MODE('stat')); pg.wait_for_timeout(600); assert pg.evaluate("$('chkBox').hidden")
    # ---------- 5) 따라 하기: 처음 한 번, [건너뛰기] · Esc로 닫으면 다시 안 뜸, 「사용 방법」에서 다시
    pg.evaluate(MODE('info')); pg.wait_for_timeout(600)
    print('시험 화면에서는 저절로 안 뜸:', pg.evaluate("TOUR.on")); assert not pg.evaluate("TOUR.on")
    pg.evaluate("lsDel('hp_tour'); tourStart()"); pg.wait_for_timeout(400)
    s = pg.evaluate("[TOUR.on, TOUR.steps.length, $('app').inert, $('tourN').textContent, document.activeElement.dataset.tour, [...document.querySelectorAll('.tour-pop button:not([hidden])')].map(b => b.textContent)]"); print('따라 하기 시작:', s)
    assert s[0] and s[1] >= 6 and s[2] and s[3].startswith('사용 방법 1 /') and s[4] == 'next' and s[5] == ['건너뛰기', '다음']
    seen = []
    for i in range(s[1]):
        seen.append(pg.inner_text('#tourH'))
        ok = pg.evaluate("(()=>{ const p = document.querySelector('.tour-pop').getBoundingClientRect(), h = document.querySelector('.tour-hole').getBoundingClientRect(); return p.left >= 0 && p.top >= 0 && p.right <= innerWidth && p.bottom <= innerHeight && (p.right <= h.left || p.left >= h.right || p.bottom <= h.top || p.top >= h.bottom) })()")
        assert ok, ('설명 상자가 화면 밖이거나 짚은 곳을 가림', seen[-1])
        pg.click('.tour-pop [data-tour="next"]'); pg.wait_for_timeout(350)
    print('  짚은 곳:', seen); assert seen[0] == '사업 고르기' and '다음 단계 띠' in seen and not pg.evaluate("TOUR.on") and pg.evaluate("[lsGet('hp_tour'), $('app').inert, !!document.getElementById('tour')]") == ['1', False, False]
    pg.evaluate("tourStart()"); pg.wait_for_timeout(200); assert not pg.evaluate("TOUR.on"), '한 번 본 뒤에는 저절로 안 뜸'
    # 사용 방법 창(23c): 매뉴얼 보기 · 내려받기(늘 같은 주소 + 판 표시) → [따라 하기 시작]
    pg.click('#tourBtn'); pg.wait_for_timeout(300)
    m = pg.evaluate("[...document.querySelectorAll('#tmDlg .mn-list a')].map(a => [a.dataset.man || 'dl:' + a.dataset.mandl, new URL(a.href).pathname + new URL(a.href).search, a.target, a.download])"); print('매뉴얼 줄:', m)
    v = pg.evaluate("MANUAL.v"); assert not pg.evaluate("TOUR.on") and pg.evaluate("$('tmDlg').open")
    assert m == [['short', f'/manual/manual-short.pdf?v={v}', '_blank', ''], ['dl:short', f'/manual/manual-short.pdf?v={v}', '', f'강사료 시스템 사용자 매뉴얼 V{v} (짧은 판).pdf'],
                 ['full', f'/manual/manual-full.pdf?v={v}', '_blank', ''], ['dl:full', f'/manual/manual-full.pdf?v={v}', '', f'강사료 시스템 사용자 매뉴얼 V{v} (전체판).pdf']], m
    assert pg.evaluate("MANUAL.app") in pg.inner_text('#mnH1') and pg.evaluate("[...document.querySelectorAll('#gateMan a')].map(a => a.dataset.man)") == ['short', 'full']
    for k in ('short', 'full'):      # 저장소의 매뉴얼 파일이 실제로 있고 PDF인가
        f = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'manual', f'manual-{k}.pdf'); assert open(f, 'rb').read(5) == b'%PDF-', f
    pg.click('#mnTour'); pg.wait_for_timeout(300); assert pg.evaluate("TOUR.on") and not pg.evaluate("$('tmDlg').open"); pg.keyboard.press('Escape'); pg.wait_for_timeout(200); assert not pg.evaluate("TOUR.on") and not pg.evaluate("$('app').inert")
    pg.evaluate("lsDel('hp_tour'); tourStart()"); pg.wait_for_timeout(300); pg.click('.tour-pop [data-tour="skip"]'); pg.wait_for_timeout(200)
    print('[건너뛰기] 뒤:', pg.evaluate("[TOUR.on, lsGet('hp_tour')]")); assert pg.evaluate("[TOUR.on, lsGet('hp_tour')]") == [False, '1']
    assert pg.evaluate("typeof ACC_ACT.tour") == 'function' and pg.locator('#accMenu [data-acc="tour"]').inner_text() == '사용 방법'
    # ---------- 6) 처리 현황 「진행」 표: 안 한 단계는 [이어서 하기](기안마다 하나) · [하기], 누르면 그 기안 · 그 달 화면으로
    pg.evaluate("""async()=>{ const H = await histLoad(); const rows = n => [{name:'홍길동',jumin:'9001011234567',amt:160000,it:14080,lt:1400,ins1:420,ins2:0},{name:'김철수',jumin:'9505052345678',amt:80000,it:0,lt:0,ins1:210,ins2:0}].slice(0, n);
      H.groups[histKey(biz,'lec','2026-11')] = { biz, part:'lec', ym:'2026-11', files:[], specs: {
        [wsetNow().name]: { at:'2026-12-01T00:00:00.000Z', rows: rows(2).map((r, i) => ({ ...r, paid:false, payDate: i ? '2099-01-05' : '2026-12-05' })), lines: [] },
        '기록만 있는 기안': { at:'2026-12-01T00:00:00.000Z', rows: rows(1).map(r => ({ ...r, paid:false, payDate:'2026-12-10' })), lines: [] } } };
      await histSave(); STAT.ym = '2026-11'; }"""); pg.evaluate(MODE('stat')); pg.wait_for_timeout(900)
    gk = pg.evaluate("wsetNow().name")
    rows = pg.evaluate("[...document.querySelectorAll('#paper table.st-grid tbody tr')].map(tr => [tr.cells[0].textContent.trim(), [...tr.querySelectorAll('.st-do')].map(b => b.textContent + (b.classList.contains('now') ? '*' : '')), tr.cells[tr.cells.length - 1].textContent.trim().replace(/\\s+/g, ' ')])")
    for r in rows: print('  진행', r)
    mine = [r for r in rows if r[0] == gk][0]; other = [r for r in rows if r[0] == '기록만 있는 기안'][0]
    assert mine[1][0] == '이어서 하기*' and mine[1].count('이어서 하기*') == 1 and set(mine[1][1:]) == {'하기'} and '예정일대로 지출 처리' in mine[2] and '예정일대로 지출 처리' in other[2]
    pg.click(f'#paper table.st-grid tr:has-text("{gk}") .st-do[data-do="pay"]'); pg.wait_for_timeout(900)
    s = pg.evaluate("[mode, gianCurName(), work.ym, $('msg').textContent]"); print('[하기](일괄등록) →', s); assert s[:3] == ['pay', gk, '2026-11'] and '화면입니다' in s[3]
    pg.evaluate(MODE('stat')); pg.wait_for_timeout(700)
    pg.click('#paper table.st-grid tr:has-text("기록만 있는 기안") .st-do.now'); pg.wait_for_timeout(600)
    s = pg.evaluate("[mode, $('msg').textContent]"); print('자료가 없는 기안의 [이어서 하기] →', s); assert s[0] == 'stat' and '자료가 이 PC에 없습니다' in s[1]
    # 「완료 표시」는 그 칸에 마우스를 올리거나 키보드로 갔을 때 보이고, 누르면 한 번 더 물음
    pg.mouse.move(700, 5); pg.evaluate("document.activeElement.blur()"); pg.wait_for_timeout(250)
    ST = "(()=>{ const b = document.querySelector('#paper .st-todo .st-dc.no'), s = getComputedStyle(b); return [s.opacity, s.pointerEvents, s.position]; })()"
    op0 = pg.evaluate(ST); pg.hover('#paper .st-todo'); pg.wait_for_timeout(500)
    op1 = pg.evaluate(ST); print('완료 표시 보이기:', op0, '→', op1); assert op0 == ['0', 'none', 'absolute'] and op1 == ['1', 'auto', 'absolute'], '안 보일 때는 눌리지 않고, 칸 너비를 차지하지 않음'
    # 진행 표는 화면 안에 들어오고(표만 가로로 밀림), 화면 전체가 옆으로 밀리지 않음
    w = pg.evaluate("(()=>{ const t = document.querySelector('#paper table.st-grid'), sc = t.parentElement, m = document.getElementById('main'); return [sc.className, sc.scrollWidth - sc.clientWidth, m.scrollWidth - m.clientWidth]; })()"); print('진행 표 너비:', w); assert w[0] == 'st-scroll' and w[1] <= 0 and w[2] <= 0
    # ---------- 7) [예정일대로 지출 처리]: 예정일이 된 미지출 줄만 각자 예정일에 지출한 것으로(취소하면 그대로, 자동으로는 안 바뀜)
    st0 = pg.evaluate(f"HIST.groups[histKey(biz,'lec','2026-11')].specs[{gk!r}].rows.map(r => [r.name, !!r.paid, r.payDate])"); print('처음:', st0); assert [r[1] for r in st0] == [False, False]
    ans[0] = False; n0 = len(dlg); pg.click(f'#paper table.st-grid tr:has-text("{gk}") [data-payplan]'); pg.wait_for_timeout(400)
    print('확인 창:', dlg[-1].replace('\n', ' / ')[:150]); assert len(dlg) == n0 + 1 and '예정일이 된 미지출 1명' in dlg[-1] and '2026. 12. 5.' in dlg[-1] and '미지출로 남습니다' in dlg[-1]
    assert pg.evaluate(f"HIST.groups[histKey(biz,'lec','2026-11')].specs[{gk!r}].rows.every(r => !r.paid)"), '취소하면 그대로'
    ans[0] = True; pg.click(f'#paper table.st-grid tr:has-text("{gk}") [data-payplan]'); pg.wait_for_timeout(800)
    st1 = pg.evaluate(f"(async()=>{{ const H = await idb.get('payHist'); return H.groups[histKey(biz,'lec','2026-11')].specs[{gk!r}].rows.map(r => [r.name, !!r.paid, r.payDate]) }})()"); print('처리 뒤(저장된 값):', st1, '|', pg.inner_text('#msg'))
    assert st1 == [['홍길동', True, '2026-12-05'], ['김철수', False, '2099-01-05']] and '예정일대로 지출 처리했습니다' in pg.inner_text('#msg')
    assert pg.locator(f'#paper table.st-grid tr:has-text("{gk}") [data-payplan]').count() == 0, '예정일이 아직 안 된 줄만 남으면 단추가 없음'
    pg.screenshot(path=os.path.join(OUT, 'guide_stat.png'))
    print('errors', errs); b.close()
finally: srv.kill()
