"""보험료 집계 「이 달 전체 기안」 보기: 같은 달 모든 기안(수기·처리 현황 기록)을 기안 이름 순 묶음으로, 여러 기안 강사는 한 줄로 합산 후 절삭,
보험료 제외 기안은 빠짐, 통합 저장용(getInsGroups)은 이 기안만, 산출서 파일 이름, 개인별 현황표의 운영기안·구분·역할·번호"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT
from playwright.sync_api import sync_playwright
srv = start(target(), 8788)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1500, 'height': 1100}, accept_downloads=True); route(ctx); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8788/index.html'); pg.wait_for_timeout(1500)
    # 지금 기안 「나 집합형」(김가 주 · 박나 보조) / 다른 수기 기안 「가 초등학교 2학기」(김가 주 · 이다 보조) / 기록만 「다 천안월봉」(최라 보조강사) / 보험료 제외 기안 「라 제외」
    pg.evaluate("""async()=>{ localStorage.removeItem('insView'); localStorage.removeItem('insPs'); setMode('edit'); render(); await new Promise(r=>setTimeout(r,300));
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
    one = pg.evaluate("insGroupsNow().map(g=>g.name+':'+g.people.map(p=>p.name+p.amt).join(','))")
    print('이 기안만:', one, '| 보기 줄:', pg.is_visible('#insViewRow'), pg.is_checked('[name=insView][value=one]'), '| 합산 패널:', pg.is_visible('#insX'))
    pg.check('[name=insView][value=all]'); pg.wait_for_timeout(1200)
    g = pg.evaluate("insGroupsNow().map(g=>g.name+': '+g.people.map(p=>p.name+' '+p.amt+(p.parts.length>1?'('+p.parts.map(x=>x.g.slice(0,1)+x.amt).join('+')+')':'')).join(', '))")
    for x in g: print('  전체', x)
    t = pg.inner_text('#paper'); m = pg.inner_text('#msg')
    print('화면: 행', pg.evaluate("document.querySelectorAll('#paper table.m-ins tbody tr:not(.sum)').length"), '| 김가 한 줄·합산 표시:', t.count('김가') == 1 and '합산 후 절삭' in t, '| 제외 기안 없음:', '정마' not in t, '| 합산 패널 숨김:', not pg.is_visible('#insX'))
    print('상태 줄:', m[:52])
    kim = pg.evaluate("(()=>{const p=insGroupsNow().flatMap(g=>g.people).find(p=>p.name==='김가'); const c=insOf(p); return [p.amt,c.i,insCalc(p.amt).i,p.from.join('+')]})()")
    print('김가 합산:', kim, '| 통합 저장용은 이 기안만:', pg.evaluate("getInsGroups().groups.map(g=>g.people.length).join()"), '| 기억:', pg.evaluate("localStorage.getItem('insView')"))
    pg.screenshot(path=os.path.join(OUT, 'insall.png'), full_page=True)
    with pg.expect_download() as d: pg.click('#btnIns')
    print('산출서 파일:', d.value.suggested_filename)
    rows = pg.evaluate("insPsPeople(insGroupsNow(), {ym:'11월', gian:{}, org:{}, mask:false, note:''}).map(P=>[P.no,P.name,P.org,P.role,P.jumin||P.why,P.gian,P.lines.map(L=>L.amt).join('/')].join('|'))")
    for r in rows: print('  현황표', r)
    pg.click('#btnInsPs'); pg.wait_for_timeout(300)
    print('확인 창:', pg.inner_text('#tmDlg h3'), '|', pg.evaluate("[...document.querySelectorAll('#tmDlg [data-ipg]')].map((e,i)=>e.value+'='+document.querySelectorAll('#tmDlg [data-ipo]')[i].value).join(', ')"))
    with pg.expect_download() as d: pg.click('#tmOk')
    print('현황표 파일:', d.value.suggested_filename); pg.wait_for_timeout(300)
    # 이 기안만으로 되돌리면 예전 그대로
    pg.check('[name=insView][value=one]'); pg.wait_for_timeout(700)
    print('되돌림:', pg.evaluate("insGroupsNow().map(g=>g.people.length).join()") , '| 합산 패널:', pg.is_visible('#insX'), '| 취합 파일이 있으면 보기 줄 숨김:', pg.evaluate("(()=>{insFiles=[{fname:'a',group:'g',people:[]}]; insViewDraw(); const h=$('insViewRow').style.display==='none'; insFiles=[]; insViewDraw(); return h})()"))
    print('errors', errs); b.close()
finally: srv.kill()
