"""초기 설정 SQL(19a)을 PostgreSQL(PGlite)로 실제 실행: 두 번 실행해도 됨, 로그인 안 한 요청 · 목록에 없는 계정은 아무것도 못 함,
초기 비밀번호 상태는 자료를 못 읽고 비밀번호를 바꿔야 풀림, 담당자는 접근 사업 + 공용만 읽고 씀(다른 사업으로 옮기기도 안 됨),
열람자는 읽기만, 사업 설정표(@cfg)는 직원 누구나 읽고 관리자만 씀, 직원 목록은 관리자 함수로만 바뀜, 마지막 관리자 보호, 사용 중지 · 초기화가 바로 반영됨"""
import json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
r = subprocess.run(['node', os.path.join(HERE, 'sql_check.mjs')], capture_output=True, text=True, timeout=240, cwd=HERE)
if r.returncode: print(r.stderr[-2000:]); sys.exit(1)
o = json.loads(r.stdout.strip().splitlines()[-1]); print(o)
RLS, DENY = 'ERR row-level security', 'ERR permission denied'
want = dict(open0=True, anonRead=DENY, claim=1, claim2='ERR PAY_NOT_EMPTY', open1=False, addByOut='ERR PAY_ADMIN_ONLY', addEd=1, addVw=1, admIns=3,
  edBefore=0, pwSame='ERR PAY_SAME_PW', pwDone=1, edRead=2, edInsNb=1, edInsAisw=RLS, edUpdAisw=0, edMove=RLS, edDelAisw=0, edStaff=1,
  edSetSelf='ERR PAY_ADMIN_ONLY', edDirect=DENY, vwRead=4, vwIns=RLS, vwUpd=0, vwDel=0, vwMeta=1, outRead=0, outIns=RLS, outStaff=0,
  admRead=4, admStaff=3, lastAdmin='ERR PAY_LAST_ADMIN', stop=1, edStopped=0, edBoth=4, reset=1, edAfterReset=0, resetPwOk=True,
  cfgAdm=1, cfgEdRead=1, cfgVwRead=1, cfgOutRead=0, cfgEdUpd=0, cfgEdIns=RLS, cfgAdmUpd=1)
bad = {k: (o.get(k), v) for k, v in want.items() if o.get(k) != v}
assert not bad and o['addDup'].startswith('ERR duplicate'), bad
print('errors []')
