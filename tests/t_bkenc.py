"""백업 암호화: 키 만들기 → 암호화 백업(평문이 보이지 않음) → 키 지우기 → 복원 시 키 입력(틀린 키·위변조 거부, 맞는 키 복원·키 저장)"""
import sys, os, base64; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT
from playwright.sync_api import sync_playwright
MARK = '900101-1000009'  # 가짜 개인식별번호
srv = start(target(), 8779)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(accept_downloads=True); route(ctx); pg = ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); dlg = []
    pg.on('dialog', lambda d: (dlg.append(d.message[:30]), d.accept()))
    pg.goto('http://localhost:8779/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("async m=>{await idb.set('workData',{roster:[{name:'시험강사',jumin:m}],lessons:{}}); localStorage.removeItem('bkKey');}", MARK)
    # 키 없음: 예전 형식(평문) 백업
    print('plain:', pg.evaluate("async()=>{const z=await JSZip.loadAsync(await bkMake()); return Object.keys(z.files).sort().join(',')}").split(',')[:2])
    pg.click('#bkBtn'); pg.wait_for_timeout(300)
    print('state off:', pg.inner_text('#bkKeyState').split('\n')[0], '| new visible', pg.is_visible('#bkKeyNew'))
    pg.click('#bkKeyNew'); pg.wait_for_timeout(300)
    key = pg.inner_text('#bkKeyTxt').strip()
    print('key:', key[:5], len(key), '| state on:', pg.inner_text('#bkKeyState').split('·')[0].strip(), '| new hidden', not pg.is_visible('#bkKeyNew'))
    # 암호화 백업 파일 받기
    with pg.expect_download() as d:
      pg.click('#bkNow')
    f = os.path.join(OUT, 'bk_enc.zip'); d.value.save_as(f); raw = open(f, 'rb').read()
    b64 = base64.b64encode(raw).decode()
    names = pg.evaluate("async s=>{const z=await JSZip.loadAsync(s,{base64:true}); return Object.keys(z.files).sort()}", b64)
    print('enc files:', names, '| mark visible:', MARK.encode() in raw or b'workData' in raw)
    # 위변조 파일
    t = bytearray(raw); i = raw.find(b'backup.enc'); t[len(t) // 2] ^= 1; open(os.path.join(OUT, 'bk_bad.zip'), 'wb').write(bytes(t))
    # 이 PC 키 지우고 복원
    pg.click('#bkKeyDel'); pg.wait_for_timeout(300)
    print('after del:', pg.evaluate("localStorage.getItem('bkKey')"), '| enter visible', pg.is_visible('#bkKeyEnter'))
    pg.set_input_files('#bkFile', f); pg.wait_for_timeout(600)
    print('ask shown:', pg.is_visible('#bkAsk'))
    other = pg.evaluate("bkKeyNewText()")
    pg.fill('#bkAskIn', other); pg.click('#bkAskOk'); pg.wait_for_timeout(500)
    print('wrong key:', pg.inner_text('#bkMsg')[:40])
    pg.set_input_files('#bkFile', os.path.join(OUT, 'bk_bad.zip')); pg.wait_for_timeout(600)
    pg.fill('#bkAskIn', key); pg.click('#bkAskOk'); pg.wait_for_timeout(600)
    print('tampered:', pg.inner_text('#bkMsg')[:40])
    pg.evaluate("idb.set('workData',{roster:[],lessons:{}})")
    pg.check('input[name=bkHow][value=over]')
    pg.set_input_files('#bkFile', f); pg.wait_for_timeout(600)
    pg.fill('#bkAskIn', key)
    with pg.expect_navigation():
      pg.click('#bkAskOk')
    pg.wait_for_timeout(1500)
    print('restored:', pg.evaluate("async()=>((await idb.get('workData')).roster[0]||{}).jumin") == MARK, '| key saved:', pg.evaluate("localStorage.getItem('bkKey')") == key)
    print('dialogs:', len(dlg))
    print('errors', errs); b.close()
finally: srv.kill()
