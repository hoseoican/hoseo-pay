/* =====================================================================
   PC 자료 잠금(로그인 비밀번호로): 이 PC의 저장 자료(IndexedDB)를 자료 키 K(AES-GCM)로 암호화
   - K는 이 PC에서 처음 잠글 때 만듦. 저장은 감싼 것만(localStorage 'lkWrap'):
       users[이름] = 그 직원의 로그인 비밀번호로 감쌈 / pass = 연결 설정의 암호 문구로 감쌈(처음 여는 직원 · 비밀번호가 초기화된 직원용)
   - 로그인하면 풀림. 「로그인 상태 유지」면 그날 자정까지 이 PC에 K를 남겨 다시 열 때 자동으로(lkDay), 아니면 이 창을 닫을 때까지(lkSes)
   - 비밀 값(암호 문구 dbPass · 백업 키 bkKey)도 localStorage 대신 잠긴 자료 'lk:sec' 안에
   - 잠그기 전(처음 쓰는 PC · 연결 설정이 없는 PC · 시험)은 예전처럼 평문. 예전 평문 값도 그대로 읽힘(다음 저장 때 암호화)
   - 모든 저장은 07 idb를 거침 → idb.get/set이 여기서 풀고 잠금
   ===================================================================== */
const LK = { key: null, raw: null, sec: {}, wrapped: false, _res: null, auto: Promise.resolve() };
LK.ready = new Promise(r => (LK._res = r));
const LK_ITER = 210000;
const lkE64 = u => {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
};
const lkMidnight = () => {
  const d = new Date();
  d.setHours(24, 0, 0, 0);
  return d.getTime();
};
const lkWrapGet = () => lsJson('lkWrap', null);
const lkUserId = name => (typeof dbNameNorm === 'function' ? dbNameNorm(name) : String(name || '').trim());
async function lkDerive(secret, salt) {
  const b = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: LK_ITER, hash: 'SHA-256' }, b, { name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt'
  ]);
}
async function lkWrap(raw, secret) {
  const s = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await lkDerive(secret, s), raw));
  return { s: lkE64(s), iv: lkE64(iv), ct: lkE64(ct) };
}
async function lkUnwrap(w, secret) {
  const k = await lkDerive(secret, b64u8(w.s));
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64u8(w.iv) }, k, b64u8(w.ct))); // 틀리면 오류
}
const lkSecUser = (name, pw) => 'u|' + lkUserId(name) + '|' + pw;
const lkSecPass = pass => 'p|' + pass;

/* --- 값 잠그기 · 풀기: 글자 + 이진 자료(ArrayBuffer · Uint8Array 등)를 한 덩어리로 --- */
function lkPack(v) {
  const bins = [];
  const json = JSON.stringify(v, (k, x) => {
    if (x instanceof ArrayBuffer) return { __ab: bins.push(new Uint8Array(x)) - 1 };
    if (ArrayBuffer.isView(x)) return { __tv: bins.push(new Uint8Array(x.buffer, x.byteOffset, x.byteLength).slice()) - 1, t: x.constructor.name };
    if (typeof Blob !== 'undefined' && x instanceof Blob) throw new Error('blob');
    return x;
  });
  const J = new TextEncoder().encode(json == null ? 'null' : json),
    head = new Uint32Array([bins.length, J.length, ...bins.map(b => b.length)]);
  const out = new Uint8Array(head.byteLength + J.length + bins.reduce((a, b) => a + b.length, 0));
  out.set(new Uint8Array(head.buffer), 0);
  out.set(J, head.byteLength);
  let p = head.byteLength + J.length;
  bins.forEach(b => {
    out.set(b, p);
    p += b.length;
  });
  return out;
}
function lkUnpack(u) {
  const dv = new DataView(u.buffer, u.byteOffset, u.byteLength),
    n = dv.getUint32(0, true),
    jl = dv.getUint32(4, true),
    lens = [];
  for (let i = 0; i < n; i++) lens.push(dv.getUint32(8 + i * 4, true));
  let p = 8 + n * 4;
  const json = new TextDecoder().decode(u.subarray(p, p + jl));
  p += jl;
  const bins = lens.map(l => {
    const b = u.slice(p, p + l);
    p += l;
    return b;
  });
  return JSON.parse(json, (k, x) => {
    if (x && typeof x === 'object' && x.__ab != null && Object.keys(x).length === 1) return bins[x.__ab].buffer;
    if (x && typeof x === 'object' && x.__tv != null) {
      const C = (x.t && globalThis[x.t]) || Uint8Array,
        b = bins[x.__tv];
      return C === Uint8Array ? b : new C(b.buffer);
    }
    return x;
  });
}
const lkIsSealed = v => !!(v && typeof v === 'object' && v.__lk === 1 && v.d instanceof ArrayBuffer);
async function lkSeal(v) {
  if (!LK.key || v == null) return v;
  let pt;
  try {
    pt = lkPack(v);
  } catch (e) {
    return v; // 잠글 수 없는 모양(파일 객체 등)은 그대로
  }
  const iv = crypto.getRandomValues(new Uint8Array(12)),
    ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, LK.key, pt)),
    d = new Uint8Array(12 + ct.length);
  d.set(iv, 0);
  d.set(ct, 12);
  return { __lk: 1, d: d.buffer };
}
async function lkOpen(v) {
  if (!lkIsSealed(v)) return v; // 예전 평문 값
  if (!LK.key) return undefined;
  const u = new Uint8Array(v.d);
  return lkUnpack(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, LK.key, u.slice(12))));
}

/* --- 키 정하기 · 기억 --- */
async function lkUse(raw, keep) {
  LK.raw = raw;
  LK.key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  LK.sec = (await lkOpen(await idb.raw('lk:sec')).catch(() => null)) || {};
  if (keep !== undefined) lkRemember(keep);
  LK._res();
}
function lkRemember(keep) {
  if (!LK.raw) return;
  try {
    sessionStorage.setItem('lkSes', lkE64(LK.raw));
    if (keep) localStorage.setItem('lkDay', JSON.stringify({ k: lkE64(LK.raw), until: lkMidnight() }));
    else localStorage.removeItem('lkDay');
  } catch (e) {}
}
function lkForget() {
  try {
    sessionStorage.removeItem('lkSes');
    localStorage.removeItem('lkDay');
  } catch (e) {}
}
const lkSecSave = () => idb.rawSet('lk:sec', LK.sec);
// 비밀 값: 잠근 PC는 잠긴 자료 안, 아니면 예전처럼 localStorage
const lkSecGet = k => (LK.wrapped ? LK.sec[k] || '' : lsGet(k, ''));
async function lkSecPut(k, v) {
  if (!LK.wrapped) return v ? lsSet(k, v) : lsDel(k);
  if (v) LK.sec[k] = v;
  else delete LK.sec[k];
  lsDel(k);
  if (LK.key) await lkSecSave();
}
// 로그인 비밀번호로 풀기(이 직원의 감싼 키가 있으면) → true
async function lkTryUser(name, pw) {
  const w = lkWrapGet(),
    u = w && w.users && w.users[lkUserId(name)];
  if (!u) return false;
  try {
    await lkUse(await lkUnwrap(u, lkSecUser(name, pw)));
    return true;
  } catch (e) {
    return false;
  }
}
// 암호 문구로 풀기 → true
async function lkTryPass(pass) {
  const w = lkWrapGet();
  if (!w || !w.pass) return false;
  try {
    await lkUse(await lkUnwrap(w.pass, lkSecPass(pass)));
    return true;
  } catch (e) {
    return false;
  }
}
// 이 직원의 비밀번호로 감싼 키를 넣거나 바꿈(로그인 · 비밀번호 변경 뒤)
async function lkAddUser(name, pw) {
  if (!LK.raw) return;
  const w = lkWrapGet() || { v: 1, users: {} };
  w.users = w.users || {};
  w.users[lkUserId(name)] = await lkWrap(LK.raw, lkSecUser(name, pw));
  localStorage.setItem('lkWrap', JSON.stringify(w));
}
async function lkSetPass(pass) {
  if (!LK.raw) return;
  const w = lkWrapGet() || { v: 1, users: {} };
  w.pass = await lkWrap(LK.raw, lkSecPass(pass));
  localStorage.setItem('lkWrap', JSON.stringify(w));
}
// 처음 잠그기: 키를 만들고(감싼 것 먼저 저장) → 모든 저장 자료를 암호화 → 비밀 값을 잠긴 자료로 옮김
async function lkEnable(name, pw, pass, keep) {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  LK.raw = raw;
  LK.key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  localStorage.setItem('lkWrap', JSON.stringify({ v: 1, users: {}, pass: await lkWrap(raw, lkSecPass(pass)) }));
  await lkAddUser(name, pw);
  LK.wrapped = true;
  lkRemember(keep);
  let n = 0;
  for (const k of await idb.keys()) {
    if (k === 'lk:sec') continue;
    const v = await idb.raw(k);
    if (v == null || lkIsSealed(v)) continue;
    await idb.rawSet(k, v);
    n++;
  }
  LK.sec = { dbPass: pass, ...(lsGet('bkKey') ? { bkKey: lsGet('bkKey') } : {}) };
  await lkSecSave();
  lsDel('dbPass');
  lsDel('bkKey');
  return n;
}
// 잠글 차례인 PC(연결 설정이 있고 아직 안 잠근 PC)
const lkNeed = () => !LK.wrapped && !window.__TEST_NO_GATE && !!lsGet('dbCfg') && !!(window.crypto && crypto.subtle);

/* --- 시작: 잠근 PC면 그날 키(자정 전) · 이 창의 키로 자동으로 풀고, 없으면 로그인할 때까지 저장 자료를 기다리게 함 --- */
(function lkInit() {
  const w = lkWrapGet();
  LK.wrapped = !window.__TEST_NO_GATE && !!w && !!(window.crypto && crypto.subtle);
  if (!LK.wrapped) return LK._res();
  let raw = '';
  try {
    raw = sessionStorage.getItem('lkSes') || '';
    const d = lsJson('lkDay', null);
    if (d && d.until > Date.now()) raw = raw || d.k;
    else localStorage.removeItem('lkDay');
  } catch (e) {}
  if (raw) LK.auto = lkUse(b64u8(raw)).catch(() => lkForget());
})();
