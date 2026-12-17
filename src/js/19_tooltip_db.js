/* ---------- 컴팩트 안내 툴팁 (.hint.tip 의 .tipbody 내용을 띄움) ---------- */
(() => {
  const pop = document.createElement('div');
  pop.id = 'tipPop';
  document.body.appendChild(pop);
  let cur = null;
  const show = el => {
    const b = el.querySelector('.tipbody');
    if (!b) return;
    cur = el;
    document.querySelectorAll('.hint.tip.open').forEach(x => x !== el && x.classList.remove('open'));
    el.classList.add('open');
    pop.innerHTML = b.innerHTML;
    pop.classList.remove('up');
    pop.style.left = '0px';
    pop.style.top = '0px';
    const r = (el.querySelector('.ti') || el).getBoundingClientRect(),
      pw = pop.offsetWidth,
      ph = pop.offsetHeight;
    const x = Math.max(12, Math.min(r.left + r.width / 2 - 20, innerWidth - pw - 12));
    let y = r.bottom + 9;
    if (y + ph > innerHeight - 8 && r.top - ph - 9 > 8) {
      y = r.top - ph - 9;
      pop.classList.add('up');
    }
    pop.style.left = x + 'px';
    pop.style.top = y + 'px';
    pop.style.setProperty('--ax', Math.max(10, Math.min(pw - 20, r.left + r.width / 2 - x - 5)) + 'px');
    pop.classList.add('show');
  };
  const hide = () => {
    pop.classList.remove('show');
    if (cur) cur.classList.remove('open');
    cur = null;
  };
  document.addEventListener('mouseover', e => {
    const t = e.target.closest && e.target.closest('.hint.tip');
    if (t && t !== cur) show(t);
    else if (!t && cur && !cur.matches(':focus')) hide();
  });
  document.addEventListener('focusin', e => {
    const t = e.target.closest && e.target.closest('.hint.tip');
    if (t) show(t);
  });
  document.addEventListener('focusout', e => {
    if (e.target === cur) hide();
  });
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('.hint.tip');
    if (t) {
      if (cur === t && pop.classList.contains('show')) hide();
      else show(t);
    } else hide();
  });
  addEventListener('scroll', hide, true);
  addEventListener('resize', hide);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') hide();
  });
})();
/* ---------- 데이터베이스(Supabase) 연동: 등록 신청서·강사 이력 + 작업 자료(19b)를 여러 PC가 함께 사용 ----------
   - 표: pay_apps(신청서 1건 = 1행), pay_cvs(강사 이력), pay_store(수기 입력·불러온 기안·처리 현황·양식 — 19b), pay_meta(암호 문구 확인용). 초기 설정 SQL은 DB_SQL
   - 권한: 모든 표에 RLS, 로그인한 직원(authenticated)만 읽기·쓰기, anon은 권한 없음. 프로젝트의 「새 사용자 가입」이 열려 있으면 연결 창에 경고(dbOpenCheck)
   - 서버에는 암호문만: 신청서·이력의 내용 전부(이름·생년월일·주민등록번호·계좌·금액 …)를 암호 문구에서 만든 키(AES-GCM)로 암호화해 secret 열에만 저장.
     평문으로 남는 것은 동기화에 필요한 행 id(무작위 해시)·biz·ym·kind·수정 시각뿐. 복호화는 각 PC 브라우저에서만(키는 서버로 가지 않음)
   - 예전 방식(이름 등 평문 열이 채워진 행)은 동기화할 때 암호문으로 다시 올리고 평문 열을 비움(dbLegacy)
   - 동기화: 이 PC에서 마지막으로 맞춘 상태(dbSynced)와 비교해 새로 생긴 것·바뀐 것·지운 것을 양쪽에 반영 */
const DB = { cfg: null, ses: null, key: null, mac: null, busy: false, again: false, timer: 0 };
const DB_SQL = `-- 호서대학교 강사료·자문료 통합 처리 시스템: Supabase 초기 설정 (SQL Editor에서 한 번 실행)
create table if not exists public.pay_apps (
  id text primary key, biz text not null, ym text not null, kind text not null,
  name text, birth text, role text, program text, place text, amt bigint,
  data jsonb not null, secret text,
  updated_at timestamptz not null default now(), updated_by text
);
create table if not exists public.pay_cvs (
  id text primary key, name text, data jsonb not null, secret text,
  updated_at timestamptz not null default now(), updated_by text
);
create table if not exists public.pay_meta ( k text primary key, v text not null );
-- 작업 자료(수기 입력 · 불러온 기안 · 처리 현황 · 양식): 행마다 암호문 하나, 한 행은 12MB까지
create table if not exists public.pay_store (
  id text primary key, rev text not null,
  secret text not null check (length(secret) < 12000000),
  updated_at timestamptz not null default now(), updated_by text
);
alter table public.pay_store enable row level security;
drop policy if exists "staff all" on public.pay_store;
create policy "staff all" on public.pay_store for all to authenticated using (true) with check (true);
grant select, insert, update, delete on public.pay_store to authenticated;
revoke all on public.pay_store from anon;
alter table public.pay_apps enable row level security;
alter table public.pay_cvs enable row level security;
alter table public.pay_meta enable row level security;
drop policy if exists "staff all" on public.pay_apps;
drop policy if exists "staff all" on public.pay_cvs;
drop policy if exists "staff all" on public.pay_meta;
create policy "staff all" on public.pay_apps for all to authenticated using (true) with check (true);
create policy "staff all" on public.pay_cvs for all to authenticated using (true) with check (true);
create policy "staff all" on public.pay_meta for all to authenticated using (true) with check (true);
grant select, insert, update, delete on public.pay_apps, public.pay_cvs, public.pay_meta to authenticated;
revoke all on public.pay_apps, public.pay_cvs, public.pay_meta from anon;
-- 내용은 모두 암호문(secret)이라 서버에서 이름·금액으로 모아 보는 표는 두지 않음 (예전 pay_monthly 보기는 지움)
drop view if exists public.pay_monthly;
`;
const dbTE = new TextEncoder(),
  dbTD = new TextDecoder();
const dbHex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const dbSha = async t => dbHex(await crypto.subtle.digest('SHA-256', dbTE.encode(t)));
// 키 순서와 상관없이 같은 내용이면 같은 글자열 (DB의 jsonb는 키 순서를 바꿈)
const dbStable = v =>
  v === null || v === undefined || typeof v !== 'object'
    ? JSON.stringify(v ?? null)
    : Array.isArray(v)
      ? '[' + v.map(dbStable).join(',') + ']'
      : '{' +
        Object.keys(v)
          .filter(k => v[k] !== undefined)
          .sort()
          .map(k => JSON.stringify(k) + ':' + dbStable(v[k]))
          .join(',') +
        '}';
async function dbKeys(pass, url) {
  const base = await crypto.subtle.importKey('raw', dbTE.encode(pass), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: dbTE.encode('hoseo-pay|' + url), iterations: 210000, hash: 'SHA-256' }, base, 512)
  );
  DB.key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  DB.mac = await crypto.subtle.importKey('raw', bits.slice(32), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}
// 바이트 → base64 (큰 자료도 되게 나눠서)
function dbB64(u) {
  let t = '';
  for (let i = 0; i < u.length; i += 0x8000) t += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(t);
}
async function dbEnc(obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12)),
    ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, DB.key, dbTE.encode(JSON.stringify(obj))));
  const u = new Uint8Array(12 + ct.length);
  u.set(iv);
  u.set(ct, 12);
  return dbB64(u);
}
async function dbDec(t) {
  const u = b64u8(t);
  return JSON.parse(dbTD.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, DB.key, u.slice(12))));
}
function dbSetSes(j) {
  DB.ses = j
    ? {
        access_token: j.access_token,
        refresh_token: j.refresh_token,
        exp: Date.now() + (j.expires_in || 3600) * 1000,
        email: (j.user && j.user.email) || (DB.ses && DB.ses.email) || ''
      }
    : null;
  lsSet('dbSes', JSON.stringify(DB.ses));
}
// Supabase가 돌려준 오류를 알아보기 쉬운 문구로 (원래 문구는 괄호 안에 남겨 문의할 때 쓰게 함)
function dbErr(status, j, path) {
  const raw = (j && (j.msg || j.message || j.error_description || j.error)) || `HTTP ${status}`;
  const code = String((j && (j.error_code || j.code)) || ''),
    t = raw + ' ' + code;
  let k = '';
  if (/invalid_credentials|Invalid login credentials/i.test(t)) k = '이메일 또는 비밀번호가 맞지 않습니다';
  else if (/email_not_confirmed|Email not confirmed/i.test(t))
    k = '이메일 인증이 끝나지 않은 계정입니다 — Supabase Authentication → Users에서 계정을 만들 때 「Auto Confirm User」를 체크하세요';
  else if (/secret API key|service_role/i.test(t)) k = 'secret 키는 브라우저에서 쓸 수 없습니다 — API Key에 publishable(또는 anon) 키를 넣으세요';
  else if (/Invalid API key|No API key|apikey/i.test(t))
    k = 'API Key가 맞지 않습니다 — Project Settings → API Keys의 publishable(또는 anon) 키를 넣으세요';
  else if (/refresh_token|Refresh Token/i.test(t) || (status === 400 && /grant_type=refresh_token/.test(path || '')))
    k = '로그인이 만료되었습니다 — 비밀번호를 다시 입력하고 [연결]을 누르세요';
  else if (/PGRST205|42P01|Could not find the table|does not exist/i.test(t))
    k = '표를 찾지 못했습니다 — [초기 설정 SQL 복사] 후 Supabase SQL Editor에서 실행하세요';
  else if (/42501|permission denied|row-level security/i.test(t)) k = '권한이 없습니다 — 초기 설정 SQL을 다시 실행하세요';
  else if (/PGRST301|PGRST302|JWT|token is expired/i.test(t)) k = '로그인이 만료되었습니다 — 비밀번호를 다시 입력하고 [연결]을 누르세요';
  else if (/over_request_rate_limit|rate limit/i.test(t) || status === 429) k = '요청이 너무 많습니다 — 잠시 뒤 다시 시도하세요';
  else if (status === 404) k = 'Project URL이 맞지 않습니다 — https://(프로젝트 ID).supabase.co 형식으로 넣으세요';
  else if (status === 413) k = '한 번에 올릴 자료가 너무 큽니다';
  else if (status >= 500) k = 'Supabase 서버 오류입니다 — 잠시 뒤 다시 시도하세요(프로젝트가 일시 중지되었으면 Supabase 관리 화면에서 다시 켜세요)';
  const e = new Error(k ? `${k} (${raw}${code && !raw.includes(code) ? ', ' + code : ''})` : raw);
  e.status = status;
  e.raw = raw;
  e.code = code;
  return e;
}
async function dbRefresh() {
  dbSetSes(
    await dbFetch('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: DB.ses.refresh_token }) }, false)
  );
}
async function dbFetch(path, opt = {}, auth = true, retried = false) {
  if (auth) {
    if (!DB.ses) throw new Error('로그인이 필요합니다 — [연결]을 눌러 다시 로그인하세요');
    if (DB.ses.exp - Date.now() < 60000) await dbRefresh();
  }
  let r;
  try {
    r = await fetch(DB.cfg.url + path, {
      ...opt,
      headers: {
        apikey: DB.cfg.key,
        'Content-Type': 'application/json',
        ...(auth ? { Authorization: 'Bearer ' + DB.ses.access_token } : {}),
        ...(opt.headers || {})
      }
    });
  } catch (e) {
    throw new Error('서버에 연결하지 못했습니다 — 인터넷 연결과 Project URL(https://(프로젝트 ID).supabase.co)을 확인하세요');
  }
  const t = await r.text();
  let j = null;
  try {
    j = t ? JSON.parse(t) : null;
  } catch (e) {}
  if (r.status === 401 && auth && !retried) {
    // PC 시계가 어긋나 토큰이 일찍 끝난 경우: 새 토큰으로 한 번만 다시
    const e = dbErr(r.status, j, path);
    if (/JWT|expired|PGRST30/i.test(e.raw + ' ' + e.code)) {
      await dbRefresh();
      return dbFetch(path, opt, auth, true);
    }
    throw e;
  }
  if (!r.ok) throw dbErr(r.status, j, path);
  return j;
}
// Project URL: 관리 화면 주소(supabase.com/dashboard/project/…)나 뒤에 붙은 /rest/v1 등도 받아 줌
function dbNormUrl(u) {
  u = String(u || '')
    .trim()
    .replace(/\s+/g, '');
  const m = u.match(/supabase\.com\/dashboard\/project\/([a-z0-9]{10,})/i);
  if (m) return `https://${m[1].toLowerCase()}.supabase.co`;
  if (/^[a-z0-9]{20}$/i.test(u)) return `https://${u.toLowerCase()}.supabase.co`; // 프로젝트 ID만 넣은 경우
  if (!/^https?:\/\//i.test(u) && /\.supabase\.co/i.test(u)) u = 'https://' + u;
  return u.replace(/\/(rest|auth)\/v1.*$/i, '').replace(/\/+$/, '');
}
// secret(service_role) 키는 RLS를 건너뛰므로 화면에 넣지 못하게 함
function dbKeyRole(k) {
  if (/^sb_secret_/.test(k)) return 'secret';
  if (/^sb_publishable_/.test(k)) return 'publishable';
  try {
    const p = JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return p.role || '';
  } catch (e) {
    return '';
  }
}
async function dbAll(table) {
  const out = [];
  for (let off = 0; ; off += 1000) {
    const rows = await dbFetch(`/rest/v1/${table}?select=*&order=id&limit=1000&offset=${off}`);
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}
// 바뀐 것만 받도록: 먼저 id와 표시(rev)만, 내용은 필요한 행만
async function dbMeta(table) {
  const out = [];
  for (let off = 0; ; off += 1000) {
    const rows = await dbFetch(`/rest/v1/${table}?select=id,rev&order=id&limit=1000&offset=${off}`);
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}
async function dbRows(table, ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += 20) out.push(...(await dbFetch(`/rest/v1/${table}?select=*&id=in.(${ids.slice(i, i + 20).join(',')})`)));
  return out;
}
// 큰 행이 섞여도 한 번에 보내는 양이 2MB쯤을 넘지 않게 나눔
function dbChunks(rows) {
  const out = [];
  let part = [],
    size = 0;
  for (const r of rows) {
    const n = (r.secret || '').length;
    if (part.length && (size + n > 2e6 || part.length >= 100)) {
      out.push(part);
      part = [];
      size = 0;
    }
    part.push(r);
    size += n;
  }
  if (part.length) out.push(part);
  return out;
}
// 새 행 넣기: 그 사이 다른 PC가 같은 id를 넣었으면 건드리지 않음 → 실제로 넣은 id들을 돌려줌
async function dbInsertNew(table, rows) {
  const ok = [];
  for (const part of dbChunks(rows))
    ok.push(
      ...(
        await dbFetch(`/rest/v1/${table}?select=id`, {
          method: 'POST',
          headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
          body: JSON.stringify(part)
        })
      ).map(r => r.id)
    );
  return ok;
}
// 있는 행 바꾸기: 서버의 표시(rev)가 내가 본 것과 같을 때만 → 그 사이 다른 PC가 바꿨으면 false
async function dbUpdateIf(table, row, rev) {
  const r = await dbFetch(`/rest/v1/${table}?id=eq.${row.id}&rev=eq.${encodeURIComponent(rev)}&select=id`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(row)
  });
  return r.length > 0;
}
async function dbUpsert(table, rows) {
  for (let i = 0; i < rows.length; i += 200)
    await dbFetch(`/rest/v1/${table}`, {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(rows.slice(i, i + 200))
    });
}
async function dbDelete(table, ids) {
  for (let i = 0; i < ids.length; i += 100) await dbFetch(`/rest/v1/${table}?id=in.(${ids.slice(i, i + 100).join(',')})`, { method: 'DELETE' });
}
const dbOn = () => !!(DB.cfg && DB.ses && DB.key);
function dbStatus(t, bad) {
  $('dbState').textContent = t;
  $('dbBtn').className = 'dbbtn' + (bad ? ' bad' : dbOn() ? ' on' : '');
  $('dbMsg').textContent = t;
  $('dbMsg').style.color = bad ? '#dc2626' : '';
}
function dbQueue() {
  if (!dbOn()) return;
  clearTimeout(DB.timer);
  DB.timer = setTimeout(dbSync, 1500);
}
// 서버 행 → 내용: 암호문(secret)을 풀어 예전 평문 열(data)과 합침
const dbRowObj = async r => ({ ...(r.data || {}), ...(r.secret ? await dbDec(r.secret) : {}) });
// 예전 방식 행: 내용이 평문 열(data·name 등)에 남아 있음 → 암호문으로 다시 올림
const dbLegacy = r => !!((r.data && Object.keys(r.data).length) || r.name || r.birth || r.role || r.program || r.place || +r.amt);
// 서버에 올릴 행: 내용 전부를 secret 하나로, 평문 열은 비움
async function dbRow(id, obj, meta, now, by) {
  return { id, ...meta, data: {}, secret: await dbEnc(obj), updated_at: now, updated_by: by };
}
// 한 종류(신청서 / 이력)를 맞춤: local = Map(행 id → 내용), 돌려주는 값 = 이 PC에 반영할 것과 DB에 반영할 것
async function dbPlan(remote, local, synced, toObj) {
  const up = [],
    del = [],
    take = [],
    drop = [],
    next = {},
    seen = new Set();
  for (const r of remote) {
    seen.add(r.id);
    const l = local.get(r.id),
      ro = await toObj(r),
      rh = await dbSha(dbStable(ro));
    if (!l) {
      if (synced[r.id]) del.push(r.id);
      else {
        take.push(ro);
        next[r.id] = rh;
      }
      continue;
    } // 이 PC에서 지웠음 / 다른 PC에서 새로 넣음
    const lh = await dbSha(dbStable(l));
    if (lh === rh) {
      next[r.id] = lh;
      if (dbLegacy(r)) up.push([r.id, l]); // 내용은 같지만 평문으로 남은 행 → 암호문으로
    } else if (synced[r.id] === lh) {
      take.push(ro);
      next[r.id] = rh;
    } // 이 PC는 그대로, 다른 PC에서 바뀜
    else {
      up.push([r.id, l]);
      next[r.id] = lh;
    } // 이 PC에서 바뀜
  }
  for (const [id, l] of local)
    if (!seen.has(id)) {
      if (synced[id]) drop.push([id, l]);
      else {
        up.push([id, l]);
        next[id] = await dbSha(dbStable(l));
      }
    } // 다른 PC에서 지움 / 이 PC에서 새로 넣음
  return { up, del, take, drop, next };
}
// auto = 다른 PC에서 바뀐 작업 자료를 묻지 않고 받아 화면을 다시 엶(시작·연결·[지금 동기화])
async function dbSync(auto) {
  if (!dbOn() || idb.frozen) return;
  if (DB.busy) {
    DB.again = true;
    return;
  }
  DB.busy = true;
  dbStatus('DB 동기화 중…');
  try {
    let S = (await idb.get('dbSynced').catch(() => null)) || {};
    if (S.url !== DB.cfg.url) S = { url: DB.cfg.url, apps: {}, cvs: {}, store: {} }; // 다른 프로젝트로 바꾸면 처음부터
    const now = new Date().toISOString(),
      by = DB.ses.email;
    // 신청서
    const LA = new Map();
    for (const a of aisw.apps) LA.set(await dbSha('app|' + a.id), a);
    const PA = await dbPlan(await dbAll('pay_apps'), LA, S.apps, dbRowObj);
    // 강사 이력 (행 id = 주민등록번호를 암호 문구로 바꾼 값)
    const cvId = async j => dbHex(await crypto.subtle.sign('HMAC', DB.mac, dbTE.encode('cv|' + j)));
    const LC = new Map();
    for (const [j, c] of Object.entries(aisw.cv || {})) LC.set(await cvId(j), { ...c, jumin: j });
    const PC = await dbPlan(await dbAll('pay_cvs'), LC, S.cvs, dbRowObj);
    // DB가 비어 있는데 이 PC 자료를 지워야 한다면(다른 PC에서 전체 삭제) 먼저 확인 — 아니라고 하면 다시 올림
    const nDrop = PA.drop.length + PC.drop.length;
    if (
      nDrop &&
      !Object.keys(PA.next).length &&
      !confirm(
        `데이터베이스에 저장된 신청서가 없습니다.\n다른 PC에서 모두 삭제한 것이라면 [확인]을 누르세요 — 이 PC의 ${nDrop}건도 삭제됩니다.\n[취소]를 누르면 이 PC의 자료를 데이터베이스에 다시 올립니다.`
      )
    ) {
      for (const P of [PA, PC]) {
        for (const [id, l] of P.drop) {
          P.up.push([id, l]);
          P.next[id] = await dbSha(dbStable(l));
        }
        P.drop = [];
      }
    }
    // 평문 열(name·birth·role·program·place·amt)은 비워서 올림 — 예전 행도 덮어써서 지워짐
    const blankA = { name: null, birth: null, role: null, program: null, place: null, amt: null };
    const rowsA = [];
    for (const [id, a] of PA.up) rowsA.push(await dbRow(id, a, { biz: appBiz(a), ym: a.ym || '', kind: a.fee ? 'fee' : 'lec', ...blankA }, now, by));
    const rowsC = [];
    for (const [id, c] of PC.up) rowsC.push(await dbRow(id, c, { name: null }, now, by));
    await dbUpsert('pay_apps', rowsA);
    await dbDelete('pay_apps', PA.del);
    await dbUpsert('pay_cvs', rowsC);
    await dbDelete('pay_cvs', PC.del);
    // 이 PC에 반영 (기다리는 동안 화면에서 바뀐 것이 있을 수 있으므로 지금의 목록에 적용)
    const got = PA.take.length + PC.take.length + PA.drop.length + PC.drop.length;
    if (got) {
      const dropIds = new Set(PA.drop.map(([, a]) => a.id));
      aisw.apps = aisw.apps.filter(a => !dropIds.has(a.id));
      PA.take.forEach(a => {
        const k = aisw.apps.findIndex(x => x.id === a.id);
        if (k >= 0) aisw.apps[k] = a;
        else aisw.apps.push(a);
      });
      aisw.cv = aisw.cv || {};
      PC.drop.forEach(([, c]) => {
        delete aisw.cv[c.jumin];
      });
      PC.take.forEach(({ jumin, ...c }) => {
        if (jumin) aisw.cv[jumin] = c;
      });
      fixYm();
      await idb.set('aiswData', aisw);
      refreshAisw();
      updateDropText();
      render();
    }
    await idb.set('dbSynced', { url: DB.cfg.url, apps: PA.next, cvs: PC.next, store: S.store || {} }, true);
    // 작업 자료(수기 입력 · 불러온 기안 · 처리 현황 · 양식) — 19b
    const R = await dbsSync(S, now, by, auto === true);
    await idb.set('dbSynced', { url: DB.cfg.url, apps: PA.next, cvs: PC.next, store: R.next }, true);
    DB.at = Date.now();
    if (R.again) DB.again = true; // 올리는 사이 다른 PC가 먼저 바꾼 것이 있음 → 다시 맞춰서 물어봄
    const t = new Date(),
      sent = rowsA.length + rowsC.length + PA.del.length + PC.del.length + R.sent,
      gotAll = got + R.got;
    if (R.reload) {
      dbStatus(`다른 PC의 자료 ${R.got}건을 받았습니다 — 화면을 다시 엽니다…`);
      dbsReload();
    } else
      dbStatus(
        `DB 연결됨 · ${pad2(t.getHours())}:${pad2(t.getMinutes())} 동기화` +
          (sent || gotAll ? ` (올림 ${sent} · 받음 ${gotAll})` : '') +
          (R.wait ? ` · 받을 자료 ${R.wait}건 — [지금 동기화]` : '') +
          (R.big.length ? ` · 너무 커서 올리지 못함: ${R.big.map(l => dbsLabel(l.key, l.obj)).join(', ')}` : ''),
        R.big.length > 0
      );
  } catch (e) {
    console.error(e);
    idb.frozen = false;
    dbStatus('DB 오류: ' + (e.message || e), true);
  }
  DB.busy = false;
  if (DB.again) {
    DB.again = false;
    dbQueue();
  }
}
async function dbConnect() {
  const url = dbNormUrl($('dbUrl').value),
    key = $('dbKey').value.replace(/\s+/g, ''),
    email = $('dbEmail').value.trim(),
    pw = $('dbPw').value,
    pass = $('dbPass').value;
  if (!/^https:\/\/[^/]+$/.test(url) || !key) {
    dbStatus('Project URL(https://(프로젝트 ID).supabase.co)과 API Key를 입력하세요', true);
    return;
  }
  $('dbUrl').value = url;
  $('dbKey').value = key;
  const role = dbKeyRole(key);
  if (role === 'secret' || role === 'service_role') {
    dbStatus('secret(service_role) 키는 넣지 마세요 — Project Settings → API Keys의 publishable(또는 anon public) 키를 넣으세요', true);
    return;
  }
  if (!email || !pw) {
    dbStatus('이메일과 비밀번호를 입력하세요', true);
    return;
  }
  if (pass.length < 8) {
    dbStatus('암호 문구는 8자 이상으로 정하세요', true);
    return;
  }
  if (!window.crypto || !crypto.subtle) {
    dbStatus('이 브라우저에서는 암호화를 쓸 수 없습니다(https 주소로 접속하세요)', true);
    return;
  }
  dbStatus('연결 중…');
  DB.key = DB.mac = null;
  try {
    DB.cfg = { url, key };
    dbSetSes(await dbFetch('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password: pw }) }, false));
    await dbKeys(pass, url);
    // 암호 문구 확인: 처음 연결한 사람이 정한 문구와 같아야 함
    let meta;
    try {
      meta = await dbFetch('/rest/v1/pay_meta?select=v&k=eq.check');
    } catch (e) {
      throw /표를 찾지|권한이/.test(e.message) || e.status !== 404
        ? e
        : new Error('표를 찾지 못했습니다 — [초기 설정 SQL 복사] 후 Supabase SQL Editor에서 실행하세요 (' + e.message + ')');
    }
    if (meta.length) {
      try {
        await dbDec(meta[0].v);
      } catch (e) {
        DB.key = DB.mac = null;
        throw new Error('암호 문구가 다릅니다 (처음 연결할 때 정한 문구를 입력하세요)');
      }
    } else
      await dbFetch('/rest/v1/pay_meta', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ k: 'check', v: await dbEnc({ ok: 1 }) })
      });
    lsSet('dbCfg', JSON.stringify(DB.cfg));
    lsSet('dbPass', pass);
    $('dbPw').value = '';
    dbStatus('DB 연결됨');
    dbOpenCheck();
    await dbSync(true);
  } catch (e) {
    DB.key = DB.mac = null;
    dbSetSes(null);
    dbStatus('연결 실패: ' + (e.message || e), true);
  }
}
// 누구나 가입할 수 있게 열린 프로젝트면 경고: 가입한 사람은 「로그인한 직원」으로 취급되어 암호문을 읽고 지울 수 있음
async function dbOpenCheck() {
  let open = false;
  try {
    const st = await dbFetch('/auth/v1/settings', {}, false);
    open = !!st && st.disable_signup === false;
  } catch (e) {}
  $('dbWarn').hidden = !open;
}
async function dbStart() {
  // 시작할 때: 지난번 연결을 이어서
  try {
    DB.cfg = JSON.parse(lsGet('dbCfg', 'null'));
    DB.ses = JSON.parse(lsGet('dbSes', 'null'));
  } catch (e) {}
  const pass = lsGet('dbPass', '');
  if (DB.cfg) {
    $('dbUrl').value = DB.cfg.url;
    $('dbKey').value = DB.cfg.key;
  }
  if (DB.ses) $('dbEmail').value = DB.ses.email || '';
  if (!DB.cfg || !DB.ses || !pass || !window.crypto || !crypto.subtle) return;
  try {
    await dbKeys(pass, DB.cfg.url);
    $('dbPass').value = pass;
    dbStatus('DB 연결됨');
    dbOpenCheck();
    await dbSync(true);
  } catch (e) {
    if (/로그인이 만료/.test(e.message)) dbSetSes(null);
    dbStatus('DB 오류: ' + (e.message || e), true);
  }
}
$('dbBtn').addEventListener('click', () => $('dbDlg').showModal());
$('dbConnect').addEventListener('click', dbConnect);
$('dbSyncNow').addEventListener('click', () => (dbOn() ? dbSync(true) : dbStatus('먼저 연결하세요', true)));
$('dbOff').addEventListener('click', () => {
  DB.key = DB.mac = null;
  dbSetSes(null);
  lsSet('dbPass', '');
  $('dbPass').value = '';
  dbStatus('DB 미연결 (이 PC의 자료는 그대로 남습니다)');
  $('dbState').textContent = 'DB 미연결';
});
$('dbSqlCopy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(DB_SQL);
    dbStatus('초기 설정 SQL을 복사했습니다 — Supabase의 SQL Editor에 붙여 넣고 실행하세요');
  } catch (e) {
    prompt('아래 내용을 복사하세요', DB_SQL);
  }
});
