"""사업 설정표(00b) · 사업 관리(19f): 기본 4개 사업 · 묶음 제목, 사업 추가(1권역 설정 복사) → 사업 구분 줄에 보임,
종료 → 「종료된 사업」에 접힘, 처리 방식에서 수기 입력을 빼면 자료 등록 단계 막대에서 숨김, 다시 열어도 남음(IndexedDB 원본)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target
from playwright.sync_api import sync_playwright
srv = start(target(), 8805)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(); route(ctx); errs = []
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8805/index.html'); pg.wait_for_timeout(1500)
    s = pg.evaluate("[BIZ.map(x=>x.key), [...document.querySelectorAll('#bizSel input')].map(i=>i.value), [...document.querySelectorAll('#bizSel .bz-g')].map(g=>g.textContent)]")
    print('기본:', s); assert s[0] == ['nb', 'vac', 'rural', 'aisw'] and s[1] == s[0] and s[2] == ['초등돌봄·교육']
    assert pg.evaluate("bizCfg('aisw').ways.xls && bizCfg('aisw').ways.man && bizCfg('aisw').name==='AISW교육센터'")
    # 사업 추가
    pg.evaluate("()=>{ bmOpen(); $('bmAdd').click(); }")
    pg.fill('#bm_name', '시험 사업'); pg.fill('#bm_group', '초등돌봄·교육')
    pg.evaluate("()=>$('bmSave').click()"); pg.wait_for_timeout(600)
    k = pg.evaluate("(BIZ.find(x=>x.name==='시험 사업')||{}).key"); print('추가:', k, pg.evaluate("$('bmMsg').textContent"))
    assert k and pg.evaluate(f"!!document.querySelector('#bizSel input[value={k}]')") and pg.evaluate(f"bizCfg('{k}').ins === bizCfg('nb').ins")
    # 처리 방식: 수기 입력 끄기 → 그 사업에서 자료 등록 단계 막대에 수기 입력이 없음
    pg.evaluate(f"()=>{{ bmPick('{k}'); $('bmw_man').checked=false; $('bmSave').click(); }}"); pg.wait_for_timeout(500)
    pg.evaluate(f"()=>setBiz('{k}')"); pg.wait_for_timeout(300)
    assert not pg.evaluate("bizWayOk('edit')") and pg.evaluate("bizWayOk('hwp')")
    # 종료
    pg.evaluate("()=>$('bmOnBtn').click()"); pg.wait_for_timeout(500)
    s = pg.evaluate(f"[bizCfg('{k}').on, !!document.querySelector('#bizSel .bz-end input[value={k}]')]"); print('종료:', s); assert s == [False, True]
    # 다시 열어도 남음
    pg.reload(); pg.wait_for_timeout(1500)
    s = pg.evaluate(f"[bizOk('{k}'), bizCfg('{k}').on, bizCfg('{k}').ways.man]"); print('다시 열기:', s); assert s == [True, False, False]
    print('errors', errs); assert not errs; b.close()
finally: srv.kill()
