import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv=start(target(), 8778)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1500,'height':1000}); route(ctx); pg=ctx.new_page(); errs=[]; dl=[]
    pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dl.append(d.message[:80]), d.accept()))
    pg.goto('http://localhost:8778/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ const H=await histLoad(); const row=(n,d)=>({name:n,jumin:'900101',kind:'주강사',prog:'코딩',place:'여름방학',payDate:d,paid:true,amt:320000,it:25600,lt:2560,ins1:850,ins2:0,net:291000});
      H.groups['nb|lec|2026-08']={biz:'nb',part:'lec',ym:'2026-08',files:[],specs:{'여름방학':{src:'ledger',file:'x',at:'2026-09-20',rows:[row('박다','2026-08-24'),row('최라','2026-08-24'),row('김가','2026-09-14')]},
        '짝수':{src:'ledger',file:'x',at:'2026-09-20',rows:[row('가','2026-08-10'),row('나','2026-08-20')]}}};
      await histSave(); STAT.ym='2026-08'; setMode('stat'); render(); }""")
    pg.wait_for_timeout(1000)
    pay=lambda: pg.evaluate("[...document.querySelectorAll('.st-grid tbody tr')].map(r=>r.cells[0].innerText.trim()+' → '+r.cells[r.cells.length-1].innerText.trim())")
    print('진행 지출:', pay())
    print('타임라인 8월:', pg.evaluate("document.querySelector('[data-sm=\"2026-08\"] .tl-s').innerText"))
    pg.evaluate("STAT.openG.add('여름방학'); render()"); pg.wait_for_timeout(600)
    print('선택 상자 수:', pg.evaluate("document.querySelectorAll('select[data-rowkind]').length"), pg.evaluate("[...document.querySelectorAll('select[data-rowkind]')].map(x=>x.value+'/'+x.closest('tr').innerText.split('\\t')[0])"))
    print('상자 위치:', pg.evaluate("[...document.querySelectorAll('select[data-rowkind]')].map(x=>x.dataset.rowkind+'#'+x.dataset.ri+' '+x.closest('tr').innerText.replace(/\\s+/g,' ').slice(0,60))"))
    pg.select_option('select[data-rowkind="여름방학"] >> nth=0', 'normal'); pg.wait_for_timeout(700)
    print('확인창:', dl[-1]); print('정상으로 바꾼 뒤:', pay()[0], '| payKind:', pg.evaluate("HIST.groups['nb|lec|2026-08'].specs['여름방학'].rows.map(r=>r.payKind||'')"))
    pg.select_option('select[data-rowkind="여름방학"] >> nth=0', 'repay'); pg.wait_for_timeout(700); print('다시 재지급:', pay()[0])
    print('errors', errs); b.close()
finally: srv.kill()
