import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
import openpyxl
srv=start(target(), 8775)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1500,'height':1000},accept_downloads=True); route(ctx); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8775/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ const H=await histLoad();
      const row=(n,amt,ins1,ins2,paid)=>{const it=Math.floor(amt*0.4*0.2/10)*10, lt=Math.floor(it*0.1/10)*10; return {name:n,jumin:'900101',kind:'주강사',prog:'코딩',place:'',payDate:paid?'2026-06-20':'',paid,amt,it,lt,ins1,ins2,net:amt-it-lt-ins1-ins2};};
      H.groups['nb|lec|2026-06']={biz:'nb',part:'lec',ym:'2026-06',files:[],specs:{
        '1학기':{src:'ledger',file:'x.xlsx',at:'2026-07-25',rows:[row('김가',600000,1590,0,true),row('이나',600000,1590,0,true)]},
        '천안월봉':{src:'ledger',file:'x.xlsx',at:'2026-07-25',rows:[row('박다',1800000,4790,11070,true)]}}};
      H.groups['nb|lec|2026-07']={biz:'nb',part:'lec',ym:'2026-07',files:[],specs:{'1학기':{src:'ledger',file:'x.xlsx',at:'2026-07-25',rows:[row('김가',400000,1060,0,true)]}}};
      await histSave(); statYm='2026-06'; setMode('stat'); render(); }""")
    pg.wait_for_timeout(1200)
    print('KPI:', pg.inner_text('.st-kpi').replace('\n',' | '))
    print('처음 표:', pg.evaluate("document.querySelectorAll('table.st-ded').length"))
    pg.click('[data-kpi="ded"]'); pg.wait_for_timeout(400)
    print('공제 누름:', pg.inner_text('.st-dh').split('\n')[0], '| 강조:', pg.evaluate("[...document.querySelectorAll('table.st-ded thead .hl')].map(x=>x.innerText)"))
    pg.click('.st-kpi [data-kpi="amt"]'); pg.wait_for_timeout(400)
    print('청구액 누름:', pg.inner_text('.st-dh').split('\n')[0], '| 강조:', pg.evaluate("[...document.querySelectorAll('table.st-ded thead .hl')].map(x=>x.innerText)"))
    pg.click('.st-kpi [data-kpi="amt"]'); pg.wait_for_timeout(400); print('다시 누름 → 표:', pg.evaluate("document.querySelectorAll('table.st-ded').length"))
    pg.click('.st-kpi [data-kpi="net"]'); pg.wait_for_timeout(400); print('실지급액:', pg.inner_text('.st-dh').split('\n')[0], pg.evaluate("[...document.querySelectorAll('table.st-ded thead .hl')].map(x=>x.innerText)"))
    pg.click('[data-kpi=""]'); pg.wait_for_timeout(300); print('닫기 → 표:', pg.evaluate("document.querySelectorAll('table.st-ded').length"))
    pg.click('[data-kpi="ded"]'); pg.wait_for_timeout(300)
    tb=lambda: pg.evaluate("[...document.querySelectorAll('table.st-ded tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()).join(' | '))")
    for r in tb(): print('  ', r)
    pg.click('[data-dedv="year"]'); pg.wait_for_timeout(500)
    print('학년도:'); [print('  ', r) for r in tb()]
    pg.reload(); pg.wait_for_timeout(1500); pg.evaluate("statYm='2026-06'; setMode('stat'); render()"); pg.wait_for_timeout(800); pg.click('[data-kpi="ded"]'); pg.wait_for_timeout(300)
    print('새로 고침 후 보기:', pg.evaluate("statDedView"))
    pg.click('[data-dedv="month"]'); pg.wait_for_timeout(300)
    with pg.expect_download() as d: pg.click('[data-specx]')
    f=os.path.join(OUT, 'ded.xlsx'); d.value.save_as(f)
    wb=openpyxl.load_workbook(f); print('시트:', wb.sheetnames)
    for r in wb['공제 내역'].iter_rows(values_only=True):
      if any(v is not None for v in r): print('  ', r)
    print('메시지:', pg.inner_text('#msg'))
    pg.locator('.stat').screenshot(path=os.path.join(OUT, 'ded.png'))
    print('errors', errs); b.close()
finally: srv.kill()
