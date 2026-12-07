"""예산 현황: 예산 없음 안내 → 예산 설정 → 지출 완료(지출 표시)·지출 예정(미지출 + 수기 입력 수업 + 추가 예정)·잔액 → 추가 예정 지우기 → 자문료는 외부인건비(국고)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT
from playwright.sync_api import sync_playwright
srv = start(target(), 8781)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1500, 'height': 1100}); route(ctx); pg = ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8781/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{const H=await histLoad();
      H.groups[histKey(biz,'lec','2026-09')]={biz,part:'lec',ym:'2026-09',files:[],specs:{'시험A':{at:'x',rows:[{name:'갑',amt:1000000,it:0,lt:0,ins1:0,ins2:0,net:1000000,paid:true,payDate:'2026-10-10'}]}}};
      H.groups[histKey(biz,'lec','2026-10')]={biz,part:'lec',ym:'2026-10',files:[],specs:{'시험B':{at:'x',rows:[{name:'을',amt:600000,it:0,lt:0,ins1:0,ins2:0,net:600000,paid:false}]}}};
      await histSave();
      work.lessons['2026-11']=[{name:'병',dates:'3,10',per:'2',amt:'40000'}]; saveWork();
      statYm='2026-10'; setMode('stat'); render();}""")
    pg.wait_for_timeout(800)
    print('none:', pg.is_visible('.bg-none'), '|', pg.inner_text('.bg-h .st-src'))
    les = pg.evaluate("lesTot(work.lessons['2026-11'])")
    pg.click('[data-bgset]'); pg.wait_for_timeout(200)
    pg.fill('#bgA', '5000000'); pg.click('#tmOk'); pg.wait_for_timeout(600)
    k = pg.inner_text('.bg-k').replace('\n', ' ')
    print('kpi:', k[:60])
    print('months:', pg.evaluate("[...document.querySelectorAll('[data-bgm]')].map(r=>r.dataset.bgm).join(',')"), '| collapsed:', '시험B' not in pg.inner_text('.bg-t'))
    pg.click('[data-bgm="2026-10"]'); pg.wait_for_timeout(400); pg.focus('[data-bgm="2026-11"]'); pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
    run10 = pg.inner_text('[data-bgm="2026-10"] .bg-run')
    print('done ok:', '1,000,000' in k, '| lessons in plan:', les > 0, '수업 입력' in pg.inner_text('.bg-t'), '| unpaid row:', '시험B' in pg.inner_text('.bg-t'), '| run 10월:', run10 == f'{5000000-1000000-600000:,}')
    pg.fill('#bgExN', '겨울방학 집합센터'); pg.select_option('#bgExM', '2027-01'); pg.fill('#bgExA', '800,000'); pg.click('[data-bgadd]'); pg.wait_for_timeout(600)
    plan = 600000 + les + 800000; left = 5000000 - 1000000 - plan
    k = pg.inner_text('.bg-k')
    pg.click('[data-bgm="2027-01"]'); pg.wait_for_timeout(400)
    print('plan ok:', f'{plan:,}' in k, '| left ok:', f'{abs(left):,}' in k, '| extra row:', '겨울방학 집합센터' in pg.inner_text('.bg-t'), '| sum run:', pg.inner_text('.bg-t tr.sum .bg-run') == f'{left:,}', '| head:', pg.inner_text('[data-bgm="2027-01"] td:first-child').strip())
    pg.locator('.bg-k').screenshot(path=os.path.join(OUT, 'budget_kpi.png')); pg.locator('.bg').screenshot(path=os.path.join(OUT, 'budget.png'))
    # 예산 바꾸기(확인 창) → 부족 표시
    pg.click('[data-bgset]'); pg.wait_for_timeout(200); pg.fill('#bgA', '2000000'); pg.click('#tmOk'); pg.wait_for_timeout(600)
    print('over:', pg.inner_text('.bg-k .neg small') if pg.query_selector('.bg-k .neg') else 'no')
    pg.click('[data-bgdel]'); pg.wait_for_timeout(600)
    print('extra deleted:', '겨울방학 집합센터' not in pg.inner_text('.bg-t'))
    print('saved:', pg.evaluate("async()=>{const H=await histLoad(); const B=H.budget[biz].lec[2026]; return [B.amt,B.label,B.from,B.to,B.extra.length].join('|')}"))
    pg.evaluate("setAppPart('fee'); setMode('stat'); render();"); pg.wait_for_timeout(600)
    print('fee:', pg.inner_text('.bg-h .st-src'))
    print('errors', errs); b.close()
finally: srv.kill()
