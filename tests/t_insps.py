"""보험료 집계 › 개인별 현황표 저장: 확인 창(묶음별 운영기안·구분, 번호 못 찾은 강사 알림) → 강사마다 PDF 한 장을 ZIP으로.
개인식별번호(명부·강사 정보)·역할(주강사/보조강사)·구분(초등학교/센터)·뒷자리 가림·고용보험 줄·취합 파일·설정 기억"""
import sys, os, io, re, zipfile, zlib; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT
from playwright.sync_api import sync_playwright
srv = start(target(), 8786)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1500, 'height': 1000}, accept_downloads=True); route(ctx); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8786/index.html'); pg.wait_for_timeout(1500)
    # 수기 기안: 김가(주강사, 번호 있음) · 박나(보조강사만, 번호 있음) · 이다(주강사, 번호 없음) · 최라(주강사, 월 보수 80만 원 이상 → 고용보험)
    pg.evaluate("""async()=>{ localStorage.removeItem('insPs'); setMode('edit'); render(); await new Promise(r=>setTimeout(r,300));
      const w=wsetNow(); w.name='시험 집합형'; work.proj=w.name; work.mainLabel='주강사';
      work.roster=[{name:'김가',jumin:'9001011234567'},{name:'박나',jumin:'8505052345678'},{name:'이다',jumin:''},{name:'최라',jumin:'7007071456789'}];
      work.lessons={'2026-11':[
        {name:'김가',school:'가센터',program:'코딩',dates:'2, 9',time:'13:00~15:00',amt:'40,000',per:'2',sName:'박나',sAmt:'20,000'},
        {name:'이다',school:'가센터',program:'미술',dates:'3',time:'13:00~15:00',amt:'40,000',per:'2'},
        {name:'최라',school:'가센터',program:'체육',dates:'1,2,3,4,5,8,9,10,11,12,15,16,17',time:'13:00~15:00',amt:'40,000',per:'2'}]};
      work.ym='2026-11'; saveWork(); render(); }"""); pg.wait_for_timeout(400)
    pg.click('#navReview'); pg.wait_for_timeout(500); pg.click('#revFlow [data-rev="ins"]'); pg.wait_for_timeout(700)
    print('button:', pg.is_visible('#btnInsPs'), '| hidden elsewhere:', pg.evaluate("(()=>{modeChrome('info'); const h=$('btnInsPs').hidden; modeChrome('ins'); return h})()"))
    rows = pg.evaluate("insPsPeople(insGroupsNow(), {ym:'11월', gian:{}, org:{}, mask:false, note:''}).map(P=>[P.no,P.name,P.org,P.role,P.jumin,P.why,P.gian,P.lines.map(L=>L.kind.slice(0,2)+L.amt).join('/')].join('|'))")
    for r in rows: print(' ', r)
    pg.click('#btnInsPs'); pg.wait_for_timeout(300)
    print('dialog:', pg.inner_text('#tmDlg h3'), '| bundle:', pg.inner_text('#tmDlg .ip-t tbody td'), '| name default = 기안:', pg.input_value('#tmDlg [data-ipg]'), '| org default:', pg.input_value('#tmDlg [data-ipo]'))
    print('miss:', pg.inner_text('#tmDlg .ip-miss')[:60])
    pg.fill('#tmDlg [data-ipg]', '초등학교 2학기'); print('org follows name:', pg.input_value('#tmDlg [data-ipo]'))
    pg.fill('#tmDlg [data-ipg]', '집합형돌봄'); pg.check('#tmDlg [name=ipMask][value="1"]'); pg.fill('#ipNote', '시험')
    with pg.expect_download() as d: pg.click('#tmOk')
    f = os.path.join(OUT, 'insps.zip'); d.value.save_as(f); pg.wait_for_timeout(300)
    z = zipfile.ZipFile(f); names = z.namelist()
    print('zip:', d.value.suggested_filename, '|', names)
    pdf = z.read(names[0]); open(os.path.join(OUT, 'insps_1.pdf'), 'wb').write(pdf); open(os.path.join(OUT, 'insps_4.pdf'), 'wb').write(z.read(names[3]))
    m = re.search(rb'/Width (\d+) /Height (\d+).*?/Filter /(\w+) /Length (\d+) >>\nstream\n', pdf, re.S)
    raw = zlib.decompress(pdf[m.end():m.end() + int(m.group(4))])
    print('pdf:', pdf[:8], '| image', m.group(1).decode(), 'x', m.group(2).decode(), m.group(3).decode(), '| pixels ok:', len(raw) == int(m.group(1)) * int(m.group(2)) * 3, '| size KB', len(pdf) // 1024, '| %%EOF:', pdf.rstrip().endswith(b'%%EOF'))
    print('dialog closed:', not pg.evaluate("$('tmDlg').open"), '| msg:', pg.inner_text('#msg')[:70])
    print('remembered:', pg.evaluate("localStorage.getItem('insPs')"), '| not in history:', pg.evaluate("async()=>{const H=await histLoad(); return Object.values(H.groups).every(g=>!(g.files||[]).some(x=>/현황표/.test(x.name||'')))}"))
    pg.click('#btnInsPs'); pg.wait_for_timeout(300)
    print('reopen:', pg.input_value('#tmDlg [data-ipg]'), pg.input_value('#tmDlg [data-ipo]'), pg.is_checked('#tmDlg [name=ipMask][value="1"]')); pg.click('#tmNo')
    # 가림 적용·비고
    print('masked:', pg.evaluate("insPsPeople(insGroupsNow(), {ym:'11월', gian:{'시험 집합형':'집합형돌봄'}, org:{}, mask:true, note:'시험'}).map(P=>P.jumin+' '+P.gian+' '+P.note)[0]"))
    # 취합 파일: 책의 강사 정보(번호)·수업 일수(역할), 두 묶음에 나온 사람은 운영기안을 함께
    r = pg.evaluate("""(()=>{ const mk=(rows)=>({jumin:new Map(rows.filter(x=>x[1]).map(x=>[x[0],x[1]])), main:new Set(rows.filter(x=>x[2]==='m').map(x=>x[0])), sub:new Set(rows.filter(x=>x[2]==='s').map(x=>x[0]))});
      insFiles=[{fname:'a.xlsx',group:'앵커_초등학교 2학기',people:[{name:'가나',amt:200000},{name:'다라',amt:120000}],extra:mk([['가나','9001011234567','m'],['다라','9202022345678','s']])},
                {fname:'b.xlsx',group:'앵커_집합',people:[{name:'가나',amt:240000}],extra:mk([['가나','9001011234567','m']])}];
      const g=buildIns(); const out=[insPsBundles(g).map(b=>b.name+':'+b.n).join(','), ...insPsPeople(g,{ym:'9월',gian:{'앵커_집합':'집합형돌봄'},org:{},mask:false,note:''}).map(P=>[P.name,P.org,P.role,P.jumin,P.gian,P.lines.map(L=>L.amt).join('/')].join('|'))];
      insFiles=[]; return out })()""")
    for x in r: print(' 취합', x)
    print('book extra:', pg.evaluate("""(()=>{const w=XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([[],['연번','강사명','연락처','주민번호','은행명','계좌번호','청구액'],['1','가나','','900101-1234567','','','100'],['합계']]), '강사 정보');
      XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([[],['연번','주강사','학교명','프로그램','일자','시간','금액','차수','총액','보조강사','일자','시간','금액','차수','총액'],['1','가나','가초','코딩','2','1','1','1','1','다라','2','1','1','1','1'],['합계']]), '월별 수업 일수');
      const e=insBookExtra(w); return [[...e.jumin].join(), [...e.main].join(), [...e.sub].join()].join(' | ')})()"""))
    # 처리 현황 기록만 있는 달: 그 달·기록의 역할, 번호는 명부에서
    r = pg.evaluate("""async()=>{ const H=await histLoad(), nm=gianCurName();
      H.groups[histKey(biz,'lec','2026-10')]={biz,part:'lec',ym:'2026-10',files:[],specs:{[nm]:{at:'x',rows:[{name:'박나',kind:'보조강사',amt:240000,ins1:630,ins2:0},{name:'김가',kind:'주강사',amt:400000,ins1:1060,ins2:0}]}}};
      await histSave(); RV.rec={key:`${biz}|${nm}`,name:nm,ym:'2026-10'};
      const out=[insPsYm().m, ...insPsPeople(insGroupsNow(),{ym:'10월',gian:{},org:{},mask:false,note:''}).map(P=>[P.name,P.role,P.jumin,P.gian,P.lines[0].amt].join('|'))]; RV.rec=null; return out }""")
    print('기록만 있는 달:', r)
    pg.click('#btnInsPs'); pg.wait_for_timeout(300); pg.locator('#tmDlg').screenshot(path=os.path.join(OUT, 'insps_dlg.png')); pg.click('#tmNo')
    print('errors', errs); b.close()
finally: srv.kill()
