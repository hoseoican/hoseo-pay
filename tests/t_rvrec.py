"""처리 현황 기록만 있는 달: 내역 검토에 머묾. 보험료 집계는 기록 청구액으로 계산 + 「수업 목록이 없습니다」 알림 + 기록 보험료와 다른 강사 표시, 다른 탭은 안내, 버튼으로만 처리 현황"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target
from playwright.sync_api import sync_playwright
srv = start(target(), 8784)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1500, 'height': 1000}); route(ctx); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8784/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ setMode('edit'); render(); await new Promise(r=>setTimeout(r,300));
      const w=wsetNow(); w.name='시험기안'; work.proj=w.name; work.mainLabel='주강사'; work.roster=[{name:'김가',jumin:'9001011234567'}];
      work.lessons={'2026-12':[{name:'김가',school:'가초',program:'코딩',dates:'2, 9',time:'13:50~14:50',amt:'40,000',per:'1'}]};
      work.ym='2026-12'; saveWork();
      const H=await histLoad();
      H.groups[histKey(biz,'lec','2026-11')]={biz,part:'lec',ym:'2026-11',files:[],specs:{'시험기안':{at:'x',rows:[
        {name:'갑',amt:400000,it:32000,lt:3200,ins1:1700,ins2:0,net:363100,paid:false},
        {name:'을',amt:240000,it:19200,lt:1920,ins1:630,ins2:0,net:218250,paid:false}]}}};
      await histSave(); render(); }"""); pg.wait_for_timeout(400)
    pg.click('#navReview'); pg.wait_for_timeout(500); pg.click('#revFlow [data-rev="ins"]'); pg.wait_for_timeout(600)
    pg.click('#rvMonths [data-rvm="2026-11"]'); pg.wait_for_timeout(800)
    print('stays in ins:', pg.evaluate("mode"), '| strip cur:', pg.evaluate("document.querySelector('#rvMonths .tl-cur').dataset.rvm"))
    print('alarm:', pg.is_visible('.rv-rec'), '|', pg.inner_text('.rv-rec b'), '| diff:', pg.inner_text('.rv-rec em') if pg.query_selector('.rv-rec em') else '')
    t = pg.inner_text('#paper')
    print('rows:', pg.evaluate("document.querySelectorAll('#paper table.m-ins tbody tr').length"), '| 갑 1,060 vs 기록 1,700 warn:', '기록 산재 1,700' in t and '계산 산재 1,060' in t, '| 을 no warn:', t.count('기록 산재') == 1)
    print('msg:', pg.inner_text('#msg')[:40])
    g = pg.evaluate("getInsGroups()"); print('export groups src:', g['src'], len(g['groups'][0]['people']))
    # 다른 탭: 안내
    pg.click('#revFlow [data-rev="info"]'); pg.wait_for_timeout(600)
    print('info tab:', pg.evaluate("mode"), '|', pg.inner_text('.rv-rec span')[:40])
    pg.click('[data-rvact="ins"]'); pg.wait_for_timeout(600); print('→ ins button:', pg.evaluate("mode"), pg.is_visible('.rv-rec'))
    # 원래 달로
    pg.click('#rvMonths [data-rvm="2026-12"]'); pg.wait_for_timeout(700)
    print('back to 12월:', pg.evaluate("rvRecOn()"), pg.is_visible('.rv-rec'), pg.evaluate("document.querySelector('#rvMonths .tl-cur').dataset.rvm"))
    # 처리 현황 버튼
    pg.click('#rvMonths [data-rvm="2026-11"]'); pg.wait_for_timeout(700); pg.click('[data-rvact="stat"]'); pg.wait_for_timeout(700)
    print('stat button:', pg.evaluate("[mode, STAT.ym, RV.rec]"))
    print('errors', errs); b.close()
finally: srv.kill()
