"""시험용 가짜 Supabase: 화면이 보내는 요청(auth · rest · rpc)을 가로채 메모리 표로 답함.
권한 규칙은 초기 설정 SQL(19a)과 같은 뜻으로 흉내 냄 — 실제 SQL 자체는 t_dbsql.py가 PostgreSQL(PGlite)로 따로 확인.
쓰기: S = Supa(); ctx.route(S.URL + '/**', S.handle)"""
import json, re, uuid
from urllib.parse import urlparse, parse_qs
class Supa:
    URL = 'https://fakeprojectid0000abcd.supabase.co'
    def __init__(self):
        self.T = {'pay_apps': {}, 'pay_cvs': {}, 'pay_meta': {}, 'pay_store': {}}
        self.users = {}     # email → {id, pw}
        self.staff = {}     # uid → {uid, name, role, biz, active, must_change, init_pw}
        self.tokens = {}    # token → uid
        self.signup = True; self.denied = 0; self.log = []; self.down = False   # down = 서버에 닿지 않음(오프라인 시험)
    # --- 권한(19a의 pay_read · pay_write 와 같은 뜻) ---
    def me(self, uid): return self.staff.get(uid)
    def ok(self, uid): m = self.me(uid); return bool(m and m['active'] and not m['must_change'])
    def admin(self, uid): return self.ok(uid) and self.me(uid)['role'] == 'admin'
    def read(self, uid, b): return self.ok(uid) and (self.me(uid)['role'] == 'admin' or not b or b.startswith('@') or b in self.me(uid)['biz'])   # '@…'(사업 설정표 등)는 모두 읽고 관리자만 씀 — 실제 SQL(19a)과 같게
    def write(self, uid, b): return self.ok(uid) and (self.me(uid)['role'] == 'admin' or (self.me(uid)['role'] == 'editor' and (not b or b in self.me(uid)['biz'])))
    def biz_of(self, t, row): return row.get('biz', '') if t in ('pay_apps', 'pay_store') else ''
    def handle(self, r):
        if self.down: return r.abort()
        q = r.request; u = urlparse(q.url); qs = parse_qs(u.query); path = u.path
        def js(o, st=200): r.fulfill(status=st, content_type='application/json', body=json.dumps(o), headers={'Access-Control-Allow-Origin': '*'})
        def err(msg, st=400, code=''): js({'message': msg, 'code': code}, st)
        if q.method == 'OPTIONS': return r.fulfill(status=204, headers={'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*'})
        body = json.loads(q.post_data) if q.post_data else None
        tok = (q.headers.get('authorization') or '')[7:]; uid = self.tokens.get(tok)
        self.log.append((q.method, path))
        def session(x):
            t = uuid.uuid4().hex; self.tokens[t] = x['id']
            return {'access_token': t, 'refresh_token': 'r' + t, 'expires_in': 3600, 'user': {'id': x['id']}}
        # --- auth ---
        if path == '/auth/v1/settings': return js({'disable_signup': not self.signup})
        if path == '/auth/v1/signup':
            if not self.signup: return err('Signups not allowed for this instance', 422, 'signup_disabled')
            if body['email'] in self.users: return err('User already registered', 422, 'user_already_exists')
            x = self.users[body['email']] = {'id': str(uuid.uuid4()), 'pw': body['password']}
            return js(session(x))
        if path == '/auth/v1/token':
            if qs.get('grant_type') == ['refresh_token']:
                return js(session({'id': uid})) if uid else err('Invalid Refresh Token', 400)
            x = self.users.get(body['email'])
            if not x or x['pw'] != body['password']: return err('Invalid login credentials', 400, 'invalid_credentials')
            return js(session(x))
        if path == '/auth/v1/user' and q.method == 'PUT':
            if not uid: return err('JWT expired', 401)
            x = next(v for v in self.users.values() if v['id'] == uid)
            if x['pw'] == body['password']: return err('New password should be different from the old password.', 422, 'same_password')
            # Supabase 「Secure password change」 켬: 지금 비밀번호 필요
            if body.get('current_password') != x['pw']: return err('Current password required when setting new password.', 400, 'current_password_required')
            x['pw'] = body['password']; return js({'id': uid})
        # --- rpc ---
        if path.startswith('/rest/v1/rpc/'):
            fn = path.rsplit('/', 1)[1]; a = body or {}; st = self.staff
            pub = lambda m: {k: v for k, v in m.items()} if m else None
            if fn == 'pay_setup_open': return js(not st)
            if not uid: return err('JWT expired', 401, 'PGRST301')
            if fn == 'pay_me': return js(pub(self.me(uid)))
            if fn == 'pay_claim_admin':
                if st: return err('PAY_NOT_EMPTY', 400, 'P0001')
                st[uid] = {'uid': uid, 'name': a['p_name'], 'role': 'admin', 'biz': [], 'active': True, 'must_change': False, 'init_pw': None}; return js(pub(st[uid]))
            if fn == 'pay_pw_done':
                m = self.me(uid); x = next(v for v in self.users.values() if v['id'] == uid)
                if m['init_pw'] and x['pw'] == m['init_pw']: return err('PAY_SAME_PW', 400, 'P0001')
                m['must_change'] = False; m['init_pw'] = None; return js(pub(m))
            if not self.admin(uid): return err('PAY_ADMIN_ONLY', 400, 'P0001')
            if fn == 'pay_staff_add':
                if any(m['name'] == a['p_name'] for m in st.values()): return err('duplicate key value violates unique constraint "pay_staff_name_key"', 409, '23505')
                st[a['p_uid']] = {'uid': a['p_uid'], 'name': a['p_name'], 'role': a['p_role'], 'biz': a['p_biz'] or [], 'active': True, 'must_change': True, 'init_pw': a['p_init']}; return js(pub(st[a['p_uid']]))
            m = st.get(a.get('p_uid'))
            if not m: return err('PAY_NO_USER', 400, 'P0001')
            kill = lambda: [self.tokens.pop(t) for t in [t for t, i in self.tokens.items() if i == m['uid']]]
            if fn == 'pay_staff_set':
                if (a['p_role'] != 'admin' or not a['p_active']) and not any(x['uid'] != m['uid'] and x['role'] == 'admin' and x['active'] for x in st.values()): return err('PAY_LAST_ADMIN', 400, 'P0001')
                m.update(role=a['p_role'], biz=a['p_biz'] or [], active=a['p_active'])
                if not a['p_active']: kill()
                return js(pub(m))
            if fn == 'pay_staff_reset':
                next(v for v in self.users.values() if v['id'] == m['uid'])['pw'] = a['p_init']; m.update(must_change=True, init_pw=a['p_init']); kill(); return js(pub(m))
            return err('Could not find the function', 404, 'PGRST202')
        # --- 표 ---
        if not uid: self.denied += 1; return err('JWT expired', 401, 'PGRST301')
        t = path.rsplit('/', 1)[1]
        if t == 'pay_staff':
            if q.method != 'GET': return err('permission denied for table pay_staff', 403, '42501')
            rows = [m for m in self.staff.values() if m['uid'] == uid or self.admin(uid)]
            return js(sorted(rows, key=lambda m: m['name']))
        tb = self.T[t]; pk = 'k' if t == 'pay_meta' else 'id'; ids = None
        if 'id' in qs: v = qs['id'][0]; ids = [v[3:]] if v.startswith('eq.') else re.match(r'in\.\((.*)\)', v).group(1).split(',')
        if 'k' in qs: ids = [qs['k'][0][3:]]
        can_r = lambda row: self.read(uid, self.biz_of(t, row)); can_w = lambda row: self.write(uid, self.biz_of(t, row))
        if q.method == 'GET':
            rows = [tb[i] for i in sorted(tb) if (ids is None or i in ids) and can_r(tb[i])]
            off = int(qs.get('offset', ['0'])[0]); rows = rows[off:off + int(qs.get('limit', ['100000'])[0])]
            sel = qs.get('select', ['*'])[0]
            if sel != '*': rows = [{k: x.get(k) for k in sel.split(',')} for x in rows]
            return js(rows)
        if q.method == 'POST':
            b = body if isinstance(body, list) else [body]; pref = q.headers.get('prefer', ''); new = []
            if any(not can_w(x) or (x[pk] in tb and not can_w(tb[x[pk]])) for x in b): self.denied += 1; return err('new row violates row-level security policy', 403, '42501')
            for x in b:
                if 'ignore-duplicates' in pref and x[pk] in tb: continue
                tb[x[pk]] = {**tb.get(x[pk], {}), **x}; new.append({'id': x[pk]})
            return js(new if 'representation' in pref else None, 201)
        if q.method == 'PATCH':   # 조건(id · rev)이 맞고 쓸 수 있는 행만
            hit = [i for i in ids if i in tb and can_w(tb[i]) and ('rev' not in qs or tb[i]['rev'] == qs['rev'][0][3:])]
            if any(not can_w({**tb[i], **body}) for i in hit): self.denied += 1; return err('new row violates row-level security policy', 403, '42501')
            for i in hit: tb[i] = {**tb[i], **body}
            return js([{'id': i} for i in hit])
        if q.method == 'DELETE':
            for i in ids or []:
                if i in tb and can_w(tb[i]): tb.pop(i)
            return js(None, 204)
