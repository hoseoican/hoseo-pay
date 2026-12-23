"""「다른 기안 강사료 합산」(12-14): 보험료 집계 화면·산출서는 이 기안 강사만 — 고른 기안에 같은 사람이 있으면 한 줄로 합산 후 절삭 + 이름 아래 기안별 세부내역,
같은 사람 비교는 글자 조합 방식(NFD)·보이지 않는 글자 차이를 무시(sameName), 개인별 현황표는 고른 기안까지 기안별 묶음(일부 선택은 이 기안 맨 앞,
모두 선택 = 이 달 전체 기안), 보험료 제외 기안 빠짐, 통합 저장용(getInsGroups)은 이 기안만, 파일 이름, 모두 해제 이중 확인"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT
from playwright.sync_api import sync_playwright
srv = start(target(), 8788)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1500, 'height': 1100}, accept_downloads=True); route(ctx); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); DLG = {'ok': True, 'asked': []}
    pg.on('dialog', lambda d: (DLG['asked'].append(d.message[:22]), d.accept() if DLG['ok'] else d.dismiss()))
    pg.goto('http://localhost:8788/index.html'); pg.wait_for_timeout(1500)
    # 지금 기안 「나 집합형」(김가 주 · 박나 보조) / 다른 수기 기안 「가 초등학교 2학기」(김가 주 · 이다 보조) / 기록만 「다 천안월봉」(최라 보조강사) / 보험료 제외 기안 「라 제외」
    pg.evaluate("""async()=>{ localStorage.removeItem('insXSel'); INSX.sel={}; localStorage.removeItem('insPs'); setMode('edit'); render(); await new Promise(r=>setTimeout(r,300));
      const L=(n,s,d)=>({name:n,school:'가',program:'코딩',dates:d,time:'13:00~15:00',amt:'40,000',per:'2',...(s?{sName:s,sAmt:'20,000'}:{})});
      const w=wsetNow(); w.name='나 집합형'; work.proj=w.name; work.mainLabel='주강사';
      work.roster=[{name:'김가',jumin:'9001011234567'},{name:'박나',jumin:'8505052345678'}]; work.lessons={'2026-11':[L('김가','박나','2, 9, 16, 23, 30')]}; work.ym='2026-11'; saveWork();
      const K2='김가'.normalize('NFD')+'\\u200b'; const w2=wsNewWork('가 초등학교 2학기',[{name:K2,jumin:'9001011234567'},{name:'이다',jumin:'9303032456789'}]); w2.ym='2026-11'; w2.lessons={'2026-11':[L(K2,'이다','3, 10, 17')]};
      wsets.list.push({id:'wT2',biz,name:'가 초등학교 2학기',work:w2,state:null,at:'x'});
      const H=await histLoad();
      H.groups[histKey(biz,'lec','2026-11')]={biz,part:'lec',ym:'2026-11',files:[],noIns:{'라 제외':'x'},specs:{
        '다 천안월봉':{at:'x',rows:[{name:'최라',kind:'보조강사',amt:240000,ins1:630,ins2:0}]},
        '라 제외':{at:'x',rows:[{name:'정마',kind:'주강사',amt:400000,ins1:0,ins2:0}]}}};
      await histSave(); render(); }"""); pg.wait_for_timeout(400)
    pg.click('#navReview'); pg.wait_for_timeout(500); pg.click('#revFlow [data-rev="ins"]'); pg.wait_for_timeout(900)
    G = "insGroupsNow().map(g=>g.name+':'+g.people.map(p=>p.name+p.amt+(p.parts&&p.parts.length>1?'('+p.parts.map(x=>(x.self?'이기안':x.g.slice(0,1))+x.amt).join('+')+')':'')).join(','))"
    PS = "insPsGroups().map(g=>g.name+':'+g.people.map(p=>p.name+p.amt+((p.parts||[]).length>1?'('+p.parts.map(x=>x.g.slice(0,1)+x.amt).join('+')+')':'')).join(','))"
    print('접힌 한 줄:', pg.inner_text('#insX .ix-h').replace('\n',' ')[:70], '| 목록 숨김:', pg.evaluate("$('ixList').hidden"))
    pg.click('#insX [data-ixopen]'); pg.wait_for_timeout(200)   # 목록은 [고르기]로 펼침
    labels = pg.evaluate("[...document.querySelectorAll('#insX label')].map(l=>l.innerText.replace(/\\s+/g,' ')+(l.querySelector('input').disabled?' [막힘]':''))")
    print('이 기안만:', pg.evaluate(G), '| 합산 패널:', pg.is_visible('#insX'))
    for l in labels: print('  목록', l)
    # 「가 초등학교 2학기」(김가가 글자 조합만 다름) + 겹치는 강사 없는 「다 천안월봉」을 고름
    pg.check('#insX [data-ix="가 초등학교 2학기"]'); pg.wait_for_timeout(500)
    print('상태 줄:', pg.inner_text('#msg')[:70])
    pg.check('#insX [data-ix="다 천안월봉"]'); pg.wait_for_timeout(600)
    t = pg.inner_text('#paper')
    print('보험료 집계:', pg.evaluate(G), '| 행', pg.evaluate("document.querySelectorAll('#paper table.m-ins tbody tr:not(.sum)').length"),
      '| 김가 한 줄·세부내역:', t.count('김가') == 1 and '합산 후 절삭' in t and '가 초등학교 2학기 240,000' in t, '| 다른 기안에만 있는 강사 없음:', '최라' not in t and '이다' not in t, '| 그룹명 칸:', pg.is_visible('#gSingle'))
    kim = pg.evaluate("(()=>{const p=insGroupsNow().flatMap(g=>g.people).find(p=>p.name==='김가'); const c=insOf(p); return [p.amt,c.i,insCalc(400000).i,p.from.join('+')]})()")
    print('김가 합산:', kim, '| 통합 저장용 = 화면:', pg.evaluate(G) == pg.evaluate("getInsGroups().groups.map(g=>g.name+':'+g.people.map(p=>p.name+p.amt+(p.parts&&p.parts.length>1?'('+p.parts.map(x=>(x.self?'이기안':x.g.slice(0,1))+x.amt).join('+')+')':'')).join(','))"))
    print('현황표 묶음(일부):', pg.evaluate(PS))
    with pg.expect_download() as d: pg.click('#btnIns')
    print('산출서 파일:', d.value.suggested_filename)
    pg.click('#insX [data-ixall="1"]'); pg.wait_for_timeout(900)
    print('모두 선택 — 보험료 집계:', pg.evaluate(G), '| 목록 표시:', '이 달 전체 기안' in pg.inner_text('#insX'))
    for x in pg.evaluate(PS): print('  현황표 전체', x)
    print('  제외 기안 없음:', all('정마' not in x for x in pg.evaluate(PS)), '| 기억:', pg.evaluate("JSON.parse(localStorage.getItem('insXSel'))[insXKey()].length"))
    pg.screenshot(path=os.path.join(OUT, 'insall.png'), full_page=True)
    rows = pg.evaluate("insPsPeople(insPsGroups(), {ym:'11월', gian:{}, org:{}, mask:false, note:''}).map(P=>[P.no,P.name,P.org,P.role,P.jumin||P.why,P.gian,P.lines.map(L=>L.amt).join('/')].join('|'))")
    for r in rows: print('  현황표', r)
    pg.click('#btnInsPs'); pg.wait_for_timeout(300)
    print('확인 창:', pg.inner_text('#tmDlg h3'), '|', pg.evaluate("[...document.querySelectorAll('#tmDlg [data-ipg]')].map((e,i)=>e.value+'='+document.querySelectorAll('#tmDlg [data-ipo]')[i].value).join(', ')"))
    with pg.expect_download() as d: pg.click('#tmOk')
    print('현황표 파일:', d.value.suggested_filename); pg.wait_for_timeout(300)
    # 모두 해제(2개 이상이면 확인 창) → 예전 그대로
    DLG['ok'] = False; DLG['asked'] = []
    pg.click('#insX [data-ixall="0"]'); pg.wait_for_timeout(400)
    print('모두 해제 취소:', DLG['asked'], pg.evaluate("insXPicked().length"))
    DLG['ok'] = True
    pg.click('#insX [data-ixall="0"]'); pg.wait_for_timeout(700)
    print('되돌림:', pg.evaluate(G), pg.evaluate(PS), '| 취합 파일이 있으면 목록 숨김:', pg.evaluate("(()=>{insFiles=[{fname:'a',group:'g',people:[]}]; insXDraw(); const h=$('insX').hidden; insFiles=[]; insXDraw(); return h})()"))
    print('errors', errs); b.close()
finally: srv.kill()
