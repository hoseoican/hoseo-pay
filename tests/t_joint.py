"""함께 지급(12-16): 같은 달 다른 기안의 같은 강사는 한 달 합산 지급, 기록은 기안별
선택은 두 기안이 서로 · 인적사항 청구액·취득신고 합산 · 대량청구 합산(보험료 합산 기준) · 처리 현황 기안별 몫(공제 합 = 실제)
· 상대 기안은 증빙 합산 그대로, 지급 파일에서는 빠짐 · 상대 기안 저장 때 몫 줄 · 지출 표시 따라감 · 따로 지출 완료한 기록은 합치지 않음 · 해제 확인"""
import sys, os, re; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT
from playwright.sync_api import sync_playwright
srv = start(target(), 8790)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1500, 'height': 1100}, accept_downloads=True); route(ctx); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); DLG = {'ok': True, 'asked': []}
    pg.on('dialog', lambda d: (DLG['asked'].append(d.message[:24]), d.accept() if DLG['ok'] else d.dismiss()))
    pg.goto('http://localhost:8790/index.html'); pg.wait_for_timeout(1500)
    # 지금 기안 「나 집합형」(김가 주 · 박나 보조) / 다른 수기 기안 「가 초등학교 2학기」(김가 주 · 이다 보조) / 기록만 「다 천안월봉」(최라 보조강사) / 보험료 제외 기안 「라 제외」
    pg.evaluate("""async()=>{ localStorage.removeItem('insXSel'); INSX.sel={}; localStorage.removeItem('insPs'); setMode('edit'); render(); await new Promise(r=>setTimeout(r,300));
      const L=(n,s,d)=>({name:n,school:'가',program:'코딩',dates:d,time:'13:00~15:00',amt:'40,000',per:'2',...(s?{sName:s,sAmt:'20,000'}:{})});
      const w=wsetNow(); w.name='나 집합형'; work.proj=w.name; work.mainLabel='주강사';
      work.roster=[{name:'김가',jumin:'9001011234567'},{name:'박나',jumin:'8505052345678'}]; work.lessons={'2026-11':[L('김가','박나','2, 9, 16, 23, 30')]}; work.ym='2026-11'; saveWork();
      const K2='김가'.normalize('NFD')+'\\u200b'; const w2=wsNewWork('가 초등학교 2학기',[{name:K2,jumin:'9001011234567'},{name:'이다',jumin:'9303032456789'}]); w2.ym='2026-11'; w2.lessons={'2026-11':[L(K2,'이다','3, 10, 17')]};
      wsets.list.push({id:'wT2',biz,name:'가 초등학교 2학기',work:w2,state:null,at:'x'});
      const H=await histLoad();
      H.groups[histKey(biz,'lec','2026-11')]={biz,part:'lec',ym:'2026-11',files:[],noIns:{'라 제외':'x'},specs:{
        '다 천안월봉':{at:'x',rows:[{name:'최라',kind:'보조강사',amt:240000,ins1:630,ins2:0},{name:'박 나',kind:'보조강사',amt:120000,ins1:310,ins2:0}]},
        '라 제외':{at:'x',rows:[{name:'정마',kind:'주강사',amt:400000,ins1:0,ins2:0}]}}};
      await histSave(); render(); }"""); pg.wait_for_timeout(400)
    A, B = '나 집합형', '가 초등학교 2학기'
    pg.click('#navReview'); pg.wait_for_timeout(500); pg.click('#revFlow [data-rev="info"]'); pg.wait_for_timeout(900)
    pg.click('#insX [data-ixopen]'); pg.wait_for_timeout(200)   # 목록은 [고르기]로 펼침
    pg.check(f'#insX [data-ix="{B}"]'); pg.wait_for_timeout(700)
    print('서로 고름:', pg.evaluate(f"(INSX.sel[insXKey().replace('{A}','{B}')]||[]).join()"))
    INFO = "[...document.querySelectorAll('#paper table.m-info tbody tr:not(.sum):not(.xg-note)')].map(t=>[...t.children].filter(c=>!c.classList.contains('chk')).map(c=>c.innerText.trim())).map(c=>c[1]+' '+c[6]+'/'+c[7])"
    print('A 인적사항:', pg.evaluate(INFO), '|', pg.inner_text('#paper tr.xg-note').strip())
    print('  합계 줄:', pg.inner_text('#paper tr.sum').replace('\t',' ').strip())
    PAY = "(()=>{const b=buildPayRows(); return {rows:b.rows.map(p=>p.name+' '+p.amt+' 산재'+p.ded1+' 고용'+p.ded2), out:b.jointOut.map(o=>o.name+' '+o.own+' ←'+o.by)}})()"
    pg.click('#navPay'); pg.wait_for_timeout(900)
    band = pg.inner_text('#paper .xg-band').replace('\n',' / '); print('A 지급 청구:', pg.evaluate(PAY), '| 안내:', band)
    HADD = "histAdd(new Blob(['x']),'t.xlsx','대량청구_일괄등록_2026년11월','.xlsx')"
    pg.evaluate(HADD); pg.wait_for_timeout(900)
    REC = "(()=>{const g=HIST.groups[histKey(biz,'lec','2026-11')]; return Object.entries(g.specs).filter(([k])=>!/천안|제외/.test(k)).map(([k,sp])=>k+': '+sp.rows.map(r=>r.name+' '+r.amt+' 세'+(r.it+r.lt)+' 산재'+r.ins1+' 실'+r.net+(r.jointPaid?' [합산지급 '+r.jointPaid.tot+' 산재'+r.jointPaid.ins1+' 세'+(r.jointPaid.it+r.jointPaid.lt)+']':'')+(r.jointBy?' [함께←'+r.jointBy+']':'')+(r.paid?' 지출':'')).join(', '))})()"
    print('A 저장 뒤 기록:', pg.evaluate(REC))
    print('  640,000 실제 공제:', pg.evaluate("(()=>{const t=otherTax(640000),c=insCalc(640000);return '세'+(t.it+t.lt)+' 산재'+c.i})()"))
    # 상대 기안(B)으로
    pg.evaluate("wsetOpen('wT2', true)"); pg.wait_for_timeout(500)
    pg.click('#navReview'); pg.wait_for_timeout(500); pg.click('#revFlow [data-rev="info"]'); pg.wait_for_timeout(1200)
    print('B 목록 선택:', pg.evaluate("[...document.querySelectorAll('#insX [data-ix]')].filter(x=>x.checked).map(x=>x.dataset.ix)"))
    print('B 인적사항:', pg.evaluate(INFO), '|', pg.inner_text('#paper tr.xg-note').strip())
    pg.click('#navPay'); pg.wait_for_timeout(900)
    band = pg.inner_text('#paper .xg-band').replace('\n',' / '); print('B 지급 청구:', pg.evaluate(PAY), '| 안내:', band)
    pg.evaluate(HADD); pg.wait_for_timeout(900)
    print('B 저장 뒤 기록:', pg.evaluate(REC))
    print('  김가 산재 합:', pg.evaluate("(()=>{const g=HIST.groups[histKey(biz,'lec','2026-11')]; return Object.values(g.specs).flatMap(s=>s.rows).filter(r=>r.name.normalize('NFC').startsWith('김가')).reduce((a,r)=>a+r.ins1,0)})()"))
    # 지출 표시: A의 김가를 지출 → B 몫 줄도 지출
    pg.evaluate(f"(async()=>{{const g=HIST.groups[histKey(biz,'lec','2026-11')]; const r=g.specs['{A}'].rows.find(r=>r.name==='김가'); r.paid=true; r.payDate='2026-12-20'; specPaySync(g.specs['{A}']); await histSave();}})()"); pg.wait_for_timeout(300)
    print('지출 표시 따라감:', pg.evaluate(REC)[1])
    # 처리 현황 표시
    pg.evaluate(f"STAT.ym='2026-11'; STAT.openG.add('{A}'); STAT.openG.add('{B}'); setMode('stat'); render();"); pg.wait_for_timeout(900)
    print('처리 현황 표시:', pg.evaluate("[...document.querySelectorAll('.st-joint')].map(e=>e.innerText+'('+e.title.slice(0,30)+'…)')"))
    # 따로 지출 완료한 기록은 합치지 않음: 천안월봉 박 나 줄을 지출 완료로 → A에서 천안월봉을 골라도 박나는 합치지 않음
    pg.evaluate("(async()=>{const g=HIST.groups[histKey(biz,'lec','2026-11')]; const sp=g.specs['다 천안월봉']; sp.rows.find(r=>r.name==='박 나').paid=true; specPaySync(sp); await histSave();})()")
    pg.evaluate("wsetOpen(wsets.list.find(x=>x.name==='나 집합형').id, true)"); pg.wait_for_timeout(500)
    pg.click('#navReview'); pg.wait_for_timeout(500); pg.click('#revFlow [data-rev="info"]'); pg.wait_for_timeout(1200)
    pg.check('#insX [data-ix="다 천안월봉"]'); pg.wait_for_timeout(800)
    pg.evaluate("render()"); pg.wait_for_timeout(300)
    print('따로 지출 완료:', pg.evaluate(INFO), '|', re.sub(r'.*(※ 합치지 않음[^·]*).*', r'\1', pg.inner_text('#msg').replace('\n',' ')).strip()[:70])
    # 해제: 확인 창 취소하면 그대로
    DLG['ok'] = False; DLG['asked'] = []
    pg.click(f'#insX [data-ix="{B}"]'); pg.wait_for_timeout(400)
    print('해제 취소:', DLG['asked'], pg.is_checked(f'#insX [data-ix="{B}"]'))
    DLG['ok'] = True
    pg.uncheck(f'#insX [data-ix="{B}"]'); pg.wait_for_timeout(700)
    print('해제(서로):', pg.evaluate(f"(INSX.sel[insXKey().replace('{A}','{B}')]||[]).join()") or '(없음)', '| A 인적사항:', pg.evaluate(INFO))
    print('errors', errs); b.close()
finally: srv.kill()
