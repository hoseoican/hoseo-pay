"""서명 · 통장 사본 다듬기(13g · 13c · 13e): 명부 칸에 파일 바로 놓기 → 그 강사의 창, 네 모서리 맞춰 펴기 · 여백 자동 · 돌리기 · 키보드,
서명은 상자로 자르고 바탕 지우기, 저장된 그림 다시 다듬기, 칸 밖에 놓은 그림 · 여러 파일 · 못 읽는 파일 안내 (그림은 모두 가짜로 그림)"""
import sys, os, io, base64; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
def data(im, kind='PNG'): b = io.BytesIO(); im.save(b, kind); return base64.b64encode(b.getvalue()).decode()
# 비스듬히 찍은 통장: 어두운 바탕 위 네 점
Q = [(180, 150), (980, 90), (1050, 640), (120, 720)]
desk = Image.new('RGB', (1200, 900), (96, 74, 52)); d = ImageDraw.Draw(desk); d.polygon(Q, fill=(240, 238, 226))
for i in range(6): d.line([(230, 260 + i * 60), (900, 230 + i * 55)], fill=(60, 60, 60), width=8)
# 흰 종이 스캔: 가운데에만 내용
scan = Image.new('RGB', (1000, 1400), 'white'); d = ImageDraw.Draw(scan); d.rectangle([200, 300, 800, 380], fill=(40, 60, 160)); d.rectangle([200, 500, 700, 540], fill='black'); d.rectangle([260, 640, 640, 660], fill='black')
# 그늘진 종이의 서명 + 다른 글씨(아래 줄)
sig = Image.new('RGB', (1000, 700)); sig.putdata([(int(238 - x * 0.07),) * 3 for y in range(700) for x in range(1000)]); d = ImageDraw.Draw(sig)
d.line([(300, 260), (360, 180), (420, 300), (480, 190), (560, 280)], fill=(25, 25, 40), width=12); d.line([(80, 560), (900, 560)], fill=(70, 70, 70), width=6)
srv = start(target(), 8824)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1366, 'height': 768}); route(ctx); pg = ctx.new_page(); errs = []; dlg = []; ok = [True]
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda x: (dlg.append(x.message), x.accept() if ok[0] else x.dismiss()))
    pg.goto('http://localhost:8824/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""()=>{ localStorage.setItem('biz','nb'); setMode('edit'); work.roster = ['홍길동','김철수'].map((name, i) => ({ name, jumin: '900101-123456' + i, tel: '010-0000-000' + i, bank: '국민', acct: '111-222-33' + i, addr: '가상시 1' })); ROS.view='cur'; editView='ros'; saveWork(); render(); }"""); pg.wait_for_timeout(500)
    def drag(files, sel):  # files: [(이름, 형식, base64)]
        pg.evaluate("""(L)=>{ window._dt = new DataTransfer(); L.forEach(([n, t, b]) => _dt.items.add(new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], n, { type: t }))); document.querySelector('#paper').dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: _dt })); }""", files)
        pg.evaluate("(s)=>document.querySelector(s).dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: _dt }))", sel)
    def drop(sel, wait=900): pg.evaluate("(s)=>document.querySelector(s).dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: _dt }))", sel); pg.wait_for_timeout(wait)
    CLEAN = "[document.body.classList.contains('drag-ros'), $('overlay').className, document.querySelectorAll('.drop-on').length]"
    PTS = "[...document.querySelectorAll('#tmDlg .cr-pt')].map(e => [parseFloat(e.style.left), parseFloat(e.style.top)])"
    BK = lambda i: f'#eRos [data-act=bkEdit][data-i="{i}"]'
    SG = lambda i: f'#eRos [data-act=sigEdit][data-i="{i}"]'
    # 1) 끄는 동안: 칸이 드러나고, 올려놓은 칸에 강사 이름. 표가 옆으로 길어도 서명 · 통장 칸과 이름이 같이 보임
    drag([('b.png', 'image/png', data(desk))], BK(1)); pg.wait_for_timeout(150)
    s = pg.evaluate("""()=>{ const c = document.querySelector('.drop-on'), r = c.getBoundingClientRect(), n = c.closest('tr').children[2].getBoundingClientRect(); return [c.dataset.dropon, getComputedStyle(c, '::after').content, r.right <= innerWidth, n.left >= 232 && n.right < r.left, $('overlay').className, $('overlayText').textContent]; }"""); print('끄는 동안:', s)
    assert s[0] == '김철수 통장' and '김철수' in s[1] and s[2] and s[3] and s[4] == 'on slim' and '칸에 놓으세요' in s[5]
    # 2) 놓으면 그 강사의 창 + 네 모서리 자동, 놓기만으로는 저장 안 됨
    drop(BK(1)); assert pg.evaluate(CLEAN) == [False, '', 0]
    t = pg.inner_text('#bsTitle'); P = pg.evaluate(PTS); print('창:', t, '| 점:', P); assert '김철수' in t
    for (x, y), (l, tp) in zip(Q, P): assert abs(l - x / 12) < 1.6 and abs(tp - y / 9) < 1.6, (x, y, l, tp)
    assert not pg.evaluate("work.roster.some(r => r.bk)")
    # 저장하지 않고 닫기: 확인 창에서 취소하면 그대로
    ok[0] = False; pg.click('#bsNo'); pg.wait_for_timeout(200); assert pg.evaluate("$('tmDlg').open") and '저장하지 않고' in dlg[-1]; ok[0] = True
    # 창이 열린 채 다른 파일을 창에 놓으면 그 창으로(명부 · 강사 카드로 넘어가지 않음)
    drag([('s.png', 'image/png', data(scan))], '#tmDlg h3'); assert pg.evaluate(CLEAN) == [False, '', 0]
    drop('#tmDlg h3'); P = pg.evaluate(PTS); print('흰 종이 스캔 여백 자동:', P); assert 17 < P[0][0] < 21 and 19 < P[0][1] < 22.5 and 79 < P[2][0] < 83 and 46 < P[2][1] < 49.5
    drag([('b.png', 'image/png', data(desk))], '#tmDlg h3'); drop('#tmDlg h3')
    pg.click('#bsOk'); pg.wait_for_timeout(700)
    # 저장된 그림: 반듯하게 펴져 바탕(어두운 갈색)이 네 귀퉁이에 없음
    COR = """async (src)=>{ const im = await imgLoad(src), c = imgToCanvas(im, 9999), g = c.getContext('2d'), W = c.width, H = c.height; return [W, H, [[.03,.03],[.97,.03],[.97,.97],[.03,.97]].map(([x, y]) => g.getImageData(W * x | 0, H * y | 0, 1, 1).data[0])]; }"""
    s = pg.evaluate(COR, pg.evaluate("work.roster[1].bk")); r = pg.evaluate("[work.roster[1].bkW, work.roster[1].bkH, !!work.roster[0].bk, work.roster[1].bk.length]"); print('저장된 통장:', s, r)
    assert all(v > 200 for v in s[2]) and s[:2] == r[:2] and not r[2] and r[3] < 480000 and 1.35 < s[0] / s[1] < 1.75
    # 3) 저장된 그림 다시 다듬기: 바뀐 것이 없으면 저장 안 함, 돌리기 → 가로 세로 바뀜(확인 창)
    pg.click(BK(1)); pg.wait_for_timeout(700); pg.click('#bsOk'); assert '바뀐 것이 없습니다' in pg.inner_text('#bsMsg')
    pg.click('[data-cr=right]'); pg.wait_for_timeout(300); n = len(dlg); pg.click('#bsOk'); pg.wait_for_timeout(700)
    s2 = pg.evaluate("[work.roster[1].bkW, work.roster[1].bkH]"); print('돌린 뒤:', s2, dlg[n][:40]); assert abs(s2[0] - s[1]) <= 2 and abs(s2[1] - s[0]) <= 2 and '바꿀까요' in dlg[n]
    # 4) 점: 키보드로 옮김, 서로 엇갈리게는 안 됨, 전체 쓰기
    pg.click(BK(1)); pg.wait_for_timeout(700); pg.focus('.cr-pt[data-crp="0"]'); [pg.keyboard.press('ArrowRight') for _ in range(3)]; pg.keyboard.press('Shift+ArrowDown'); pg.wait_for_timeout(100)
    P = pg.evaluate(PTS); print('키보드:', P[0], P[1]); assert P[0][0] > 0.7 and P[0][1] > 1 and P[1] == [100, 0]
    cv = pg.query_selector('.cr-cv').bounding_box(); h = pg.query_selector('.cr-pt[data-crp="0"]').bounding_box()
    pg.mouse.move(h['x'] + 20, h['y'] + 20); pg.mouse.down(); pg.mouse.move(cv['x'] + cv['width'] * 0.3, cv['y'] + cv['height'] * 0.3); assert pg.is_visible('.cr-lp'); pg.mouse.move(cv['x'] + cv['width'] + 200, cv['y'] + cv['height'] + 200); pg.mouse.up(); pg.wait_for_timeout(100)
    P = pg.evaluate(PTS); print('엇갈리게 끌기:', P[0]); assert 28 < P[0][0] < 32 and not pg.is_visible('.cr-lp')
    pg.click('[data-cr=full]'); pg.wait_for_timeout(100); assert pg.evaluate(PTS) == [[0, 0], [100, 0], [100, 100], [0, 100]]
    # 못 읽는 파일
    pg.set_input_files('#bsFile', {'name': 'x.jpg', 'mimeType': 'image/jpeg', 'buffer': b'not image'}); pg.wait_for_timeout(300); print('못 읽는 파일:', pg.inner_text('#bsMsg')); assert '읽지 못했습니다' in pg.inner_text('#bsMsg')
    pg.click('#bsNo'); pg.wait_for_timeout(200)
    # 5) 서명: 칸에 놓기 → 그늘진 종이에서 글씨만, 상자를 줄이면 아래 줄이 빠짐
    drag([('sig.png', 'image/png', data(sig))], SG(0)); drop(SG(0)); assert '홍길동' in pg.inner_text('#sgTitle') and pg.is_visible('#sgWork')
    P = pg.evaluate(PTS); print('서명 상자:', P); assert P[0][0] < 9 and P[2][1] > 80
    cv = pg.query_selector('.cr-cv').bounding_box(); at = lambda i, x, y: (lambda h: (pg.mouse.move(h['x'] + 20, h['y'] + 20), pg.mouse.down(), pg.mouse.move(cv['x'] + cv['width'] * x, cv['y'] + cv['height'] * y, steps=4), pg.mouse.up()))(pg.query_selector(f'.cr-pt[data-crp="{i}"]').bounding_box())
    at(0, 0.25, 0.2); at(2, 0.62, 0.55); pg.wait_for_timeout(400); P = pg.evaluate(PTS); assert P[0][0] == P[3][0] and P[0][1] == P[1][1] and P[2][0] == P[1][0], '상자는 늘 네모'
    INK = """async (src)=>{ const im = await imgLoad(src), c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const D = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < D.length; i += 4) if (D[i] > 20) n++; return [c.width, c.height, +(n / (D.length / 4)).toFixed(3)]; }"""
    a = pg.evaluate(INK, pg.get_attribute('#sgFileImg', 'src')); print('서명 결과(너비 · 높이 · 잉크 비율):', a); assert 1.7 < a[0] / a[1] < 2.6 and 0.05 < a[2] < 0.4, '그늘이 남지 않고 여백이 잘림'
    assert pg.get_attribute('#sgInImg', 'src') == pg.get_attribute('#sgFileImg', 'src')
    lv = []
    for k in (0, 2, 1): pg.click(f'[data-sgl="{k}"]'); pg.wait_for_timeout(200); lv.append(pg.evaluate(INK, pg.get_attribute('#sgFileImg', 'src'))[2])
    print('바탕 지우기 약하게 · 강하게 · 보통:', lv); assert lv[0] >= lv[2] >= lv[1]
    pg.click('#sgOk'); pg.wait_for_timeout(500); s = pg.evaluate("[work.roster[0].sig.slice(0, 14), work.roster[0].sigSrc, !!work.roster[1].sig]"); print('서명 저장:', s); assert s == ['data:image/png', 'file', False]
    # 저장된 서명 다시 다듬기, 마우스로 그리기 탭으로 오가기
    pg.click(SG(0)); pg.wait_for_timeout(300); assert pg.is_visible('#sgCv') and not pg.is_visible('#sgPick'); pg.click('[data-sgm=file]'); pg.wait_for_timeout(500); assert pg.is_visible('#sgWork')
    pg.click('#sgOk'); pg.wait_for_timeout(200); assert '바뀐 것이 없습니다' in pg.inner_text('#sgMsg'); n = len(dlg); pg.click('#sgNo'); pg.wait_for_timeout(200); assert len(dlg) == n and not pg.evaluate("$('tmDlg').open")
    # 6) 잘못 놓기: 칸 밖 그림 · 한 칸에 두 파일
    one = ('a.png', 'image/png', data(scan)); drag([one], '#rosCur h3'); drop('#rosCur h3', 300); print('칸 밖:', pg.inner_text('#msg')); assert '칸에 놓아' in pg.inner_text('#msg') and not pg.evaluate("$('tmDlg').open")
    drag([one, one], BK(0)); drop(BK(0), 300); print('두 파일:', pg.inner_text('#msg')); assert '하나씩' in pg.inner_text('#msg') and not pg.evaluate("$('tmDlg').open")
    # 강사 카드(PDF): 칸 밖에 놓으면 예전처럼 강사 카드로, 엑셀을 끌 때는 칸이 드러나지 않음
    card = ('card_a.pdf', 'application/pdf', base64.b64encode(open(os.path.join(FIX, 'card_a.pdf'), 'rb').read()).decode())
    drag([card], '#rosCur h3'); assert '강사 카드' in pg.inner_text('#overlayText'); drop('#rosCur h3'); pg.wait_for_selector('#tmDlg.cardd[open]', timeout=30000); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    if pg.evaluate("$('tmDlg').open"): pg.evaluate("$('tmDlg').close()")
    drag([('a.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'AAAA')], '#rosCur h3'); assert pg.evaluate("[document.body.classList.contains('drag-ros'), $('overlay').className]") == [False, 'on']; pg.evaluate('dragOff()')
    # PDF를 통장 칸에 놓으면 첫 쪽
    drag([card], BK(0)); drop(BK(0), 2500); assert pg.is_visible('#bsWork') and '홍길동' in pg.inner_text('#bsTitle'); pg.click('#bsNo'); pg.wait_for_timeout(200)
    # 7) 좁은 창 · 낮은 창: 넘치지 않고 [저장]이 늘 보임
    for w, h in ((1366, 620), (390, 780)):
        pg.set_viewport_size({'width': w, 'height': h}); pg.evaluate("bkDlg(work.roster[1])"); pg.wait_for_timeout(700)
        s = pg.evaluate("(()=>{ const d = $('tmDlg'); const o = $('bsOk').getBoundingClientRect(); return [d.scrollWidth - d.clientWidth, o.bottom <= innerHeight && o.right <= innerWidth]; })()"); print(f'{w}x{h}:', s); assert s[0] <= 0 and s[1]
        pg.screenshot(path=os.path.join(OUT, f'crop_{w}.png')); pg.click('#bsNo'); pg.wait_for_timeout(150)
    print('errors', errs); assert not errs; b.close()
finally: srv.kill()
