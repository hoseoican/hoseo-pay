import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
import openpyxl
srv=start(target(), 8786)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1500,'height':1000},accept_downloads=True); route(ctx); pg=ctx.new_page(); errs=[]; dl=[]
    pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dl.append(d.message.replace('\n',' / ')[:90]), d.accept()))
    pg.goto('http://localhost:8786/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ const H=await histLoad(); const row=(n,paid,d)=>({name:n,jumin:'900101',kind:'주강사',prog:'코딩',place:'',payDate:d,paid,amt:320000,it:25600,lt:2560,ins1:850,ins2:0,net:291000});
      H.groups['nb|lec|2026-11']={biz:'nb',part:'lec',ym:'2026-11',files:[],specs:{
        '2학기':{at:'2026-11-30',rows:[row('박다',true,'2026-11-20'),row('김가',false,''),row('이나',false,'')]},
        '천안월봉':{src:'ledger',file:'x',at:'2026-11-30',rows:[row('최라',false,'2026-12-01'),row('정마',false,'2026-12-01')]}}};
      await histSave(); STAT.ym='2026-11'; setMode('stat'); render(); }"""); pg.wait_for_timeout(1000)
    pay=lambda: pg.evaluate("[...document.querySelectorAll('.st-grid tbody tr')].map(r=>r.cells[0].innerText.trim().split('\\n')[0]+' → '+r.cells[r.cells.length-1].innerText.trim().replace(/\\n/g,' '))")
    cell=lambda: pg.evaluate("document.querySelector('[data-sm=\"2026-11\"] .tl-s').innerText")
    print('처음:', pay(), '| 11월 칸:', cell())
    pg.evaluate("STAT.openG.add('2학기'); render()"); pg.wait_for_timeout(500)
    pg.fill('input[data-bdate="2학기"]','2026-12-15'); pg.dispatch_event('input[data-bdate="2학기"]','change')
    pg.click('button[data-planall="2학기"]'); pg.wait_for_timeout(700)
    print('예정일 지정:', dl[-1]); print('  ', pay(), '| 11월 칸:', cell())
    print('  줄:', pg.evaluate("[...document.querySelectorAll('input[data-rowpay=\"2학기\"]')].map(c=>c.closest('td').innerText.trim())"))
    print('  날짜 칸 기본:', pg.evaluate("document.querySelector('input[data-bdate=\"2학기\"]').value"))
    # 한 명 체크 → 예정일로 지출
    pg.click('input[data-rowpay="2학기"][data-ri="1"]'); pg.wait_for_timeout(700)
    print('한 명 체크:', pg.evaluate("HIST.groups['nb|lec|2026-11'].specs['2학기'].rows.map(r=>[r.name,r.paid,r.payDate].join(':'))"), pay()[0])
    # 내보내기: 예정일 = 지출일자, FALSE
    with pg.expect_download() as d: pg.click('[data-specx]')
    f=os.path.join(OUT, 'plan.xlsx'); d.value.save_as(f); ws=openpyxl.load_workbook(f)['강사료_지차체']
    print('내보내기:', [(r[3].value if r[3].value else '', r[11].value) for r in ws.iter_rows(min_row=6) if r[6].value][:5])
    # 지우기
    pg.click('button[data-unplan="2학기"]'); pg.wait_for_timeout(700); print('예정일 지우기:', pay()[0])
    print('errors', errs); b.close()
finally: srv.kill()
