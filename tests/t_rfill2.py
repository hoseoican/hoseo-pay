import sys, base64; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv=start(target(), 8787)
x=base64.b64encode(open(os.path.join(FIX, 'ros_src.xlsx'),'rb').read()).decode()
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1500,'height':1000}); route(ctx); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept('8월 기안'))
    pg.goto('http://localhost:8787/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async(x)=>{ setMode('edit'); render(); await new Promise(r=>setTimeout(r,300));
      // 다른 수기 기안: 가나다 정보 있음
      wsetNow().name='다른 기안'; work.roster=[{name:'가나다',jumin:'9001012234567',tel:'010-9',bank:'우리',acct:'999',addr:'아산시'},{name:'최라',jumin:'7704042234567',tel:'010-7',bank:'국민',acct:'77',addr:''}]; saveWork();
      // 엑셀 기안
      const u=Uint8Array.from(atob(x),c=>c.charCodeAt(0)); await idb.set('dbuf:dx1', u.buffer); drafts.push({id:'dx1',biz:'nb',name:'엑셀 기안',fname:'8월 엑셀.xlsx',at:'2026-09-01'}); draftsPersist();
      // 등록 신청서
      aisw.apps.push({biz:'nb',id:'t1',name:'박다',jumin:'8505052234567',tel:'010-8888',addr:'천안시 B',bank:'하나',acct:'888',ym:'2026-08',fee:false,amt:80000,notes:[]});
      }""", x)
    pg.wait_for_timeout(300)
    pg.evaluate("wsetAdd()"); pg.wait_for_timeout(600)
    pg.evaluate("""()=>{ work.roster=['가나다','김가','이나','박다','최라','정마'].map(n=>({name:n,jumin:'',tel:'',bank:'',acct:'',addr:''})); work.roster[1].tel='010-기존'; editView='ros'; saveWork(); render(); }""")
    pg.wait_for_timeout(500)
    print('기안:', pg.evaluate("wsetNow().name"))
    pg.click('[data-act="rosFill"]'); pg.wait_for_timeout(1200)
    print('창:', pg.inner_text('#tmDlg .rf-l').replace('\n',' | '))
    pg.click('#tmDlg summary'); print('채울 사람:', pg.inner_text('#tmDlg .rf-d > div').replace('\n',' / '))
    pg.click('#tmOk'); pg.wait_for_timeout(700)
    print('메시지:', pg.inner_text('#msg'))
    print('명부:', pg.evaluate("work.roster.map(r=>[r.name,r.jumin,r.tel,r.bank,r.acct,r.addr].join(','))"))
    pg.click('[data-act="rosPick"]'); pg.wait_for_timeout(1000)
    print('가져오기 창:', pg.evaluate("[...document.querySelectorAll('#rpDlg .rp-l label')].map(l=>l.innerText.replace(/\\n/g,' '))"))
    pg.evaluate("aisw.apps.push({biz:'nb',id:'t2',name:'한바',jumin:'8606062234567',tel:'010-6',addr:'',bank:'',acct:'',ym:'2026-10',fee:false,amt:1,notes:[]})")
    pg.click('#rpDlg [data-x]'); pg.wait_for_timeout(200)
    print('rosPeople:', pg.evaluate("rosPeople().then(P=>P.length+'명').catch(e=>'ERR '+e.message+' | '+(e.stack||'').split('\\n').slice(0,3).join(' / '))"))
    print('msg:', pg.inner_text('#msg')[:120]); print('errs so far', errs)
    print('gians 없음:', pg.evaluate("rosPeople().then(P=>JSON.stringify(P.filter(p=>!p.gians||!p.srcs).map(p=>({k:p.key,n:p.name,rs:p.rs.length,keys:Object.keys(p)}))))"))
    pg.click('[data-act="rosPick"]'); pg.wait_for_timeout(1000)
    print('열린 뒤 msg:', pg.inner_text('#msg')[:160], '| open:', pg.evaluate("document.getElementById('rpDlg').open"))
    for lab in ['최라']:
      pass
    pg.evaluate("document.querySelectorAll('#rpDlg .rp-l input:not([disabled])').forEach(c=>c.checked=true)")
    pg.click('#rpDlg [data-ok]'); pg.wait_for_timeout(800)
    print('가져온 뒤 메시지:', pg.inner_text('#msg')); print('명부:', pg.evaluate("work.roster.map(r=>r.name+':'+(r.jumin||'-')).join(' ')"))
    print('errors', errs); b.close()
finally: srv.kill()
