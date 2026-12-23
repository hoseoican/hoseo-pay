import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv=start(target(), 8774)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1500,'height':900}); route(ctx); pg=ctx.new_page(); errs=[]; dl=[]
    pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dl.append(d.message.replace('\n',' / ')[:90]), d.accept()))
    pg.goto('http://localhost:8774/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ const H=await histLoad(); const row=(n,paid)=>({name:n,jumin:'900101',kind:'주강사',prog:'코딩',place:'1학기',payDate:paid?'2026-07-23':'',paid,amt:320000,it:25600,lt:2560,ins1:0,ins2:0,net:291840});
      H.groups['nb|lec|2026-07']={biz:'nb',part:'lec',ym:'2026-07',files:[{id:'f1',kind:'강사 인적사항',name:'천안월봉_전체.xlsx',at:'2026-07-20T01:00:00Z',size:10,gian:'천안월봉'}],
        specs:{'1학기':{src:'ledger',file:'x.xlsx',at:'2026-07-25',rows:[row('김가',true),row('이나',true)]},
               '여름방학':{src:'ledger',file:'x.xlsx',at:'2026-07-25',rows:[row('박다',true),row('최라',false)]},
               '천안월봉':{at:'2026-07-20',rows:[row('정마',false)]},
               '1학기 수기':{from:'manual',at:'2026-07-20',rows:[row('한바',true),row('오사',true)]}}};
      await histSave(); STAT.ym='2026-07'; setMode('stat'); render(); }""")
    pg.wait_for_timeout(1200)
    tbl=lambda: pg.evaluate("[...document.querySelectorAll('.st-grid tbody tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()).join(' | '))")
    for r in tbl(): print(' ', r)
    # 천안월봉 취득신고(–) 눌러 완료 표시
    pg.hover('.st-grid tbody tr:has-text("천안월봉") td:has(button[data-ds="acq"])'); pg.wait_for_timeout(450)  # 「완료 표시」는 칸에 마우스를 올려야 보이고 눌림
    pg.click('.st-grid tbody tr:has-text("천안월봉") button[data-ds="acq"]'); pg.wait_for_timeout(700)
    print('확인창:', dl[-1]); print('메시지:', pg.inner_text('#msg'))
    print('  ', [r for r in tbl() if '천안월봉' in r][0])
    print('저장값:', pg.evaluate("Object.keys(HIST.groups['nb|lec|2026-07'].done['천안월봉'])"))
    # 새로 고침 후 유지
    pg.reload(); pg.wait_for_timeout(1500); pg.evaluate("STAT.ym='2026-07'; setMode('stat'); render()"); pg.wait_for_timeout(1000)
    print('새로 고침 후:', [r for r in tbl() if '천안월봉' in r][0])
    # 지우기
    pg.click('.st-grid tbody tr:has-text("천안월봉") button[data-ds="acq"]'); pg.wait_for_timeout(700)
    print('확인창:', dl[-1]); print('지운 뒤:', [r for r in tbl() if '천안월봉' in r][0], '| done:', pg.evaluate("HIST.groups['nb|lec|2026-07'].done"))
    pg.locator('.st-grid').screenshot(path=os.path.join(OUT, 'done.png'))
    print('errors', errs); b.close()
finally: srv.kill()
