import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv=start(target(), 8776)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1500,'height':1000}); route(ctx); pg=ctx.new_page(); errs=[]; dl=[]
    pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dl.append(d.message[:70]), d.accept(d.default_value if d.type=='prompt' else None) if d.type!='prompt' else d.accept(NEW)))
    NEW='1학기(본원)'
    pg.goto('http://localhost:8776/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ setMode('edit'); await new Promise(r=>setTimeout(r,300));
      work.lessons['2026-06']=[{name:'김가',school:'가초',program:'코딩',dates:'2',time:'13:50~14:50',amt:'40,000',per:'1'}]; work.ym='2026-06'; saveWork();
      const old=wsetNow().name; window.__old=old;
      const H=await histLoad(); const row=(n,paid)=>({name:n,jumin:'900101',kind:'주강사',prog:'코딩',place:old,payDate:paid?'2026-06-20':'',paid,amt:320000,it:25600,lt:2560,ins1:850,ins2:0,net:291000});
      H.groups['nb|lec|2026-05']={biz:'nb',part:'lec',ym:'2026-05',files:[{id:'f1',kind:'강사 인적사항',name:'a.xlsx',at:'2026-05-20T01:00:00Z',size:1,gian:old}],specs:{[old]:{src:'ledger',file:'x',at:'2026-05-25',rows:[row('김가',true)]}},done:{[old]:{acq:'2026-05-21T00:00:00Z'}}};
      H.groups['nb|lec|2026-06']={biz:'nb',part:'lec',ym:'2026-06',files:[],specs:{[old]:{at:'2026-06-20',rows:[row('김가',false)]},'다른 기안':{at:'2026-06-20',rows:[row('이나',false)]}}};
      H.period={nb:{[old]:{from:'2026-03',to:'2026-07'}}}; await histSave(); render(); }""")
    pg.wait_for_timeout(600)
    old=pg.evaluate("window.__old"); print('예전 이름:', old)
    pg.evaluate("gianRename(wsetNow().name)"); pg.wait_for_timeout(900)
    print('메시지:', pg.inner_text('#msg'))
    print('수기 기안:', pg.evaluate("wsetNow().name"))
    print('기록:', pg.evaluate("Object.fromEntries(Object.entries(HIST.groups).map(([k,g])=>[k,{specs:Object.keys(g.specs),files:(g.files||[]).map(f=>f.gian),done:Object.keys(g.done||{})}]))"))
    print('기간/별칭:', pg.evaluate("[HIST.period, HIST.alias]"))
    pg.evaluate("STAT.ym='2026-05'; setMode('stat'); render()"); pg.wait_for_timeout(900)
    print('처리 현황 5월:', pg.evaluate("[...document.querySelectorAll('.st-grid tbody tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()).join(' | '))"))
    pg.evaluate("setMode('edit'); render()"); pg.wait_for_timeout(500)
    print("화면:", pg.evaluate("[mode, typeof editView!=\"undefined\"?editView:\"-\", !!document.querySelector(\"#edMonths .tl-strip\"), (document.querySelector(\"#tlBox\")||{}).innerText?.slice(0,80)]"))
    print("타임라인 칸:", pg.evaluate("[...document.querySelectorAll(\"#edMonths .tl-c\")].map(c=>c.innerText.replace(/\\n/g,\" \"))"))
    print('errors', errs); b.close()
finally: srv.kill()
