import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv=start(target(), 8770)
try:
  with sync_playwright() as p:
    b=p.chromium.launch()
    def page(ls=None):
      ctx=b.new_context(); route(ctx); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
      pg.goto('http://localhost:8770/index.html')
      if ls:
        for k,v in ls.items(): pg.evaluate("([k,v])=>localStorage.setItem(k,v)",[k,v])
        pg.reload()
      pg.wait_for_timeout(1200); return pg, errs
    pg,errs=page({'biz':'nb'})
    print('libs', pg.evaluate("[typeof XLSX,typeof ExcelJS,typeof JSZip, APP_VERSION]"))
    print('강사료 제목 기본:', pg.evaluate("(appPart='lec', bfText('appTitle'))"))
    print('자문료 제목 기본:', pg.evaluate("(appPart='fee', bfText('appTitle'))"))
    print('취득신고 제목:', pg.evaluate("(biz='nb', acqDefaults(), $('acqTitle').value)"))
    print('AISW 취득신고:', pg.evaluate("(biz='aisw', acqSig=null, acqDefaults(), $('acqTitle').value)"))
    r=pg.evaluate("""async()=>{ biz='nb'; const t=builtinHwpTpl('nb'); await hwTplCheck(t.buf); const P=await hwTplPack(t.buf);
      const strip=x=>x.replace(/<[^>]+>/g,'¦').replace(/¦+/g,'¦');
      const a=hwFillSection(P.secXml[0], {name:'홍길동', role:'보조강사', program:'로봇 코딩'});
      const b2=hwFillSection(P.secXml[0], {name:'홍길동', roleLines:[{role:'주강사',when:'1, 8일(목)',programs:'과학 탐구'},{role:'보조강사',when:'2, 9일(금)',programs:'미술'}]});
      const g=s=>{const x=typeof s==='string'?s:(s.xml||JSON.stringify(s)); const m=strip(x).match(/내 용¦([^¦]*¦[^¦]*¦[^¦]*¦[^¦]*)/); return m&&m[1];};
      return ['template ok', g(a), g(b2), strip(P.secXml[0]).includes('늘봄학교')];}""")
    print('한글 양식:', r)
    print('errors', errs)
    # 예전 기본 제목이 기억된 PC → 고친 값으로 보지 않음(묻지 않음) / 직접 고친 PC → 물어볼 것으로(자세한 것은 t_bizfield)
    pg,errs=page({'biz':'nb','appTitle':'(2차년도)앵커 초등돌봄·교육 고도화 방과후강사 인건비 지급 신청서','appFeeTitle':'(2차년도)앵커 초등돌봄·교육 고도화 자문료 지급 신청서'})
    s=pg.evaluate("[(appPart='lec',bfText('appTitle')),(appPart='fee',bfText('appTitle')), bfPendList().length, $('bfDlg').open, localStorage.getItem('appTitle')]"); print('예전 기본 기억 →', s)
    assert s[2] == 0 and not s[3] and s[4] is None and '늘봄학교' in s[0]
    pg,errs=page({'biz':'nb','appTitle':'2026 앵커 늘봄학교 직접 고친 제목'})
    s=pg.evaluate("[(appPart='lec',bfText('appTitle')), bfPendList().map(x=>x.key), $('bfDlg').open]"); print('직접 고친 제목 →', s)
    assert s == ['2026 앵커 늘봄학교 직접 고친 제목', ['appLec'], True]
    print('errors', errs)
    b.close()
finally: srv.kill()
