"""강사 인적사항·월별 출강 내역: 고른 다른 기안(「다른 기안 강사료 합산」)에 같은 강사가 있으면 지출증빙용으로 덧붙임(22b, 12-16)
인적사항 = 청구액·취득신고·합계를 한 달 합산(12-16 함께 지급) + 그 줄 아래 기안별 금액, 출강 내역 = 같은 강사의 다른 기안 수업을 목록 안(그 강사 줄 아래)에 넣고 합계에 포함(수기는 일자·시간까지,
처리 현황 기록만 있는 기안은 금액만, 보조는 보조강사 칸) + 합계 아래 안내 한 줄, 통합 엑셀 저장에도(표 아래 따로), 선택 해제하면 그대로, daysLines(사용 현황표) 그대로"""
import sys, os, re; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT
from playwright.sync_api import sync_playwright
import openpyxl
srv = start(target(), 8789)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1500, 'height': 1100}, accept_downloads=True); route(ctx); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); DLG = {'ok': True, 'asked': []}
    pg.on('dialog', lambda d: (DLG['asked'].append(d.message[:22]), d.accept() if DLG['ok'] else d.dismiss()))
    pg.goto('http://localhost:8789/index.html'); pg.wait_for_timeout(1500)
    # 지금 기안 「나 집합형」(김가 주 · 박나 보조) / 다른 수기 기안 「가 초등학교 2학기」(김가 주 · 이다 보조) / 기록만 「다 천안월봉」(최라 보조강사) / 보험료 제외 기안 「라 제외」
    pg.evaluate("""async()=>{ localStorage.removeItem('insXSel'); INSX.sel={}; localStorage.removeItem('insPs'); setMode('edit'); render(); await new Promise(r=>setTimeout(r,300));
      const L=(n,s,d)=>({name:n,school:'가',program:'코딩',dates:d,time:'13:00~15:00',amt:'40,000',per:'2',...(s?{sName:s,sAmt:'20,000'}:{})});
      const w=wsetNow(); w.name='나 집합형'; work.proj=w.name; work.mainLabel='주강사';
      work.roster=[{name:'김가',jumin:'9001011234567'},{name:'박나',jumin:'8505052345678'}]; work.lessons={'2026-11':[L('김가','박나','2, 9, 16, 23, 30')]}; work.ym='2026-11'; saveWork();
      const K2='김가'.normalize('NFD')+'\\u200b'; const w2=wsNewWork('가 초등학교 2학기',[{name:K2,jumin:'9001011234567'},{name:'이다',jumin:'9303032456789'}]); w2.ym='2026-11'; w2.lessons={'2026-11':[L(K2,'이다','3, 10, 17')]};
      wsets.list.push({id:'wT2',biz,name:'가 초등학교 2학기',work:w2,state:null,at:'x'});
      const H=await histLoad();
      H.groups[histKey(biz,'lec','2026-11')]={biz,part:'lec',ym:'2026-11',files:[],noIns:{'라 제외':'x'},specs:{
        '다 천안월봉':{at:'x',rows:[{name:'최라',kind:'보조강사',amt:240000,ins1:630,ins2:0},{name:'박 나',kind:'보조강사',amt:120000,ins1:310,ins2:0}]},
        '라 제외':{at:'x',rows:[{name:'정마',kind:'주강사',amt:400000,ins1:0,ins2:0}]}}};
      await histSave(); render(); }"""); pg.wait_for_timeout(400)
    pg.click('#navReview'); pg.wait_for_timeout(500)
    lines0 = pg.evaluate("JSON.stringify(daysLines())")
    pg.click('#revFlow [data-rev="info"]'); pg.wait_for_timeout(900)
    print('인적사항 목록:', pg.is_visible('#insX'), '| 덧붙임 없음:', pg.evaluate("document.querySelectorAll('#paper tr.xg-note').length"))
    sum0 = pg.inner_text('#paper tr.sum')
    # 고르지 않으면 취득신고에도 이 기안 수업만(「고른 기안 없음(이 기안 내용만 표시)」)
    XG = "[lastAcq.rows.filter(o => o._xg).length, lastAcq.rows.length, document.querySelectorAll('#paper tr.xg-foot').length]"
    pg.click('#revFlow [data-rev="acq"]'); pg.wait_for_timeout(900); x0 = pg.evaluate(XG); t0 = pg.inner_text('#insX .ix-sum'); print('고르기 전 취득신고:', x0, t0)
    assert x0[0] == 0 and x0[1] > 0 and x0[2] == 0 and '이 기안 내용만 표시' in t0
    pg.click('#revFlow [data-rev="info"]'); pg.wait_for_timeout(700)
    pg.click('#insX [data-ixopen]'); pg.wait_for_timeout(200)   # 목록은 [고르기]로 펼침
    pg.click('#insX [data-ixall="1"]'); pg.wait_for_timeout(900)
    notes = pg.evaluate("[...document.querySelectorAll('#paper tr.xg-note')].map(t=>t.previousElementSibling.innerText.split('\\t').filter(Boolean).slice(0,2).join(' ')+' → '+t.innerText.trim())")
    for n in notes: print('  인적사항', n)
    print('  합계:', sum0.replace('\t',' ').strip(), '→', pg.inner_text('#paper tr.sum').replace('\t',' ').strip(), '| 대량청구용 원본 줄 수:', pg.evaluate("lastInfo.raw.length"), '| 상태 줄:', re.sub(r'.*(다른 기안 같은[^·]*).*', r'\1', pg.inner_text('#msg')).strip())
    pg.click('#revFlow [data-rev="days"]'); pg.wait_for_timeout(900)
    rows = pg.evaluate("[...document.querySelectorAll('#paper table.m-days tbody tr')].map(t=>(t.className||'-')+' | '+[...t.children].filter(c=>!c.classList.contains('chk')).map(c=>c.innerText.trim()).filter(Boolean).join(' / ')+(t.querySelector('input.rowchk')?'':' [체크 없음]'))")
    for r in rows: print('  출강', r)
    print('  합계(주+보조):', pg.evaluate("lastDays.parts.map(p=>p.cha+'차수 '+p.tot).join(' + ')"), '| daysLines(사용 현황표, 이 기안만) 그대로:', pg.evaluate("JSON.stringify(daysLines())") == lines0, '| 상태 줄:', re.sub(r'.*(다른 기안 같은 강사 수업[^·]*).*', r'\1', pg.inner_text('#msg')).strip())
    pg.screenshot(path=os.path.join(OUT, 'xgian_days.png'), full_page=True)
    # 지급신청서: 산출근거·일시에 다른 기안 수업도(수업 내역이 있는 기안만)
    app = pg.evaluate("(()=>{const b=buildAppRows(); const wp=appWhenPlace(); render(); return b.rows.map(p=>p.name+' '+p.amt+' | '+String(p.basis).replace(/\\n/g,' ')+' | 확인:'+(p.notes||[]).filter(n=>/산출근거/.test(n)).join()+' | 일시:'+(wp.get(p.name)||[]).map(x=>x.when+'@'+x.place).join(' / '))})()")
    for r in app: print('  지급신청서', r)
    # 피보험자격 취득신고: 같은 강사의 다른 기안 수업이 목록 안에(날짜 ○ 포함), 합계 포함
    pg.click('#revFlow [data-rev="acq"]'); pg.wait_for_timeout(900)
    print('취득신고 목록:', pg.is_visible('#insX'))
    acq = pg.evaluate("lastAcq.rows.map(o=>o.no+' '+o.name+' '+o.school+' ['+[...o.set].join(',')+'] '+o.cha+'차 '+o.tot+(o._xg?' ←'+o._xg:''))")
    for r in acq: print('  취득신고', r)
    print('  합계:', pg.evaluate("lastAcq.total"), '|', pg.inner_text('#paper tr.xg-foot').strip(), '| 바탕:', pg.evaluate("document.querySelectorAll('#paper table.m-acq tr.xg-in').length"))
    # 통합 엑셀 저장
    with pg.expect_download(timeout=60000) as d: pg.evaluate("exportAll()")
    fp = os.path.join(OUT, 'xgian_all.xlsx'); d.value.save_as(fp)
    wbk = openpyxl.load_workbook(fp)
    ws = wbk['강사정보']; vals = [[c for c in r if c not in (None, '')] for r in ws.iter_rows(values_only=True)]
    i = next(k for k, r in enumerate(vals) if r and str(r[0]).startswith('같은 달'))
    print('엑셀 강사정보:', [r for r in vals[i:] if r])
    ws = wbk['월별 수업일수']; vals = [[c for c in r if c not in (None, '')] for r in ws.iter_rows(values_only=True)]
    print('엑셀 월별 수업일수:'); [print('   ', r) for r in vals[2:] if r]
    print('  총액 칸 수식:', [ws.cell(r, 10).value for r in range(4, 8)])
    ws = wbk['취득신고 자료']; vals = [[c for c in r if c not in (None, '')] for r in ws.iter_rows(values_only=True)]
    print('엑셀 취득신고:'); [print('   ', r) for r in vals[3:] if r]
    # 다시 읽어도 표가 끊기지 않음(덧붙임은 합계 아래)
    pg.click('#insX [data-ixall="0"]'); pg.wait_for_timeout(700)
    m0 = pg.evaluate("mode"); pg.click('#revFlow [data-rev="acq"]'); pg.wait_for_timeout(900); x1 = pg.evaluate(XG); print('푼 뒤 취득신고:', x1); assert x1 == x0
    pg.click(f'#revFlow [data-rev="{m0}"]'); pg.wait_for_timeout(700)
    print('해제:', pg.evaluate("document.querySelectorAll('#paper tr[class^=xg]').length"), '| 확인 창:', DLG['asked'])
    print('errors', errs); b.close()
finally: srv.kill()
