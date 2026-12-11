"""보험료 집계 「다른 기안 강사료 합산」: 겹치는 강사가 없는 기안도 고를 수 있음(기안별 묶음으로 함께), 일부 선택은 이 기안이 맨 앞,
모두 선택 = 이 달 전체 기안(기안 이름 순 묶음), 여러 기안 강사는 한 줄로 합산 후 절삭, 보험료 제외 기안은 빠짐,
통합 저장용(getInsGroups)은 이 기안만, 산출서 파일 이름, 개인별 현황표의 운영기안·구분·역할·번호, 모두 해제 이중 확인"""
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
    pg.evaluate("""async()=>{ localStorage.removeItem('insXSel'); insXSel={}; localStorage.removeItem('insPs'); setMode('edit'); render(); await new Promise(r=>setTimeout(r,300));
      const L=(n,s,d)=>({name:n,school:'가',program:'코딩',dates:d,time:'13:00~15:00',amt:'40,000',per:'2',...(s?{sName:s,sAmt:'20,000'}:{})});
      const w=wsetNow(); w.name='나 집합형'; work.proj=w.name; work.mainLabel='주강사';
      work.roster=[{name:'김가',jumin:'9001011234567'},{name:'박나',jumin:'8505052345678'}]; work.lessons={'2026-11':[L('김가','박나','2, 9, 16, 23, 30')]}; work.ym='2026-11'; saveWork();
      const w2=wsNewWork('가 초등학교 2학기',[{name:'김가',jumin:'9001011234567'},{name:'이다',jumin:'9303032456789'}]); w2.ym='2026-11'; w2.lessons={'2026-11':[L('김가','이다','3, 10, 17')]};
      wsets.list.push({id:'wT2',biz,name:'가 초등학교 2학기',work:w2,state:null,at:'x'});
      const H=await histLoad();
      H.groups[histKey(biz,'lec','2026-11')]={biz,part:'lec',ym:'2026-11',files:[],noIns:{'라 제외':'x'},specs:{
        '다 천안월봉':{at:'x',rows:[{name:'최라',kind:'보조강사',amt:240000,ins1:630,ins2:0}]},
        '라 제외':{at:'x',rows:[{name:'정마',kind:'주강사',amt:400000,ins1:0,ins2:0}]}}};
      await histSave(); render(); }"""); pg.wait_for_timeout(400)
    pg.click('#navReview'); pg.wait_for_timeout(500); pg.click('#revFlow [data-rev="ins"]'); pg.wait_for_timeout(900)
    G = "insGroupsNow().map(g=>g.name+':'+g.people.map(p=>p.name+p.amt).join(','))"
    one = pg.evaluate(G)
    labels = pg.evaluate("[...document.querySelectorAll('#insX label')].map(l=>l.innerText.replace(/\\s+/g,' ')+(l.querySelector('input').disabled?' [막힘]':''))")
    print('이 기안만:', one, '| 보기 줄 없음:', pg.query_selector('#insViewRow') is None, '| 합산 패널:', pg.is_visible('#insX'))
    for l in labels: print('  목록', l)
    # 겹치는 강사가 없는 「다 천안월봉」만 고름 → 이 기안이 맨 앞, 천안월봉 묶음이 뒤에
    pg.check('#insX [data-ix="다 천안월봉"]'); pg.wait_for_timeout(600)
    print('일부 선택:', pg.evaluate(G), '| 상태:', pg.inner_text('#insX .ix-h')[:40].replace('\n',' '), '| 그룹명 칸:', pg.is_visible('#gSingle'))
    print('  통합 저장용:', pg.evaluate("getInsGroups().groups.map(g=>g.name+':'+g.people.map(p=>p.name+p.amt).join(','))"))
    pg.click('#insX [data-ixall="1"]'); pg.wait_for_timeout(900)
    g = pg.evaluate("insGroupsNow().map(g=>g.name+': '+g.people.map(p=>p.name+' '+p.amt+(p.parts.length>1?'('+p.parts.map(x=>x.g.slice(0,1)+x.amt).join('+')+')':'')).join(', '))")
    for x in g: print('  전체', x)
    t = pg.inner_text('#paper'); m = pg.inner_text('#msg')
    print('화면: 행', pg.evaluate("document.querySelectorAll('#paper table.m-ins tbody tr:not(.sum)').length"), '| 김가 한 줄·합산 표시:', t.count('김가') == 1 and '합산 후 절삭' in t, '| 제외 기안 없음:', '정마' not in t, '| 합산 패널 그대로:', pg.is_visible('#insX'), '| 모두 선택 표시:', '이 달 전체 기안' in pg.inner_text('#insX'))
    print('상태 줄:', m[:52])
    kim = pg.evaluate("(()=>{const p=insGroupsNow().flatMap(g=>g.people).find(p=>p.name==='김가'); const c=insOf(p); return [p.amt,c.i,insCalc(p.amt).i,p.from.join('+')]})()")
    print('김가 합산:', kim, '| 통합 저장용은 이 기안만:', pg.evaluate("getInsGroups().groups.map(g=>g.people.length).join()"), '| 기억:', pg.evaluate("JSON.parse(localStorage.getItem('insXSel'))[insXKey()].length"))
    pg.screenshot(path=os.path.join(OUT, 'insall.png'), full_page=True)
    with pg.expect_download() as d: pg.click('#btnIns')
    print('산출서 파일:', d.value.suggested_filename)
    rows = pg.evaluate("insPsPeople(insGroupsNow(), {ym:'11월', gian:{}, org:{}, mask:false, note:''}).map(P=>[P.no,P.name,P.org,P.role,P.jumin||P.why,P.gian,P.lines.map(L=>L.amt).join('/')].join('|'))")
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
    print('되돌림:', pg.evaluate(G), '| 합산 패널:', pg.is_visible('#insX'), '| 취합 파일이 있으면 목록 숨김:', pg.evaluate("(()=>{insFiles=[{fname:'a',group:'g',people:[]}]; insXDraw(); const h=$('insX').hidden; insFiles=[]; insXDraw(); return h})()"))
    pg.screenshot(path=os.path.join(OUT, 'insx_panel.png'), clip={'x':0,'y':0,'width':1500,'height':700})
    print('errors', errs); b.close()
finally: srv.kill()
