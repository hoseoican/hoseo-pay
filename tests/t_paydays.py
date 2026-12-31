"""지출일 등록(20d): 공지된 지출일을 등록 → 지출일자를 단추로 고름(처리 현황 기안별 명세 · 자료 등록의 지출 처리 줄).
가장 가까운 지출일이 처음 값, 단추를 누르면 그 날짜로 지출 처리, 등록하지 않은 날짜는 달력 칸으로, 지우기는 확인 창. 가짜 자료"""
import sys, os, datetime; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT
from playwright.sync_api import sync_playwright
T = datetime.date.today(); D = lambda n: (T + datetime.timedelta(days=n)).isoformat()
OPT = "[...b.querySelectorAll('.pd-sel option')].filter(o=>o.value && o.value !== '@set').map(o=>o.value+(o.selected?'*':''))"     # 고르는 칸의 지출일(고른 것에 *)
CH = "[...document.querySelectorAll('#paper .pday')].map(b=>[" + OPT + ", b.querySelector('input[type=date]').value, !!b.querySelector('.pd-none'), !!(b.querySelector('.pd-direct')||{}).hidden])"
# 등록 창의 달력: 그 날짜가 있는 달로 넘겨 가며 날짜 단추를 누름(누르면 넣고 다시 누르면 빠짐)
ADD = """(v)=>{ const d = $('tmDlg'), ymOf = () => { const m = d.querySelector('#pdYm').textContent.match(/(\\d+)년 (\\d+)월/); return m[1] + '-' + String(m[2]).padStart(2, '0'); };
  for (let i = 0; i < 30 && ymOf() !== v.slice(0, 7); i++) d.querySelector(ymOf() < v.slice(0, 7) ? '#pdNext' : '#pdPrev').click();
  d.querySelector('#pdGrid [data-day="' + v + '"]').click(); }"""
srv = start(target(), 8830)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1500, 'height': 1000}, locale='ko-KR'); route(ctx); pg = ctx.new_page(); errs = []; dl = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dl.append(d.message), d.accept()))
    pg.goto('http://localhost:8830/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ const H=await histLoad(); const row=(name,amt)=>({name,amt,jumin:'9001011234567',it:0,lt:0,ins1:0,ins2:0,ded:0,net:amt,paid:false,payDate:''});
      H.groups[histKey('nb','lec','2026-12')]={files:[],specs:{'가짜 기안':{rows:[row('홍길동',100000),row('김철수',50000)],at:Date.now()}}};
      await histSave(); setMode('stat'); STAT.ym='2026-12'; STAT.openG.add('가짜 기안'); render(); }"""); pg.wait_for_timeout(900)
    c = pg.evaluate(CH); print('등록 전:', c); assert c == [[[], T.isoformat(), True, False]], c
    # 등록 창: 지난 날 하나 + 다가오는 날 넷, 같은 날은 두 번 안 들어감
    pg.click('#paper .pday [data-pdayset]'); pg.wait_for_timeout(300)      # 등록한 것이 없을 때: 지출일자 줄의 「등록한 지출일 없음 · 등록」으로 엶
    for n in [-3, 9, 2, 16, 30, 40, 40]: pg.evaluate(ADD, D(n))      # 한 번 열어 여러 날을 고름, 같은 날을 다시 누르면 빠짐(40)
    assert pg.locator('#pdBody .pd-d').count() == 5 and pg.locator('#pdBody .pd-d.past').count() == 1 and pg.inner_text('#pdCnt') == '5개'
    pg.evaluate(ADD, D(9)); pg.evaluate(ADD, D(9))                    # 뺐다가 다시 넣어도 같음
    assert pg.evaluate('''(day)=>[...$('tmDlg').querySelectorAll('#pdGrid .on')].every(b => b.getAttribute('aria-pressed') === 'true') && !!$('tmDlg').querySelector(`#pdGrid .on[data-day="${day}"]`)''', D(9))
    pg.focus(f'#pdGrid [data-day="{D(9)}"]'); pg.keyboard.press('ArrowRight'); assert pg.evaluate("document.activeElement.dataset.day") == D(10)   # 화살표 키
    pg.click('#tmOk'); pg.wait_for_timeout(700)
    c = pg.evaluate(CH); print('등록 뒤:', c, '|', pg.inner_text('#msg')[:30])
    assert pg.locator('#paper [data-pdayset]').count() == 1 and pg.locator('#paper .st-tl [data-pdayset]').count() == 1 and '다음' in pg.inner_text('#paper [data-pdayset]')
    assert c == [[[D(2) + '*', D(9), D(16), D(30)], D(2), False, True]] and pg.evaluate("HIST.payDays") == [D(-3), D(2), D(9), D(16), D(30)]
    assert 'ht|payDays' in pg.evaluate("(async()=>[...(await dbsLocal()).keys()])()")       # 다른 PC로 동기화되는 단위
    # 단추로 고르면 그 날짜가 기억되고, 그 날짜로 지출 예정일이 들어감
    pg.select_option('#paper .pd-sel', D(9)); pg.wait_for_timeout(200)
    c = pg.evaluate(CH); assert c[0][0] == [D(2), D(9) + '*', D(16), D(30)] and c[0][3] and c[0][1] == D(9) and pg.evaluate("STAT.payDate['가짜 기안']") == D(9), c
    pg.click('#paper [data-planall]'); pg.wait_for_timeout(800)
    r = pg.evaluate("(async()=>(await histLoad()).groups[histKey('nb','lec','2026-12')].specs['가짜 기안'].rows.map(r=>[r.paid, r.payDate]))()"); print('예정일 넣기:', r); assert r == [[False, D(9)], [False, D(9)]]
    # 달력 칸으로 등록하지 않은 날짜도 넣을 수 있음(단추는 눌린 것이 없어짐)
    pg.select_option('#paper .pd-sel', ''); assert pg.evaluate("document.activeElement.type") == 'date'      # 「직접 고르기」 → 달력 칸이 나타나고 초점이 감
    pg.fill('#paper .pday input[type=date]', D(5)); pg.dispatch_event('#paper .pday input[type=date]', 'change'); pg.wait_for_timeout(200)
    c = pg.evaluate(CH); assert c[0][0] == [D(2), D(9), D(16), D(30)] and c[0][1] == D(5) and not c[0][3], c      # 등록하지 않은 날 = 「직접 고르기」 + 달력 칸 보임
    assert pg.evaluate("document.querySelector('#paper .pd-sel').value") == ''
    pg.screenshot(path=os.path.join(OUT, 'paydays_stat.png'))
    # 자료 등록의 지출 처리 줄에도 같은 단추
    pg.evaluate("""async()=>{ setMode('edit'); await new Promise(r=>setTimeout(r,300)); work.ym='2026-12'; work.roster=[{name:'홍길동',jumin:'9001011234567',bank:'국민',acct:'1'}];
      work.lessons['2026-12']=[{name:'홍길동',school:'가상초등학교',program:'가나다',dates:'7',time:'14:00~15:00',amt:'',per:'',sName:'',sDates:'',sTime:'',sAmt:''}]; saveWork(); render(); }"""); pg.wait_for_timeout(700)
    t = pg.evaluate("(()=>{ const i = $('tlPayD'); return i ? [[...i.closest('.pday').querySelectorAll('.pd-sel option')].filter(o=>o.value && o.value !== '@set').map(o=>o.value+(o.selected?'*':'')), i.value] : null; })()"); print('자료 등록 줄:', t)
    assert t == [[D(2) + '*', D(9), D(16), D(30)], D(2)], t
    pg.select_option('#paper .pday .pd-sel', D(16)); pg.wait_for_timeout(200); assert pg.evaluate("[$('tlPayD').value, TL.payDate['2026-12']]") == [D(16), D(16)]
    # 지우기: 저장할 때 확인 창, 이미 넣은 예정일은 그대로
    # 자료 등록에서도: 고르는 칸 맨 아래 「지출일 등록…」 → 창이 열리고 고른 날짜는 그대로
    assert pg.locator('#paper [data-pdayset]').count() == 0 and pg.evaluate("[...document.querySelector('#paper .pd-sel').options].slice(-2).map(o => o.text)") == ['직접 고르기…', '지출일 등록…']
    pg.select_option('#paper .pday .pd-sel', '@set'); pg.wait_for_timeout(300)
    assert pg.evaluate("[$('tmDlg').open, document.querySelector('#paper .pd-sel').value, $('tlPayD').value, TL.payDate['2026-12']]") == [True, D(16), D(16), D(16)]; pg.click(f'#pdBody [data-pdrm="{D(9)}"]'); dl.clear(); pg.click('#tmOk'); pg.wait_for_timeout(700)
    assert dl and '지출일 1개를 지웁니다' in dl[0] and pg.evaluate("HIST.payDays") == [D(-3), D(2), D(16), D(30)]
    # 자료 등록에서 지출 예정일 지정(12 tlPlan): 반영 전이면 반영하고 지정 → 단추가 [예정일 변경] → 칸의 처음 값이 예정일 → 바꿀 때는 「A → B」 확인
    SP = "(async()=>{ const g = (await histLoad()).groups[histKey(biz, 'lec', '2026-12')], sp = g && g.specs && g.specs[tlName()]; return sp ? sp.rows.map(r => [!!r.paid, r.payDate || '']) : null; })()"
    BT = "[...document.querySelectorAll('#paper .ma-pay button')].map(b => b.textContent.trim())"
    assert pg.evaluate(SP) is None and pg.evaluate(BT)[:2] == ['반영하고 예정일 지정', '반영하고 지출 처리'], pg.evaluate(BT)
    dl.clear(); pg.click('#paper [data-tlplan]'); pg.wait_for_timeout(1200)
    r = pg.evaluate(SP); print('자료 등록 예정일:', r, '|', dl[-1][:60].replace('\n', ' ')); assert r == [[False, D(16)]] and '지출 처리는 하지 않습니다' in dl[-1]
    pg.evaluate("()=>{ TL.payDate = {}; render(); }"); pg.wait_for_timeout(300)
    assert pg.evaluate(BT)[:2] == ['예정일 변경', '지출 처리'] and pg.evaluate("[$('tlPayD').value, document.querySelector('#paper .pd-sel').value]") == [D(16), D(16)]      # 칸이 예정일을 따름
    n0 = len(dl); pg.click('#paper [data-tlplan]'); pg.wait_for_timeout(400); assert len(dl) == n0 and '이미 지출 예정일' in pg.inner_text('#msg')   # 같은 날이면 묻지 않음
    pg.select_option('#paper .pday .pd-sel', D(2)); pg.wait_for_timeout(200); dl.clear(); pg.click('#paper [data-tlplan]'); pg.wait_for_timeout(900)
    assert pg.evaluate(SP) == [[False, D(2)]] and '→' in dl[-1], dl
    pg.evaluate("()=>{ setMode('stat'); STAT.ym = '2026-12'; render(); }"); pg.wait_for_timeout(600); assert pg.locator('#paper .st-plan, #paper .st-late').count() >= 1      # 처리 현황에도 같이 보임
    pg.reload(); pg.wait_for_timeout(1800); assert pg.evaluate("(async()=>(await histLoad()).payDays)()") == [D(-3), D(2), D(16), D(30)]
    print('errors', errs); assert not errs; b.close()
finally: srv.kill()
