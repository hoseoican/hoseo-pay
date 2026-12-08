"""보험료 합산: 여러 기안에 나온 강사는 보험료를 기안별 금액의 합으로(10원 버림 차이 없음), 합산하면 고용보험 기준이 달라지면 알림, 엑셀 수식도 같은 값"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target
from playwright.sync_api import sync_playwright
srv = start(target(), 8782)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(); route(ctx); pg = ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8782/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("$('rate').value = 19.3")
    A = "{name:'가', amt:640000, from:['집합','아산'], parts:[{g:'집합',amt:400000,self:true},{g:'아산',amt:240000}]}"
    B = "{name:'나', amt:1100000, from:['집합','아산'], parts:[{g:'집합',amt:500000,self:true},{g:'아산',amt:600000}]}"
    C = "{name:'다', amt:300000, from:['집합']}"
    r = pg.evaluate(f"(()=>{{const a=insOf({A}), b=insOf({B}), c=insOf({C}); return [a.i,a.g,a.gAll,b.i,b.g,b.gAll,c.i,insCalc(640000).i]}})()")
    print('가 산재 1060+630=1690 (합산 재계산이면', r[7], '):', r[0] == 1690, '| 고용', r[1], r[2])
    print('나 산재 1330+1590:', r[3] == 2920, '| 고용 기안별', r[4], '합산', r[5])
    print('다 단독 산재:', r[6])
    pg.evaluate(f"setMode('ins'); renderIns([{{name:'집합', people:[{A},{B},{C}]}}])")
    t = pg.inner_text('#paper'); m = pg.inner_text('#msg')
    print('brk:', '이 기안 400,000 (산재 1,060) + 아산 240,000 (산재 630)' in t, '| warn:', '합산하면 고용보험 10,640원 대상' in t, '| msg warn:', '고용보험 기준이 달라지는 강사 1명: 나' in m)
    print('row 가 산재(절삭):', pg.evaluate("document.querySelector('#paper table.m-ins tbody tr').children[7].innerText"))
    x = pg.evaluate(f"""(()=>{{const w=new ExcelJS.Workbook(); const ws=fillInsSheet(w,[{{name:'집합', people:[{A},{B},{C}]}}]);
      const v=k=>ws.getCell(k).value; return [v('I10').result, v('I10').formula, v('G11').result, v('I12').formula, v('I13').result]}})()""")
    print('excel 가 I:', x[0], '| formula per part:', x[1].count('ROUNDDOWN') == 2, '| 나 G:', x[2] or 0, '| 다 I formula:', x[3], '| 합계 I:', x[4])
    # 취합 파일 합산도 기안(파일)별
    bi = pg.evaluate("""(()=>{insFiles=[{fname:'a.xlsx',group:'A',people:[{name:'가',amt:400000}]},{fname:'b.xlsx',group:'B',people:[{name:'가',amt:240000}]}];
      const g=buildIns(); const p=g[0].people[0]; const r=[p.amt, p.parts.length, insOf(p).i]; insFiles=[]; return r})()""")
    print('취합:', bi)
    print('errors', errs); b.close()
finally: srv.kill()
