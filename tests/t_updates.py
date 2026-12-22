"""업데이트 내역 · 새 버전 알림(19e): 처음 쓰는 브라우저는 지금 판의 「새로 바뀐 점」 카드 → [확인했습니다] 뒤 다시 열면 안 뜸,
계정 메뉴 「업데이트 내역 (새 n)」 · 종류 거르기, version.json이 더 새 판이면 맨 위 띠 → [나중에] 숨김 / [새로 고침] = ?v=새판으로 다시 엶.
빌드: changes.json 맨 위 판 = APP_VERSION, version.json 만들기"""
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
log = json.load(open(os.path.join(ROOT, 'src/changes.json'))); ver = json.load(open(os.path.join(ROOT, 'version.json')))['v']
print('changes.json 맨 위 판 = version.json:', log[0]['v'], ver); assert log[0]['v'] == ver
srv = start(target(), 8804)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(); route(ctx, upd=True); errs = []
    newest = {'v': ver}
    ctx.route('**/version.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(newest)))
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8804/index.html'); pg.wait_for_timeout(1800)
    s = pg.evaluate("[!$('updCard').hidden, $('updCardList').children.length, $('accUpd').textContent, !$('updBand').hidden]")
    n0 = len(log[0]['items']); print('처음:', s); assert s[0] and s[1] == (n0 if n0 <= 4 else 5) and '새 ' in s[2] and not s[3]   # 카드에는 4개까지 + 「외 n개」 한 줄
    pg.evaluate("()=>$('updSeenBtn').click()"); s = pg.evaluate("[!$('updCard').hidden, lsGet('updSeen',''), $('accUpd').textContent]")
    print('확인했습니다:', s); assert not s[0] and s[1] == ver and '새' not in s[2]
    pg.reload(); pg.wait_for_timeout(1800); assert pg.evaluate("$('updCard').hidden"), '확인한 뒤에는 카드가 안 뜸'
    pg.evaluate("()=>updListOpen()"); n_all = pg.evaluate("document.querySelectorAll('#updList li').length")
    pg.evaluate("()=>document.querySelector('#updKinds [data-k=fix]').click()"); n_fix = pg.evaluate("document.querySelectorAll('#updList li').length")
    want_fix = sum(1 for e in log for it in e['items'] if it['k'] == 'fix')
    print('내역 창: 전체', n_all, '· 고침', n_fix); assert n_all == sum(len(e['items']) for e in log) and n_fix == want_fix and pg.evaluate("$('updDlg').open")
    pg.evaluate("()=>$('updDlg').close()")
    newest['v'] = '2099.01.01'; pg.evaluate("updCheck()"); pg.wait_for_timeout(500)
    s = pg.evaluate("[!$('updBand').hidden, $('updBandText').textContent]"); print('새 버전 띠:', s); assert s[0] and '(2099.01.01)' in s[1]
    pg.evaluate("()=>$('updLater').click()"); assert pg.evaluate("$('updBand').hidden")
    pg.evaluate("updCheck()"); pg.wait_for_timeout(400); assert pg.evaluate("$('updBand').hidden"), '[나중에] 뒤 같은 판은 다시 안 띄움'
    pg.evaluate("()=>{ UPD.later = ''; }"); pg.evaluate("updCheck()"); pg.wait_for_timeout(400)
    with pg.expect_navigation(): pg.evaluate("()=>$('updGo').click()")
    print('새로 고침 주소:', pg.url); assert pg.url.endswith('?v=2099.01.01')
    print('errors', errs); b.close()
finally: srv.kill()
