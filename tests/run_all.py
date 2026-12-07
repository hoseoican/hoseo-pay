#!/usr/bin/env python3
"""회귀 시험 모두 돌리기:  python3 tests/run_all.py [index.html 이 있는 폴더]
각 시험은 화면을 실제로 열어 기능을 눌러 보고 결과를 출력한다. 통과 = 오류로 끝나지 않고, 마지막 줄의 화면 오류 목록이 비어 있음(errors [])."""
import glob, os, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[1:2]
fails = []
for f in sorted(glob.glob(os.path.join(HERE, 't_*.py'))):
    t0 = time.time(); n = os.path.basename(f)
    try:
        r = subprocess.run([sys.executable, f, *args], capture_output=True, text=True, timeout=300)
        out = (r.stdout or '').strip().splitlines(); last = out[-1] if out else ''
        ok = r.returncode == 0 and 'Traceback' not in (r.stderr or '') and (not last.startswith('errors') or last.rstrip().endswith('[]'))
    except subprocess.TimeoutExpired:
        ok, last, r = False, '시간 초과', None
    print(f"{'통과' if ok else '실패'}  {n:<16} {time.time() - t0:5.1f}초  {'' if ok else (last or (r.stderr.strip().splitlines() or [''])[-1] if r else last)}")
    if not ok: fails.append(n)
print(f"\n{'모두 통과' if not fails else '실패 ' + str(len(fails)) + '개: ' + ', '.join(fails)}")
sys.exit(1 if fails else 0)
