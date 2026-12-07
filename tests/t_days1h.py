import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv=start(target(), 8782)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1500,'height':1000}); route(ctx); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console:'+m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None)   # 시험 환경은 인터넷이 막혀 글꼴 등 내려받기 실패는 뺌; pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8782/index.html'); pg.wait_for_timeout(1500)
    for ML in ['보조강사','주강사']:
      pg.evaluate("""async(ML)=>{ setMode('edit'); render(); await new Promise(r=>setTimeout(r,300));
        const w=wsetNow(); w.name='1학기'; work.proj='1학기'; work.mainLabel=ML;
        work.roster=[{name:'김가',jumin:'9001011234567'},{name:'이나',jumin:'9002022234567'}];
        work.lessons={}; for (const m of ['03','04','05','06']) work.lessons['2026-'+m]=[{name:'김가',school:'가초등학교',program:'코딩',dates:'2, 9',time:'13:50~14:50',amt:'40,000',per:'1'},{name:'이나',school:'나초등학교',program:'미술',dates:'3, 10',time:'13:50~14:50',amt:'40,000',per:'1'}];
        work.ym='2026-06'; saveWork(); render(); }""", ML)
      pg.wait_for_timeout(400); pg.click('#navReview'); pg.wait_for_timeout(600)
      pg.click('#revFlow [data-rev="days"]'); pg.wait_for_timeout(800)
      print(ML, '→', pg.evaluate("[mode, $('sheet').value, [...$('sheet').options].map(o=>o.value).join('/'), document.querySelectorAll('#paper table tbody tr').length, ($('msg').innerText||'').slice(0,90)]"))
      print('   표 앞부분:', pg.evaluate("(document.querySelector('#paper').innerText||'').replace(/\\s+/g,' ').slice(0,160)"))
    print('errors', errs[:5]); b.close()
finally: srv.kill()
