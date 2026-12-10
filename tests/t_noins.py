"""보험료 제외 기안: 지급 청구의 「보험료 제외」 체크 → 산재·고용 공제 없이 기타소득세만, 기안·달마다 기억,
처리 현황 기록·단계 칸·내역 검토 단계 막대·다른 기안 합산에서 빠짐. 가짜 자료만 씀"""
import sys, os, io; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT
from playwright.sync_api import sync_playwright
srv = start(target(), 8788)
MODE = lambda v: "(()=>{ const r=document.querySelector('#modes input[value=\"%s\"]'); r.checked=true; r.dispatchEvent(new Event('change')); })()" % v
ROWS = """(()=>[...document.querySelectorAll('#paper table.m-pay tbody tr')].filter(tr=>!tr.classList.contains('sum')).map(tr=>{ const c=[...tr.cells].map(td=>td.textContent.trim().replace(/,/g,'')); return [c[1], +c[6], c[7], c[8], +c[9], +c[10], +c[11]]; }))()"""
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1600, 'height': 1000}, accept_downloads=True); route(ctx); pg = ctx.new_page(); errs = []; dlg = []; ans = [True]
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dlg.append(d.message), d.accept() if ans[0] else d.dismiss()))
    pg.goto('http://localhost:8788/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ localStorage.setItem('biz','nb'); setMode('edit'); await new Promise(r=>setTimeout(r,300));
      work.ym='2026-11'; work.roster=[{name:'홍길동',jumin:'9001011234567',bank:'국민',acct:'123-45-678901'},{name:'김철수',jumin:'9505052345678',bank:'농협',acct:'987-65-432109'}];
      const T='08:30~09:30, 16:30~17:30';
      work.lessons['2026-11']=[{name:'홍길동',school:'가상대학교 도서관',program:'가나다 과학 교실',dates:'6, 7',time:T,amt:'40,000',per:'',sName:'김철수',sDates:'6, 7',sTime:T,sAmt:'20,000'}];
      saveWork(); render(); }""")
    pg.wait_for_timeout(500); pg.click('#navReview'); pg.wait_for_timeout(600)
    pg.evaluate(MODE('pay')); pg.wait_for_timeout(900)
    gk = pg.evaluate("histGian('lec')"); ym = pg.evaluate("histYM()"); print('기안:', gk, ym)
    # 1) 처음: 산재 공제 있음
    r0 = pg.evaluate(ROWS); print('체크 전:', r0)
    hong = [x for x in r0 if x[0].startswith('홍길동')][0]
    assert hong[1] == 160000 and hong[2] == '420' and hong[4] == 14080 and hong[5] == 14500 and hong[6] == 145500, hong
    assert not pg.is_checked('#payNoIns') and pg.locator('#paper .ins-skip').count() == 0 and pg.is_visible('#payNoIns')
    # 2) 체크했다가 확인 창에서 취소 → 그대로
    ans[0] = False; pg.click('#payNoIns'); pg.wait_for_timeout(300)
    assert not pg.is_checked('#payNoIns') and '보험료 제외로 바꿀까요' in dlg[-1] and pg.evaluate(ROWS) == r0
    # 3) 체크 + 확인 → 기타소득세만
    ans[0] = True; pg.click('#payNoIns'); pg.wait_for_timeout(600)
    r1 = pg.evaluate(ROWS); print('체크 후:', r1, '|', pg.inner_text('#msg')[:60]); hong = [x for x in r1 if x[0].startswith('홍길동')][0]
    assert hong[2] == '' and hong[3] == '' and hong[4] == 14080 and hong[5] == 14080 and hong[6] == 145920, hong
    assert all(x[2] == '' and x[3] == '' and x[5] == x[4] for x in r1)
    assert pg.is_checked('#payNoIns') and pg.locator('#paper .ins-skip').count() == 1 and '저장했습니다' in pg.inner_text('#msg')
    pg.evaluate("$('payNoIns').scrollIntoView({block:'center'})"); pg.screenshot(path=os.path.join(OUT, 'noins_screen.png'))
    assert pg.evaluate("insOn()") is False and pg.evaluate("insSkipOf(biz, histYM(), histGian('lec'))") and not pg.evaluate("insSkipOf(biz, histYM(), '다른 기안')") and not pg.evaluate("insSkipOf(biz, '2026-12', histGian('lec'))")
    assert pg.evaluate("!$('allIns').checked && !$('allAcq').checked")   # 통합 저장의 보험료·취득신고 선택이 꺼짐
    # 4) 일괄등록 파일 저장 → 공제 칸이 빔, 처리 현황 기록의 보험료 0
    with pg.expect_download(timeout=60000) as d: pg.evaluate("exportPay()")
    f = os.path.join(OUT, 'noins_pay' + os.path.splitext(d.value.suggested_filename)[1]); d.value.save_as(f); pg.wait_for_timeout(800)
    spec = pg.evaluate("(async()=>{ const H=await histLoad(); const g=H.groups[histKey(biz,'lec',histYM())]; const sp=g.specs[histGian('lec')]; return sp && sp.rows.map(r=>[r.name,r.amt,r.ins1,r.ins2,r.it+r.lt,r.net]); })()")
    print('처리 현황 기록:', spec); assert spec and all(r[2] == 0 and r[3] == 0 and r[5] == r[1] - r[4] for r in spec), spec
    import zipfile, re
    xl = zipfile.ZipFile(f); sheet = [n for n in xl.namelist() if re.search(r'worksheets/sheet1\.xml$', n)][0]; sx = xl.read(sheet).decode()
    row = [m for m in re.findall(r'<row [^>]*>.*?</row>', sx, re.S) if '<v>160000</v>' in m]; vals = re.findall(r'<v>([^<]*)</v>', row[0]) if row else None
    print('일괄등록 파일의 홍길동 줄 값:', vals); assert row and '420' not in vals, vals
    pg.goto('http://localhost:8788/index.html'); pg.wait_for_timeout(1500)   # 5) 다시 열어도 기억
    pg.click('#navReview'); pg.wait_for_timeout(500); pg.evaluate(MODE('pay')); pg.wait_for_timeout(1200)
    r2 = pg.evaluate(ROWS); print('다시 연 뒤:', pg.is_checked('#payNoIns'), r2[0])
    assert pg.is_checked('#payNoIns') and r2 == r1 and pg.locator('#paper .ins-skip').count() == 1
    # 6) 내역 검토 단계 막대 · 보험료 집계 화면 띠 · 처리 현황 단계 칸
    pg.evaluate(MODE('ins')); pg.wait_for_timeout(1200)
    bar = pg.eval_on_selector_all('#revFlow button', "a=>a.map(b=>b.dataset.rev+':'+(b.classList.contains('skip')?'제외':''))"); print('단계 막대:', bar, '| 띠:', pg.locator('#paper .ins-skip').count())
    assert bar == ['info:', 'days:', 'ins:제외', 'acq:제외'] and pg.locator('#paper .ins-skip').count() == 1
    pg.evaluate(MODE('stat')); pg.wait_for_timeout(1500)
    na = pg.locator('.stat .st-na').count(); heads = pg.eval_on_selector_all('.st-grid thead th', 'a=>a.map(x=>x.textContent.trim())'); print('처리 현황:', heads, '해당 없음', na)
    assert '보험료 집계' in heads and na == 2
    # 7) 풀기(확인) → 원래대로
    pg.evaluate(MODE('pay')); pg.wait_for_timeout(900); pg.click('#payNoIns'); pg.wait_for_timeout(600)
    r3 = pg.evaluate(ROWS); print('푼 뒤:', r3[0], '|', dlg[-1][:30])
    assert r3 == r0 and not pg.is_checked('#payNoIns') and '보험료 제외를 풀까요' in dlg[-1] and pg.locator('#paper .ins-skip').count() == 0
    assert pg.evaluate("insOn() && $('allIns').checked && $('allAcq').checked")
    # 8) 자문료·AISW에는 체크 칸이 보이지 않음
    pg.evaluate("setBiz('aisw')"); pg.wait_for_timeout(800)
    print('AISW:', pg.evaluate("[insBiz(), insOn(), $('payNoIns').closest('label').hidden]")); assert pg.evaluate("!insOn() && $('payNoIns').closest('label').hidden")
    print('errors', errs); assert not errs
    b.close()
finally: srv.kill()
