"""보조강사만 있는 수업 줄(주강사 칸 빔): 청구액·월별 수업 일수·신청서 산출근거·일시, 엑셀에서 수업 가져오기
가짜 자료만 씀"""
import sys, os, re, zipfile, io; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import xml.etree.ElementTree as ET
from serve import start, route, target, OUT, FIX
from playwright.sync_api import sync_playwright
srv = start(target(), 8787)
HP = '{http://www.hancom.co.kr/hwpml/2011/paragraph}'
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(accept_downloads=True); route(ctx); pg = ctx.new_page(); errs = []; dlg = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: (dlg.append(d.message[:100]), d.accept()))
    pg.goto('http://localhost:8787/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("""async()=>{ localStorage.setItem('biz','nb'); setMode('edit'); await new Promise(r=>setTimeout(r,300));
      work.ym='2026-11'; work.roster=[{name:'홍길동',jumin:'9001011234567'},{name:'김철수',jumin:'9505052345678'},{name:'이영희',jumin:'8802022345678'}];
      const T='08:30~09:30, 16:30~17:30', S='가상대학교 도서관';
      work.lessons['2026-11']=[
        {name:'홍길동',school:S,program:'가나다 과학 교실',dates:'6, 7',time:T,amt:'40,000',per:'',sName:'',sDates:'',sTime:'',sAmt:''},
        {name:'',school:S,program:'라마바 드론 교실',dates:'',time:'',amt:'',per:'',sName:'김철수',sDates:'6, 7',sTime:T,sAmt:'20,000'},
        {name:'',school:S,program:'라마바 드론 교실',dates:'',time:'',amt:'',per:'',sName:'이영희',sDates:'7',sTime:T,sAmt:'20,000'}];
      saveWork(); render(); }""")
    pg.wait_for_timeout(500)
    r = pg.evaluate(r"""(()=>{ const m=claimMap(); return {claim:[...m].map(([k,v])=>[k,v.tot,[...v.dates].join(',')]), has:hasLessons(), sum:document.getElementById('c-ssum')?.textContent,
       days:buildInternalWb().w.Sheets['월별 수업 일수'] && XLSX.utils.sheet_to_json(buildInternalWb().w.Sheets['월별 수업 일수'],{header:1,defval:''}).filter(r=>/^\d+$/.test(String(r[0])))} })()""")
    print('청구:', r['claim']); print('보조 합계 칸:', r['sum']); [print(' 월별:', x) for x in r['days']]
    assert sorted(r['claim']) == [['김철수', 80000, '6,7'], ['이영희', 40000, '7'], ['홍길동', 160000, '6,7']], r['claim']
    assert len(r['days']) == 3 and r['days'][1][1] == '' and r['days'][1][9] == '김철수' and r['days'][1][2] == '가상대학교 도서관'
    # 신청서(한글): 보조강사 산출근거·일시
    pg.click('#navReview'); pg.wait_for_timeout(700)
    pg.evaluate("(()=>{ const r=document.querySelector('#modes input[value=\"app\"]'); r.checked=true; r.dispatchEvent(new Event('change')); })()"); pg.wait_for_timeout(900)
    with pg.expect_download(timeout=30000) as d: pg.evaluate("exportHwpOut('each')")
    f = os.path.join(OUT, 'subonly.zip'); d.value.save_as(f); zz = zipfile.ZipFile(f)
    for n in zz.namelist():
      x = zipfile.ZipFile(io.BytesIO(zz.read(n))).read('Contents/section0.xml').decode()
      t = ''.join(e.text or '' for e in ET.fromstring(x).iter(HP + 't'))
      basis = re.findall(r'(?:주강사|보조강사) [\d,]+원 \* \d시간 \* \d일 = [\d,]+원', t)
      cells = [''.join(e.text or '' for e in tc.iter(HP + 't')) for tc in ET.fromstring(x).iter(HP + 'tc')]
      i = cells.index('일 시'); print(' ', n, basis, [c for c in cells[i + 1:i + 7] if c != '장 소'][:6])
      if n.startswith('김철수'): assert basis == ['보조강사 20,000원 * 2시간 * 2일 = 80,000원'], basis
      if n.startswith('이영희'): assert basis == ['보조강사 20,000원 * 2시간 * 1일 = 40,000원'], basis
    assert len(zz.namelist()) == 3
    print('errors', errs); assert not errs
    b.close()
finally: srv.kill()
