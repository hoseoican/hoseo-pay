import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv=start(target(), 8780)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1500,'height':1000}); route(ctx); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8780/index.html'); pg.wait_for_timeout(1500)
    YM=sys.argv[2] if len(sys.argv)>2 else '2026-07'; ML=sys.argv[3] if len(sys.argv)>3 else '보조강사'
    pg.evaluate("""async([YM,ML])=>{ setMode('edit'); render(); await new Promise(r=>setTimeout(r,300));
      const w=wsetNow(); w.name='1학기'; work.proj='1학기'; work.mainLabel=ML;
      work.roster=[{name:'김가',jumin:'9001011234567',tel:'010',bank:'국민',acct:'1',addr:'x'},{name:'이나',jumin:'9002022234567',tel:'010',bank:'국민',acct:'2',addr:'y'}];
      for (const m of ['03','04','05','06']) work.lessons['2026-'+m]=[{name:'김가',school:'가초등학교',program:'(3월)코딩',dates:'2, 9',time:'13:50~14:50',amt:'40,000',per:'1'},{name:'이나',school:'나초등학교',program:'미술',dates:'3, 10',time:'13:50~14:50',amt:'40,000',per:'1'}];
      work.ym=YM; saveWork(); render(); }""",[YM,ML])
    pg.wait_for_timeout(600)
    st=lambda: pg.evaluate("[mode, 'srcInternal='+srcInternal, 'wb='+!!wb, 'ym='+work.ym, 'gian='+gianCurName(), (document.getElementById('msg').innerText||'').slice(0,70), 'rows='+document.querySelectorAll('#paper table tbody tr').length, 'rv='+(document.getElementById('rvMonths').hidden?'숨김':document.querySelectorAll('#rvMonths .tl-c').length)]")
    pg.click('#navReview'); pg.wait_for_timeout(800); print('A 메뉴로 내역 검토:', st())
    pg.evaluate("gianOpenEntry('1학기')"); pg.wait_for_timeout(800); print('B 기안 상자에서 1학기:', st())
    pg.click('#navReg'); pg.wait_for_timeout(500); pg.evaluate("work.ym='2026-04'; saveWork(); render()"); pg.wait_for_timeout(300)
    pg.click('#navReview'); pg.wait_for_timeout(800); print('C 4월 보던 중 메뉴로:', st())
    print('errors', errs); b.close()
finally: srv.kill()
