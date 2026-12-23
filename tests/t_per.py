import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv=start(target(), 8772)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(); route(ctx); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e))); dlg=[]
    pg.on('dialog', lambda d: (dlg.append(d.message[:60]), d.accept()))
    pg.goto('http://localhost:8772/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""()=>{ localStorage.setItem('biz','nb'); }""")
    pg.evaluate("""async()=>{ setMode('edit'); await new Promise(r=>setTimeout(r,300));
      for (const m of ['03','04','05','06','07']) work.lessons['2026-'+m]=[{name:'홍길동',school:'가초등학교',program:'코딩',dates:'2, 9',time:'13:50~14:50',amt:'40,000',per:'1'}];
      work.ym='2026-05'; saveWork(); render(); }""")
    pg.wait_for_timeout(500)
    cells=lambda sel: pg.evaluate(f"[...document.querySelectorAll('{sel} .tl-c')].map(c=>c.querySelector('.tl-l').textContent.split(' ')[0])")
    name=pg.evaluate("tlName()"); print('기안:', name, '| 처음 칸:', len(cells('#edMonths')))
    pg.click('[data-tlper]'); pg.wait_for_timeout(300)
    print('창:', pg.inner_text('#tmDlg h3'), '|', pg.inner_text('#prSug'))
    pg.click('#prSug'); pg.click('#tmOk'); pg.wait_for_timeout(600)
    print('확인창:', dlg[-1:])
    print('바꾼 뒤 칸:', cells('#edMonths'))
    print('머리:', pg.inner_text('#edMonths .tl-strip').replace('\n',' ')[-40:])
    w=pg.evaluate("[...document.querySelectorAll('#edMonths .tl-c')].map(c=>Math.round(c.getBoundingClientRect().width))"); print('칸 너비:', w)
    print('저장값:', pg.evaluate("HIST.period"))
    # 입력 중인 달이 기간 밖이면(빈 달) 그 달만 보임
    pg.evaluate("work.ym='2026-09'; render()"); pg.wait_for_timeout(300); print('9월 입력 중:', cells('#edMonths'))
    pg.evaluate("work.ym='2026-05'; TL.yearOff=-1; render()"); pg.wait_for_timeout(300); print('지난 학년도:', pg.inner_text('#edMonths .tl-g'))
    pg.evaluate("TL.yearOff=0; render()")
    # 기안 목록 종료 표시
    pg.click('#gsBtn'); pg.wait_for_timeout(300); print('목록:', pg.inner_text('#gianBar .gs-dd .gs-row.on'))
    pg.click('#gsBtn')
    # 내역 검토 월별 띠
    pg.evaluate("setMode('info')"); pg.wait_for_timeout(300); pg.evaluate("gianOpenEntry(tlName ? wsetNow().name : '', 'man')"); pg.wait_for_timeout(800)
    print('내역 검토 띠:', cells('#rvMonths'), '| 머리:', pg.inner_text('#rvMonths .tl-strip').replace('\n',' ')[-40:])
    # 이름 고치기 → 기간 이어짐
    pg.evaluate("setMode('edit')"); pg.wait_for_timeout(300)
    pg.evaluate("window.prompt=()=> '1학기(새 이름)'; gianRename(wsetNow().name)"); pg.wait_for_timeout(500)
    print('이름 고친 뒤:', pg.evaluate("HIST.period"), cells('#edMonths'))
    # 새로 고침 후 유지
    pg.reload(); pg.wait_for_timeout(1500); pg.evaluate("setMode('edit')"); pg.wait_for_timeout(500)
    print('새로 고침 후:', cells('#edMonths'))
    # 기간 없음
    pg.click('[data-tlper]'); pg.wait_for_timeout(300); pg.click('#prDel'); pg.wait_for_timeout(600)
    print('기간 없음 후 칸 수:', len(cells('#edMonths')), '| 확인창:', dlg[-1:])
    # 잘못된 기간
    pg.click('[data-tlper]'); pg.wait_for_timeout(300); pg.fill('#prF','2026-08'); pg.fill('#prT','2026-03'); pg.click('#tmOk'); print('오류:', pg.inner_text('#prErr')); pg.click('#tmNo')
    print('errors', errs); b.close()
finally: srv.kill()
