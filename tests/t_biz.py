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
    print('기본:', s); assert s[0] == ['vac', 'rural', 'nb', 'aisw'] and s[1] == s[0] and s[2] == ['초등돌봄·교육']   # 언제나 가나다순: 묶음 → 이름(한글 다음 영문)
    assert pg.evaluate("bizCfg('aisw').ways.xls && bizCfg('aisw').ways.man && bizCfg('aisw').name==='AISW교육센터'")
    # 사업 추가
    pg.evaluate("()=>{ bmOpen(); $('bmAdd').click(); }")
    pg.fill('#bm_name', '시험 사업'); pg.select_option('#bm_group', '초등돌봄·교육')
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
    # 묶음은 드롭박스(있는 묶음 + 묶음 추가), 복사하지 않고 새로 만들기, 목록 · 사업 구분 줄은 가나다순
    pg.evaluate("()=>{ bmOpen(); $('bmAdd').click(); }")
    o = pg.evaluate("[$('bm_group').tagName, [...$('bm_group').options].filter(x=>!x.disabled).map(x=>x.textContent), [...$('bmCopy').options].map(x=>x.textContent), $('bmGroupNewRow').hidden]"); print('묶음 · 복사:', o)
    assert o[0] == 'SELECT' and o[1] == ['초등돌봄·교육', 'AISW교육센터', '+ 묶음 추가…'] and o[2][0] == '복사하지 않음 (새로 만들기)' and o[2][1:] == sorted(o[2][1:], key=lambda n: (not ('가' <= n[0] <= '힣'), n)) and o[3]
    pg.select_option('#bmCopy', ''); pg.wait_for_timeout(200)
    e = pg.evaluate("[$('bm_appLec').value, $('bm_payFmt').value, $('bmw_xls').checked && $('bmw_man').checked && $('bmw_app').checked, $('bm_kind').value, $('bm_ins').checked, $('bmCopy').value]"); print('새로 만들기:', e); assert e == ['', '', True, 'class', True, '']
    pg.select_option('#bm_group', label='+ 묶음 추가…'); assert not pg.evaluate("$('bmGroupNewRow').hidden")
    pg.fill('#bm_name', '가나 시험'); pg.evaluate("()=>$('bmSave').click()"); pg.wait_for_timeout(400)
    assert '새 묶음 이름' in pg.evaluate("$('bmMsg').textContent")          # 묶음 이름을 비우면 저장하지 않음
    pg.fill('#bm_groupNew', '가상 묶음'); pg.evaluate("()=>$('bmSave').click()"); pg.wait_for_timeout(700)
    s = pg.evaluate("[BIZ.filter(x=>x.on).map(x=>x.name), [...document.querySelectorAll('#bizSel .bz-g')].map(g=>g.textContent), [...document.querySelectorAll('#bmBody tr th button')].map(b=>b.textContent), bizGroups(), $('bm_group').value]"); print('추가한 뒤:', s)
    assert s[0] == ['가나 시험', '방학집중형', '소외지역형', '앵커늘봄학교 고도화 1권역', 'AISW교육센터'] and s[1] == ['가상 묶음', '초등돌봄·교육'] and s[2][0] == '가나 시험' and s[3] == ['가상 묶음', '초등돌봄·교육', 'AISW교육센터'] and s[4] == '가상 묶음'
    pg.reload(); pg.wait_for_timeout(1500); assert pg.evaluate("BIZ.filter(x=>x.on).map(x=>x.name)") == s[0]
    print('errors', errs); assert not errs; b.close()
finally: srv.kill()
