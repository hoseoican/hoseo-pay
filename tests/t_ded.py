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
      await histSave(); STAT.ym='2026-06'; setMode('stat'); render(); }""")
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
    pg.reload(); pg.wait_for_timeout(1500); pg.evaluate("STAT.ym='2026-06'; setMode('stat'); render()"); pg.wait_for_timeout(800); pg.click('[data-kpi="ded"]'); pg.wait_for_timeout(300)
    print('새로 고침 후 보기:', pg.evaluate("STAT.dedView"))
    pg.click('[data-dedv="month"]'); pg.wait_for_timeout(300)
    BTN = "(()=>{ const b = document.querySelector('[data-specx]'); return [b.textContent, b.disabled]; })()"
    b0 = pg.evaluate(BTN); assert b0 == ['사용 현황표 엑셀 저장', False], b0
    with pg.expect_download() as d:
        pg.click('[data-specx]'); b1 = pg.evaluate(BTN); assert b1 == ['저장 중…', True], b1
    pg.wait_for_timeout(300); b2 = pg.evaluate(BTN); assert b2 == b0, b2
    assert d.value.suggested_filename.startswith('강사료_사용현황표_'), d.value.suggested_filename
    print('강사료 단추:', b0, b1, b2, d.value.suggested_filename)
    f=os.path.join(OUT, 'ded.xlsx'); d.value.save_as(f)
    wb=openpyxl.load_workbook(f); print('시트:', wb.sheetnames)
    for r in wb['공제 내역'].iter_rows(values_only=True):
      if any(v is not None for v in r): print('  ', r)
    print('메시지:', pg.inner_text('#msg'))
    pg.locator('.stat').screenshot(path=os.path.join(OUT, 'ded.png'))
    # 자문료: 이름은 그대로, 화면 명세와 같은 표
    pg.evaluate("""async()=>{ const H=await histLoad(); H.groups['nb|fee|2026-06']={biz:'nb',part:'fee',ym:'2026-06',files:[],specs:{'자문(가짜)':{at:'2026-07-01',rows:[{name:'홍길동',jumin:'900101',kind:'자문',prog:'',place:'',payDate:'',paid:false,amt:200000,it:16000,lt:1600,ins1:0,ins2:0,net:182400}]}}}; await histSave();
      const r=document.querySelector('#appPartSel input[value=fee]'); r.checked=true; r.dispatchEvent(new Event('change',{bubbles:true})); }"""); pg.wait_for_timeout(700)
    pg.evaluate("STAT.ym='2026-06'; render()"); pg.wait_for_timeout(400)
    assert pg.evaluate(BTN)[0] == '이 달 명세 엑셀 저장'
    with pg.expect_download() as d: pg.click('[data-specx]')
    d.value.save_as(f); wb=openpyxl.load_workbook(f); rw=[r for r in wb['지급 명세'].iter_rows(values_only=True)]
    print('자문료:', d.value.suggested_filename, wb.sheetnames, rw[0][0], rw[3]); assert wb.sheetnames == ['지급 명세','공제 내역'] and '자문료' in rw[0][0] and '홍길동' in rw[3] and 200000 in rw[3] and 182400 in rw[3]
    print('errors', errs); b.close()
finally: srv.kill()
