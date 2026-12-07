import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv=start(target(), 8779)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1500,'height':1000}); route(ctx); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8779/index.html'); pg.wait_for_timeout(1500)
    menu=lambda: pg.evaluate("[...document.querySelectorAll('#modes label')].filter(l=>!l.hidden&&l.offsetParent).map(l=>(l.classList.contains('on')?'*':'')+l.innerText.trim())")
    flow=lambda: pg.evaluate("document.getElementById('revFlow').hidden ? '(숨김)' : [...document.querySelectorAll('#revFlow button')].map(b=>(b.classList.contains('on')?'*':'')+b.innerText.replace(/\\n/g,' ')).join(' / ')")
    print('메뉴:', menu())
    pg.click('#navPay'); pg.wait_for_timeout(500)
    print('지급 청구:', pg.evaluate("mode"), '|', flow(), '| 제목:', pg.inner_text('#phName'))
    pg.click('#revFlow [data-rev="app"]'); pg.wait_for_timeout(500)
    print('증빙:', pg.evaluate("mode"), '|', flow(), '| 메뉴 on:', [m for m in menu() if m.startswith('*')])
    pg.click('#navReview'); pg.wait_for_timeout(400); pg.click('#navPay'); pg.wait_for_timeout(400)
    print('다시 지급 청구 → 마지막 단계:', pg.evaluate("mode"))
    # 저장 표시: 지금 기안·달에 파일 기록
    pg.evaluate("""async()=>{ const H=await histLoad(); const part=histPart(), gk=histGian(part), ym=histYM(); const k=histKey(biz,part,ym); H.groups[k]=H.groups[k]||{biz,part,ym,specs:{},files:[]}; H.groups[k].files.push({id:'z',kind:'인력 등록',name:'인력등록.xlsx',gian:gk,at:new Date().toISOString(),size:1}); await histSave(); revFlow(); }""")
    pg.wait_for_timeout(300); print('저장 표시:', flow())
    pg.evaluate("setAppPart('fee')"); pg.wait_for_timeout(500)
    print('자문료 메뉴:', menu(), '|', flow())
    pg.evaluate("setAppPart('lec')"); pg.wait_for_timeout(300)
    pg.click('#navReview'); pg.wait_for_timeout(400); print('내역 검토 막대:', flow()[:60])
    print('errors', errs); b.close()
finally: srv.kill()
