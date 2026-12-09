"""개인별 지급신청서(한글): 넣을 서류 고르기 + 강사 카드 서명 넣기 + 시간 두 구간(2시간) 산출근거
가짜 강사 카드(fixtures/card_a·c.pdf)로 명부를 만들고 수업을 넣은 뒤 hwpx를 받아 안을 검사"""
import sys, os, re, zipfile, io; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import xml.etree.ElementTree as ET
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv = start(target(), 8783)
HP = '{http://www.hancom.co.kr/hwpml/2011/paragraph}'
def tops(x): return [c for c in ET.fromstring(x) if c.tag == HP + 'p']
def ptext(p): return ''.join(t.text or '' for t in p.iter(HP + 't'))
def check(buf, label):
  z = zipfile.ZipFile(io.BytesIO(buf)); names = z.namelist()
  assert names[0] == 'mimetype' and z.getinfo('mimetype').compress_type == 0, names[:2]
  secs = sorted([n for n in names if re.match(r'Contents/section\d+\.xml$', n)], key=lambda n: int(re.findall(r'\d+', n)[0]))
  head = z.read('Contents/header.xml').decode(); hpf = z.read('Contents/content.hpf').decode()
  for n in secs + ['Contents/header.xml', 'Contents/content.hpf']: ET.fromstring(z.read(n))   # 모두 올바른 XML
  sc = int(re.search(r'secCnt="(\d+)"', head).group(1))
  bins = [n for n in names if n.startswith('BinData/')]
  items = re.findall(r'<opf:item id="([^"]+)" href="(BinData/[^"]+)"', hpf)
  X = [z.read(n).decode() for n in secs]
  pics = sum(x.count('<hp:pic ') for x in X); refs = re.findall(r'binaryItemIDRef="([^"]+)"', ''.join(X))
  first = [(ptext(tops(x)[0])[:12], [p.get('pageBreak') for p in tops(x) if ptext(p).strip() or p.find('.//' + HP + 'tbl') is not None][:1]) for x in X]
  print(f'[{label}] 구역 {len(secs)}(secCnt {sc}) · 그림 {pics} · BinData {bins} · 목록 {items} · 구역 첫 내용 쪽나눔 {[f[1] for f in first]}')
  assert sc == len(secs) and all(r in [i for i, _ in items] for r in refs) and len(bins) == len(items)
  for _, h in items: assert h in names
  for f in first: assert f[1] != ['1'], first   # 구역 맨 앞 빈 쪽 없음
  return z, X, head
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1500, 'height': 1000}, accept_downloads=True); route(ctx); pg = ctx.new_page(); errs = []; dlg = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dlg.append(d.message[:120]), d.accept()))
    pg.goto('http://localhost:8783/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ localStorage.setItem('biz','nb'); setMode('edit'); await new Promise(r=>setTimeout(r,300)); }""")
    pg.set_input_files('#cardFile', [os.path.join(FIX, 'card_a.pdf'), os.path.join(FIX, 'card_c.pdf')])
    pg.wait_for_selector('#tmDlg.cardd[open]', timeout=30000); pg.click('#cdOk'); pg.wait_for_timeout(800)
    pg.evaluate("""()=>{ work.lessons['2026-11']=[{name:'홍길동',school:'호서대학교 KTX캠퍼스 203호',program:'[창의과학] 가나다 과학 교실',dates:'20, 21',time:'08:30~09:30, 16:30~17:30',amt:'',per:'',sName:'김철수',sDates:'',sTime:'',sAmt:''}];
      work.ym='2026-11'; saveWork(); render(); }""")
    pg.wait_for_timeout(500); pg.click('#navReview'); pg.wait_for_timeout(700)
    pg.evaluate("(()=>{ const r=document.querySelector('#modes input[value=\"app\"]'); r.checked=true; r.dispatchEvent(new Event('change')); })()"); pg.wait_for_timeout(900)
    print('체크 칸:', pg.eval_on_selector_all('#hwOutRow .hw-parts label', 'a=>a.map(l=>l.innerText.trim()+(l.querySelector("input").checked?"✓":"")+(l.classList.contains("na")?"(없음)":""))'), pg.inner_text('#hwPartsN'))
    def get(how, label):
      with pg.expect_download(timeout=30000) as d: pg.evaluate(f"exportHwpOut('{how}')")
      f = os.path.join(OUT, 'hwparts_' + label + os.path.splitext(d.value.suggested_filename)[1]); d.value.save_as(f)
      print(f'{label}: {d.value.suggested_filename} | {pg.inner_text("#msg")[:120]}'); return open(f, 'rb').read()
    # 1) 모두 + 서명, 사람마다 파일 (신청일 → 동의서 날짜)
    pg.evaluate("$('appDate').value='2026-11-20'; $('appDate').dispatchEvent(new Event('change'))")
    zb = get('each', '모두')
    zz = zipfile.ZipFile(io.BytesIO(zb)); print('묶음:', zz.namelist())
    print('확인 창:', [m for m in dlg if '서명' in m][-1:])
    for n in zz.namelist():
      z, X, head = check(zz.read(n), n)
      s0 = X[0]; alltxt = ''.join(ptext(pp) for x in X for pp in ET.fromstring(x).iter(HP + 'p'))
      basis = re.findall(r'(?:주강사|보조강사) [\d,]+원 \* \d시간 \* \d일 = [\d,]+원', alltxt)
      print('  산출근거:', basis, '| 동의서 이름:', bool(re.search(r'"을"  (홍 길 동|김 철 수) {6,14}\(인\)', alltxt)))
      dts = re.findall(r'20\d\d년 *\d*월 *\d*일', alltxt); print('  날짜 줄:', dts)
      assert '2026년 11월 20일' in dts and not any(re.search(r'월\s+일', d) for d in dts), dts
      assert basis and all('2시간' in x for x in re.findall(r'\* \d시간', alltxt)), basis
      new_pr = re.findall(r'<hh:paraPr id="(\d+)"[^>]*>\s*<hh:align horizontal="RIGHT"', head)
      assert re.search(r'<hh:paraProperties itemCnt="(\d+)"', head)
      if n.startswith('홍길동'):
        assert len(re.findall(r'<hp:pic ', ''.join(X))) == 2, '신청서·동의서 서명 2곳'
        gaps = [len(g) for g in re.findall(r'홍 길 동( +)\(인\)', alltxt)]; print('  이름과 (인) 사이 칸:', gaps)
        assert len(gaps) >= 2 and all(6 <= g <= 14 for g in gaps)   # 신청서·동의서(표 안 문단은 바깥 문단 글자에도 들어가 두 번 셈)
        # 신청서(본문): 가로 종이 기준·세로 문단 기준, 종이 오른쪽 여백선(185mm) 근처, 이름 쪽으로 넘지 않음
        # 동의서(표 칸 안): 가로·세로 문단 기준, 서명 가운데가 「(인)」 위(줄 오른쪽 여백 6mm로 「(인)」을 안쪽으로)
        for si, x in enumerate(X):
          for m in re.finditer(r'<hp:curSz width="(\d+)"[\s\S]*?flowWithText="(\d)"[\s\S]*?vertRelTo="(\w+)" horzRelTo="(\w+)"[^>]*horzOffset="(-?\d+)"', x):
            w, fl, vr, hr, off = int(m.group(1)), m.group(2), m.group(3), m.group(4), int(m.group(5))
            print(f'  서명(구역 {si}): 세로 {vr} · 가로 {hr} · 왼쪽 {off/283.46:.1f}mm ~ 오른쪽 {(off+w)/283.46:.1f}mm · 너비 {w/283.46:.1f}mm')
            assert vr == 'PARA' and 15 * 283.46 < w <= 20 * 283.47
            if si == 0: assert hr == 'PAPER' and fl == '0' and 182 < (off + w) / 283.46 < 189
            else:
              Rr = 500 + 43660 - 1701; mid = off + w / 2   # 기본 양식 동의서 줄: 「(인)」 오른쪽 끝(10pt, 「(인)」 너비 약 1.6자)
              print(f'    「(인)」 오른쪽 끝 {Rr/283.46:.1f}mm · 서명 가운데 {mid/283.46:.1f}mm · 서명 오른쪽 끝 {(off+w)/283.46:.1f}mm (줄 끝 {(Rr+1701)/283.46:.1f}mm)')
              assert hr == 'PARA' and fl == '1' and Rr - 1700 <= mid <= Rr and off + w <= Rr + 1701 + 284
        assert re.search(r'<hc:right[^>]*value="2201"', head), '동의서 줄 오른쪽 여백 500+1701'
        open(os.path.join(OUT, 'hwparts_홍길동.hwpx'), 'wb').write(zz.read(n))
      else:
        assert '<hp:pic ' not in ''.join(X), '서명 없는 강사는 그림 없음'
    # 2) 신청서 + 동의서만 (이력서·통장 사본 뺌), 한 파일
    pg.evaluate("$('hwOutCv').checked=false; $('hwOutCv').dispatchEvent(new Event('change')); $('hwOutBank').checked=false; $('hwOutBank').dispatchEvent(new Event('change'))")
    print('고른 수:', pg.inner_text('#hwPartsN'), '| 기억:', pg.evaluate("localStorage.getItem('hwOutParts')"))
    z, X, head = check(get('one', '신청서동의서'), '신청서+동의서 한 파일')
    t = [' | '.join(ptext(pp)[:14] for pp in tops(x) if ptext(pp).strip() or pp.find('.//' + HP + 'tbl') is not None) for x in X]
    print('  구역별 내용:', [s[:90] for s in t])
    assert len(X) == 4 and not any('이력서' == ptext(pp).strip() for x in X for pp in tops(x)) and not any('통장 사본' in ptext(pp) for x in X for pp in tops(x))
    # 3) 이력서만 → 신청서 구역은 통째로 빠짐
    pg.evaluate("for (const [i,v] of [['hwOutApp',false],['hwOutCv',true],['hwOutAgree',false]]) { $(i).checked=v; $(i).dispatchEvent(new Event('change')); }")
    z, X, head = check(get('one', '이력서만'), '이력서만')
    assert len(X) == 2 and all('인건비 지급 신청서' not in x for x in X)
    # 4) 하나도 안 고르면 만들지 않음
    pg.evaluate("$('hwOutCv').checked=false; $('hwOutCv').dispatchEvent(new Event('change'))")
    n0 = len(dlg); pg.evaluate("exportHwpOut('one')"); pg.wait_for_timeout(500)
    print('아무것도 안 고름:', dlg[n0:], '|', pg.inner_text('#hwPartsN'))
    assert any('하나 이상' in m for m in dlg[n0:])
    # 5) 시간대가 다르면 일시 아래 칸으로: 같은 날 오전·오후 두 시간대 + 22일은 09:00~12:00
    pg.evaluate("for (const i of ['hwOutApp','hwOutCv','hwOutBank','hwOutAgree']) { $(i).checked=true; $(i).dispatchEvent(new Event('change')); }")
    pg.evaluate("(()=>{ const r=document.querySelector('#modes input[value=\"edit\"]'); r.checked=true; r.dispatchEvent(new Event('change')); })()"); pg.wait_for_timeout(500)
    pg.evaluate("""()=>{ work.lessons['2026-11'].push({name:'홍길동',school:'호서대학교 KTX캠퍼스 203호',program:'[창의과학] 가나다 과학 교실',dates:'22',time:'09:00~12:00',amt:'',per:'',sName:'',sDates:'',sTime:'',sAmt:''}); saveWork(); render(); }""")
    pg.wait_for_timeout(400); pg.click('#navReview'); pg.wait_for_timeout(700)
    pg.evaluate("(()=>{ const r=document.querySelector('#modes input[value=\"app\"]'); r.checked=true; r.dispatchEvent(new Event('change')); })()"); pg.wait_for_timeout(900)
    zz = zipfile.ZipFile(io.BytesIO(get('each', '시간대')))
    for n in zz.namelist():
      x = zipfile.ZipFile(io.BytesIO(zz.read(n))).read('Contents/section0.xml').decode()
      cells = [''.join(t.text or '' for t in tc.iter(HP + 't')) for tc in ET.fromstring(x).iter(HP + 'tc')]
      i = cells.index('일 시'); rows = [c for c in cells[i + 1:i + 11] if c != '장 소']
      print(' ', n, '일시 칸:', rows[:9])
      if n.startswith('홍길동'):
        assert rows[:9] == ['(11월) 20, 21일', '08:30~09:30', '호서대학교 KTX캠퍼스 203호', '(11월) 20, 21일', '16:30~17:30', '호서대학교 KTX캠퍼스 203호', '(11월) 22일', '09:00~12:00', '호서대학교 KTX캠퍼스 203호'], rows
    # 5-2) 이번만 바꿔 넣기: 기안명(내용 첫 줄) · 장소 · 산출근거 → 모든 사람 같은 문구, 만들기 전 확인, 모두 지우기(확인), 저장 안 함
    def cellsOf(buf, who):
      zz = zipfile.ZipFile(io.BytesIO(buf)); n = [x for x in zz.namelist() if x.startswith(who)][0]
      x = zipfile.ZipFile(io.BytesIO(zz.read(n))).read('Contents/section0.xml').decode()
      tt = lambda t: (t.text or '') + ''.join(('\n' if c.tag == HP + 'lineBreak' else '') + (c.tail or '') for c in t)   # 줄 바꿈(lineBreak) 포함
      return ['\n'.join(''.join(tt(t) for t in pp.iter(HP + 't')) for pp in tc.iter(HP + 'p')) for tc in ET.fromstring(x).iter(HP + 'tc')]
    val = lambda C, lab: C[C.index(lab) + 1]
    pg.click('#hwOnceBtn'); pg.wait_for_timeout(100)
    assert pg.evaluate("!$('hwOnceBox').hidden && $('hwOnceBadge').hidden && $('hwOnceGian').disabled")
    pg.check('#hwOnceGianOn'); gian = pg.input_value('#hwOnceGian'); print('기안명 기본값:', gian, '| 표시:', pg.inner_text('#hwOnceBadge'))
    assert gian == '11월 집합교육' and pg.inner_text('#hwOnceBadge') == '이번만 적용 중 · 기안명'
    C = cellsOf(get('each', '이번만1'), '홍길동'); print('  내용:', repr(val(C, '내 용')), '| 확인 창:', [m for m in dlg if '이번만' in m][-1:])
    assert val(C, '내 용').split('\n')[:2] == ['11월 집합교육', '앵커 초등돌봄·교육 주강사 업무'] and '가나다 과학 교실' in val(C, '내 용')
    assert '이번만 바꿔 넣기' in dlg[-1] and '2명 모두' in dlg[-1]
    pg.fill('#hwOncePlace', '호서대학교 가상관'); pg.fill('#hwOnceBasis', '시험 산출근거'); pg.fill('#hwOnceContent', '시험 내용 문구'); pg.fill('#hwOnceTime', '10:00~12:00')
    print('표시:', pg.inner_text('#hwOnceBadge'))
    zb = get('each', '이번만2')
    for who in ('홍길동', '김철수'):
      C = cellsOf(zb, who); i = C.index('일 시'); rows = [c for c in C[i + 1:i + 11] if c != '장 소']
      print(' ', who, '| 내용:', repr(val(C, '내 용')), '| 산출근거:', val(C, '산출근거'), '| 일시 칸:', rows[:6])
      assert val(C, '내 용') == '11월 집합교육\n시험 내용 문구' and val(C, '산출근거') == '시험 산출근거'
      assert rows[1] == '10:00~12:00' and rows[2] == '호서대학교 가상관' and all(r in ('', '10:00~12:00', '호서대학교 가상관') or r.startswith('(11월)') for r in rows[:9])
    assert '이번만 바꿈: 기안명·내용·장소·시간·산출근거' in pg.inner_text('#msg'), pg.inner_text('#msg')
    pg.click('#hwOnceClear'); pg.wait_for_timeout(200)
    print('지운 뒤:', pg.evaluate("JSON.stringify(hwOnceGet())"), '| 확인:', dlg[-1][:30], '| 표시 숨김:', pg.evaluate("$('hwOnceBadge').hidden"))
    assert pg.evaluate("JSON.stringify(hwOnceGet())") == '{}' and '모두 지울까요' in dlg[-1]
    C = cellsOf(get('each', '이번만3'), '홍길동'); assert val(C, '내 용').startswith('앵커 초등돌봄·교육 주강사 업무') and '호서대학교 KTX캠퍼스 203호' in C
    pg.check('#hwOnceGianOn'); pg.fill('#hwOncePlace', '남는지 확인')
    # 6) 새로 고침 뒤 기억
    pg.reload(); pg.wait_for_timeout(1500)
    print('새로 고침 뒤:', pg.evaluate("HW_PARTS.map(([k,,id])=>k+':'+$(id).checked).join(' ')"), '| 서명:', pg.evaluate("$('hwOutSig').checked"))
    print('이번만 바꿔 넣기(새로 고침 뒤):', pg.evaluate("JSON.stringify(hwOnceGet())"))
    assert pg.evaluate("JSON.stringify(hwOnceGet())") == '{}'   # 저장하지 않음
    print('errors', errs); b.close()
finally: srv.kill()
