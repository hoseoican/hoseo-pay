"""보험료 규칙: 보험료 집계는 합친 금액으로 계산 후 원단위 절삭(이름 아래 기안별 금액), 처리 현황 명세는 기안별 계산 + 「합산 ○○」 표시(지출 완료 줄은 기록 그대로)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target
from playwright.sync_api import sync_playwright
srv = start(target(), 8782)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1500, 'height': 1000}); route(ctx); pg = ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8782/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("$('rate').value = 19.3")
    A = "{name:'가', amt:640000, from:['집합','아산'], parts:[{g:'집합',amt:400000,self:true},{g:'아산',amt:240000}]}"
    B = "{name:'나', amt:1100000, from:['집합','아산'], parts:[{g:'집합',amt:500000,self:true},{g:'아산',amt:600000}]}"
    C = "{name:'다', amt:300000, from:['집합']}"
    r = pg.evaluate(f"(()=>{{const a=insOf({A}), b=insOf({B}); return [a.i, a.parts.map(x=>x.c.i).join('+'), b.g]}})()")
    print('집계 가: 합산 후 절삭', r[0], '| 기안별', r[1], '| 나 고용(합산):', r[2])
    pg.evaluate(f"setMode('ins'); renderIns([{{name:'집합', people:[{A},{B},{C}]}}])")
    t = pg.inner_text('#paper')
    print('brk:', '이 기안 400,000 (산재 1,060)\n+ 아산 240,000 (산재 630)\n→ 합산 후 절삭 산재 1,700' in t, '| no warn:', '합산하면 고용보험' not in t)
    print('row 가:', pg.evaluate("document.querySelector('#paper table.m-ins tbody tr').children[7].innerText"))
    x = pg.evaluate(f"""(()=>{{const w=new ExcelJS.Workbook(); const ws=fillInsSheet(w,[{{name:'집합', people:[{A},{B},{C}]}}]);
      const v=k=>ws.getCell(k).value; return [v('I10').result, v('I10').formula, v('G11').result, v('I13').result]}})()""")
    print('excel 가 I:', x[0], x[1], '| 나 G:', x[2], '| 합계 I:', x[3])
    bi = pg.evaluate("""(()=>{insFiles=[{fname:'a.xlsx',group:'A',people:[{name:'가',amt:400000}]},{fname:'b.xlsx',group:'B',people:[{name:'가',amt:240000}]}];
      const g=buildIns(); const p=g[0].people[0]; const r=[p.amt, p.parts.length, insOf(p).i]; insFiles=[]; return r})()""")
    print('취합:', bi)
    # 처리 현황 명세: 기안별 + 합산 표시
    pg.evaluate("""async()=>{const H=await histLoad();
      H.groups[histKey(biz,'lec','2026-11')]={biz,part:'lec',ym:'2026-11',files:[],specs:{
        '집합':{at:'x',src:'ledger',file:'t.xlsx',rows:[{name:'가',amt:400000,it:32000,lt:3200,ins1:1700,ins2:0,net:363100,paid:false},{name:'라',amt:300000,it:24000,lt:2400,ins1:790,ins2:0,net:272810,paid:false}]},
        '아산':{at:'x',rows:[{name:'가',amt:240000,it:19200,lt:1920,ins1:630,ins2:0,net:218250,paid:true,payDate:'2026-12-01'}]}}};
      await histSave(); STAT.ym='2026-11'; STAT.openG.add('집합'); STAT.openG.add('아산'); setMode('stat'); render();}""")
    pg.wait_for_timeout(800)
    v = pg.evaluate("""(()=>{const g=HIST.groups[histKey(biz,'lec','2026-11')];
      const a=specView(g,'집합',g.specs['집합']).rows, s=specView(g,'아산',g.specs['아산']).rows;
      return [a[0].ins1, a[0].net, a[0].mix.i, a[1].mix===undefined, a[1].ins1, s[0].ins1, !!s[0].mix, g.specs['집합'].rows[0].ins1]})()""")
    print('명세 집합 가:', v[0], v[1], '합산', v[2], '| 라 그대로:', v[3], v[4], '| 아산 지출 완료 기록 그대로:', v[5], v[6], '| 저장값 그대로:', v[7])
    marks = pg.evaluate("[...document.querySelectorAll('.st-mix')].map(e=>e.innerText+' | '+e.title)")
    print('화면 표시:', len(marks), marks[0][:110] if marks else '')
    print('errors', errs); b.close()
finally: srv.kill()
