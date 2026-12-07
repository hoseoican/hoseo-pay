import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv=start(target(), 8771)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(); route(ctx); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8771/index.html'); pg.wait_for_timeout(1200)
    r=pg.evaluate("""async()=>{
      const out={ver:APP_VERSION};
      biz='aisw'; out.aiswInfo=hwTplInfoText().replace(/<[^>]+>/g,''); out.aiswTpl=!!curHwpTpl();
      biz='nb'; out.nbInfo=hwTplInfoText().replace(/<[^>]+>/g,'');
      const P=await hwTplPack(builtinHwpTpl('aisw').buf);
      const strip=x=>x.replace(/<[^>]+>/g,'¦').replace(/¦+/g,'¦');
      const g=v=>{const m=strip((r0=>typeof r0==='string'?r0:r0.xml)(hwFillSection(P.secXml[0], {name:'홍길동',...v}))).match(/내 용¦(.*?)¦산출근거/); return m&&m[1];};
      out.nb=g({role:'보조강사',program:'로봇 코딩'});
      out.aiswManual=g({role:'주강사',program:'엔트리 코딩',bizTag:'디지털새싹'});
      out.aiswManual2=g({bizTag:'디지털새싹',roleLines:[{role:'주강사',when:'1, 8일(목)',programs:'과학'},{role:'보조강사',when:'2일(금)',programs:'미술'}]});
      out.aiswApp=g({content:'2026년 디지털새싹 SW·AI 캠프\\n[엔트리 코딩]',role:'주강사',program:'엔트리 코딩',asIs:true,bizTag:'디지털새싹'});
      out.aiswAppEmpty=g({content:'',role:'주강사',asIs:true,bizTag:'디지털새싹'});
      // hwOutValues 표시
      biz='aisw'; const base={name:'홍길동',jumin:'9001011234567',amt:100000,bank:'국민은행',acct:'1',content:'적힌 내용'};
      const v1=hwOutValues({...base,src:{}}), v2=hwOutValues({...base});
      out.vals=[v1.asIs,v1.bizTag,v1.content,v2.asIs,v2.bizTag];
      biz='nb'; const v3=hwOutValues({...base,src:{}}); out.nbVals=[v3.asIs,v3.bizTag];
      return out;}""")
    for k,v in r.items(): print(k,':',v)
    print('errors',errs); b.close()
finally: srv.kill()
