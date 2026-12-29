"""처리 현황 진행 표: 함께 지급된 줄만 남은 기안은 [예정일대로 지출 처리] 대신 「…과 함께 지출」, 지급한 기안에서 처리하면 같이 바뀜.
강사 1명 기안 · 「대량청구 안 함」으로 표시한 기안 · 모두 함께 지급된 기안은 지급 청구 세 단계에 [이어서 하기]가 없음(1명 기안은 칸에 올리면 [하기]). 가짜 자료"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target
from playwright.sync_api import sync_playwright
ST = "(async()=>{ const g=(await histLoad()).groups[histKey('nb','lec','2026-12')]; return Object.fromEntries(Object.entries(g.specs).map(([k,s])=>[k, s.rows.map(r=>r.name+(r.paid?' 지출':' 미지출')).join(', ')])); })()"
ROW = "(k)=>{ const tr=[...document.querySelectorAll('.st-grid tbody tr')].find(r=>r.cells[0].textContent.trim()===k); return [...tr.cells].slice(1).map(c=>c.innerText.replace(/\\s+/g,' ').trim()); }"
srv = start(target(), 8829)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1500, 'height': 1000}, locale='ko-KR'); route(ctx); pg = ctx.new_page(); errs = []; dl = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dl.append(d.message), d.accept()))
    pg.goto('http://localhost:8829/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ const H=await histLoad(); const row=(name,amt,x={})=>({name,amt,it:0,lt:0,ins1:0,ins2:0,ded:0,net:amt,paid:false,payDate:'2026-12-23',...x});
      H.groups[histKey('nb','lec','2026-12')]={files:[],specs:{
        '집합형':{rows:[row('김가상',400000,{jointPaid:{tot:640000,it:0,lt:0,ins1:0,ins2:0,parts:[{g:'본원',amt:240000,it:0,lt:0,ins1:0,ins2:0}]}}),row('박가상',100000)],at:Date.now()},
        '본원':{rows:[row('김가상',240000,{jointBy:'집합형'})],at:Date.now()},
        '한명':{rows:[row('최가상',50000,{payDate:''})],at:Date.now()},
        '여럿':{rows:[row('이가상',50000,{payDate:''}),row('홍길동',50000,{payDate:''})],at:Date.now()}}};
      await histSave(); setMode('stat'); STAT.ym='2026-12'; render(); }"""); pg.wait_for_timeout(800)
    r = {k: pg.evaluate(ROW, k) for k in ['본원', '집합형', '한명', '여럿']}; [print(k, v) for k, v in r.items()]
    steps = pg.evaluate("statSteps().map(s=>s[0])"); i = steps.index('pay')
    assert r['본원'][i:i+3] == ['함께 지급'] * 3 and r['본원'][-1] == '「집합형」과 함께 지출' and '이어서 하기' not in ' '.join(r['본원'][i:])
    assert all(x.startswith('해당 없음') for x in r['한명'][i:i+3]) and '이어서 하기' not in ' '.join(r['한명'][i:i+3]) and '이어서 하기' in ' '.join(r['한명'][:i])
    assert '하기' in r['여럿'][i] and '해당 없음' not in ' '.join(r['여럿']) and '예정일대로 지출 처리' in r['집합형'][-1]
    assert pg.evaluate("[...document.querySelectorAll('.st-grid [data-payplan]')].map(b=>b.dataset.payplan)") == ['집합형']
    assert pg.evaluate("document.querySelectorAll('.st-grid .st-todo .st-dc.no[data-do=app]').length") == 1   # 1명 기안: 지급신청서는 칸에 올려 [하기]
    # 여러 명이어도 「대량청구 안 함」으로 표시하면 세 칸이 해당 없음, 지우면 되돌아옴
    pg.evaluate("()=>[...document.querySelectorAll('.st-grid tbody tr')].find(r=>r.cells[0].textContent.trim()==='여럿').querySelector('.st-dc.skip').click()"); pg.wait_for_timeout(700)
    v = pg.evaluate(ROW, '여럿'); print('여럿(안 함):', v, '|', dl[-1][:40].replace('\n', ' '))
    assert all(x.startswith('해당 없음') and x.endswith('하기') for x in v[i:i+3]) and '이어서 하기' not in ' '.join(v[i:i+3]) and '대량청구 없이' in dl[-1]
    pg.evaluate("()=>[...document.querySelectorAll('.st-grid tbody tr')].find(r=>r.cells[0].textContent.trim()==='여럿').querySelector('.st-nab').click()"); pg.wait_for_timeout(700)
    assert '해당 없음' not in ' '.join(pg.evaluate(ROW, '여럿')) and not pg.evaluate("(async()=>!!((await histLoad()).groups[histKey('nb','lec','2026-12')].done||{})['여럿'])()")
    pg.click('.st-grid [data-payplan="집합형"]'); pg.wait_for_timeout(900)
    s = pg.evaluate(ST); print('집합형에서 처리:', s, '|', dl[-1].replace('\n', ' / ')[-60:])
    assert s['집합형'] == '김가상 지출, 박가상 지출' and s['본원'] == '김가상 지출' and '함께 지급한 「본원」 1명도 같이' in dl[-1] and '2명을 예정일대로' in pg.inner_text('#msg')
    assert pg.evaluate(ROW, '본원')[-1].startswith('지출')
    print('errors', errs); assert not errs; b.close()
finally: srv.kill()
