import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv=start(target(), 8789)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1600,'height':1000}); route(ctx); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8789/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ setMode('edit'); render(); await new Promise(r=>setTimeout(r,300));
      work.roster=[{name:'김가',jumin:'9001011234567',tel:'010',bank:'국민',acct:'1',addr:'천안'},{name:'이나',jumin:'9002022234567',tel:'010',bank:'국민',acct:'2',addr:'아산'},{name:'박다',jumin:'',tel:'',bank:'',acct:'',addr:''}];
      work.lessons={'2026-06':[{name:'김가',school:'가초',program:'코딩',dates:'2, 9',time:'13:50~14:50',amt:'40,000',per:'1'},{name:'이나',school:'나초',program:'미술',dates:'3',time:'13:50~14:50',amt:'40,000',per:'1'}]};
      work.ym='2026-06'; editView='ros'; saveWork(); render();
      aisw.apps.push({biz:'nb',id:'o1',name:'박다',jumin:'8803031234567',org:'○○대학교',tel:'010-3',addr:'세종',bank:'신한',acct:'3',ym:'2026-06',fee:false,amt:1,notes:[]}); }""")
    pg.wait_for_timeout(500)
    print('머리글:', pg.evaluate("[...document.querySelectorAll('#rosCur thead th')].map(t=>t.innerText).join('|')"))
    print('소속 칸:', pg.evaluate("[...document.querySelectorAll('#rosCur input[data-f=\"org\"]')].map(i=>JSON.stringify(i.value))"))
    pg.fill('#rosCur tbody tr:nth-child(2) input[data-f="org"]', '○○초등학교'); pg.dispatch_event('#rosCur tbody tr:nth-child(2) input[data-f="org"]','input'); pg.wait_for_timeout(300)
    print('입력 저장:', pg.evaluate("work.roster.map(r=>r.name+':'+(r.org||''))"))
    pg.click('[data-act="rosFill"]'); pg.wait_for_timeout(1000); print('채우기 창:', pg.inner_text('#tmDlg .rf-l').split('\n')[1]); pg.click('#tmOk'); pg.wait_for_timeout(500)
    print('채운 뒤:', pg.evaluate("work.roster.map(r=>r.name+':'+(r.org||'')+':'+(r.jumin||''))"))
    pg.click('[data-rosv="all"]'); pg.wait_for_timeout(400)
    print('전체 명부:', pg.evaluate("[...document.querySelectorAll('.ra-t tr')].map(r=>[...r.cells].slice(0,4).map(c=>c.innerText).join('|'))"))
    # 증빙
    pg.click('#navPay'); pg.wait_for_timeout(500); pg.click('#revFlow [data-rev="app"]'); pg.wait_for_timeout(800)
    print('증빙 소속:', pg.evaluate("buildAppRows().rows.map(r=>dn(r.name)+':'+r.org)"))
    pg.evaluate("appOrgMemo['김가']='직접 고친 소속'; render()"); pg.wait_for_timeout(300)
    print('직접 고친 값 우선:', pg.evaluate("buildAppRows().rows.map(r=>dn(r.name)+':'+r.org)"))
    print('errors', errs); b.close()
finally: srv.kill()
