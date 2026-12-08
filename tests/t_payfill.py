"""대량청구 일괄등록 파일: 양식에서 수식이 빠진 2행 소득상세에도 같은 수식(IF(C2="","","76")), 양식(190행)보다 많은 행도 같은 열 수식, 3행·공유 수식 등 원래 수식과 입력 칸은 그대로"""
import sys, os, base64, zipfile, io, re; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target
from playwright.sync_api import sync_playwright
srv = start(target(), 8791)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(); route(ctx); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8791/index.html'); pg.wait_for_timeout(1500)
    b64 = pg.evaluate("""async()=>{
      const P=k=>({no:k, jumin:'9001011'+String(k).padStart(6,'0'), holder:'시험'+k, bank:{code:'004',name:'국민은행'}, bankSrc:'국민', acct:'123-456', amt:400000, ded1:1060, ded2:0, detail:'시험', fee:false});
      const out=await fillPayTemplate(payTpl.buf, Array.from({length:200},(_,i)=>P(i+1)));
      let s=''; const u=new Uint8Array(out); for(let i=0;i<u.length;i++) s+=String.fromCharCode(u[i]); return btoa(s);}""")
    s1 = zipfile.ZipFile(io.BytesIO(base64.b64decode(b64))).read('xl/worksheets/sheet1.xml').decode()
    def cell(ref):
      m = re.search(rf'<c r="{ref}"[^>]*?(?:/>|>(.*?)</c>)', s1, re.S)
      return (m.group(1) if m else '') or ''
    def f(ref):
      m = re.search(r'<f[^>]*>(.*?)</f>', cell(ref), re.S)
      return m.group(1) if m else ''
    def v(ref):
      m = re.search(r'<v>(.*?)</v>', cell(ref))
      return m.group(1) if m else ''
    print('L2:', f('L2'), '=', v('L2'))
    print('L3:', f('L3'), '=', v('L3'))
    print('L150 양식 공유 수식 그대로:', '<f t="shared"' in cell('L150'), '=', v('L150'))
    print('L201 (양식보다 많은 행):', f('L201'), '=', v('L201'), '| N201 row refs:', 'K201' in f('N201') and 'L201' in f('N201'), '=', v('N201'), '| D201:', f('D201'))
    print('inputs stay values (C2·H2·C201):', [('<f' not in cell(x)) and v(x) == '' and 'inlineStr' in s1.split(f'<c r="{x}"')[1][:60] for x in ('C2', 'H2', 'C201')])
    print('row 2 formulas only where template has them:', sorted(x for x in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' if '<f' in cell(x + '2')))
    print('errors', errs); b.close()
finally: srv.kill()
