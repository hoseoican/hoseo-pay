"""처리 현황 화면으로 시작: 마지막에 처리 현황을 보고 닫은 뒤 다시 열면 빈 화면(업로드 칸만)으로 남던 문제 — 저장 자료를 다 읽은 뒤 한 번 그림(가짜 자료)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target
from playwright.sync_api import sync_playwright
SEED = """async()=>{ await idb.set('payHist', {groups: {'nb|lec|2026-11': {biz: 'nb', part: 'lec', ym: '2026-11', files: [], specs: {'본원': {at: '2026-12-01T00:00:00.000Z', paid: false, rows: [{name: '홍길동', amt: 240000, it: 21120, ins1: 630}], lines: []}}}}}, true); lsSet('lastMode', 'stat'); }"""
srv = start(target(), 8802)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(); route(ctx); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8802/index.html'); pg.wait_for_timeout(1500); pg.evaluate(SEED); pg.reload(); pg.wait_for_timeout(2500)
    r = pg.evaluate("[mode, $('drop').hidden, $('paper').innerText]")
    print('시작 화면:', r[0], '| 업로드 칸 숨김', r[1], '| 내용', r[2][:40].replace('\n', ' '))
    assert r[0] == 'stat' and r[1] and '240,000' in r[2]
    print('errors', errs); b.close()
finally: srv.kill()
