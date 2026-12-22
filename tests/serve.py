"""회귀 시험 공통: 로컬 서버 + CDN 라이브러리(XLSX·ExcelJS·JSZip·pdf.js)를 tests/node_modules 의 파일로 대신 넣는다.
라이브러리 위치를 바꾸려면 환경 변수 HOSEO_LIBS=…/node_modules"""
import os, sys, subprocess, time
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
FIX = os.path.join(HERE, 'fixtures')
L = os.environ.get('HOSEO_LIBS') or os.path.join(HERE, 'node_modules')
LIBS = {'xlsx': os.path.join(L, 'xlsx/dist/xlsx.full.min.js'), 'exceljs': os.path.join(L, 'exceljs/dist/exceljs.min.js'), 'jszip': os.path.join(L, 'jszip/dist/jszip.min.js')}
def target():   # 시험할 폴더(index.html 이 있는 곳): 인수가 없으면 저장소 루트
    return sys.argv[1] if len(sys.argv) > 1 else ROOT
def start(d, port):
    p = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '-d', d], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1); return p
def route(ctx, gate=False, upd=False, tour=False):
    # gate=False: 로그인 화면(19c)을 끄고 시험(대부분의 시험은 데이터베이스 없이 이 PC 자료만으로 기능을 확인)
    if not gate: ctx.add_init_script('window.__TEST_NO_GATE = true')
    # upd=False: 「새로 바뀐 점」 카드(19e)가 단추를 가리지 않게 지금 판을 확인한 것으로(t_updates만 upd=True)
    if not upd:
        import json as _j
        v = _j.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'version.json')))['v']
        ctx.add_init_script(f"try {{ localStorage.setItem('updSeen', {_j.dumps(v)}) }} catch (e) {{}}")
    # tour=False: 처음 한 번 뜨는 「따라 하기」(23b)가 화면을 막지 않게 이미 본 것으로(t_guide만 직접 띄움)
    if not tour: ctx.add_init_script("try { localStorage.setItem('hp_tour', '1') } catch (e) {}")
    def h(r):
        u = r.request.url
        for k, f in LIBS.items():
            if '/' + k + '@' in u: return r.fulfill(path=f, content_type='application/javascript')
        if '/pdfjs-dist@' in u:   # 강사 카드(PDF) 읽기: build/pdf.min.js · build/pdf.worker.min.js · cmaps/ · standard_fonts/
            rest = u.split('/pdfjs-dist@', 1)[1].split('/', 1)[1].split('?')[0]
            f = os.path.join(L, 'pdfjs-dist', rest)
            if not os.path.isfile(f): return r.fulfill(status=404, body='')
            return r.fulfill(path=f, content_type='application/javascript' if f.endswith('.js') else 'application/octet-stream', headers={'Access-Control-Allow-Origin': '*'})
        r.abort()
    ctx.route('https://cdn.jsdelivr.net/**', h)
