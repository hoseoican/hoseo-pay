/* =====================================================================
   연결 설정 · 로그인 · 계정 · 직원 관리 (Supabase)
   - 연결 설정(PC마다 한 번): Project URL · API Key · 암호 문구 → 이후에는 이름 · 비밀번호만
   - 로그인: 이름 → 계정 주소(dbMail), 비밀번호 → 서버로 보내는 값(dbPwOf: 이름과 함께 해시 — 「0000」 같은 짧은 값도 쓸 수 있게).
     비밀번호는 PC에 저장하지 않고 로그인 표(세션)만 보관(19 dbSesStore). 편의: 로그인 상태 유지 · 이름 기억 · 최근 로그인
   - 계정: 관리자가 직원 관리에서 만듦(초기 비밀번호 DB_INIT_PW) → 본인이 처음 로그인해 새 비밀번호를 정해야 자료가 열림.
     직원 목록이 비어 있으면 처음 로그인하는 사람이 관리자(dbFirstAdmin)
   - 흐름: dbCfgSave → dbLogin → dbEnter(직원 확인 dbMeLoad → 새 비밀번호 pwOpen → 암호 문구 확인 dbPassCheck → 동기화)
   - 로그인 화면(게이트 #gate): 화면 전체를 덮고, 로그인해야 시스템이 보임(뒤쪽 #app은 inert). 보기 = 불러오는 중 / 처음 쓰는 PC(연결 설정) / 로그인 / 새 비밀번호
   - 오프라인: 서버에 닿지 않을 때 이 PC에서 마지막에 로그인한 직원만 「오프라인으로 열기」(로그인 상태가 남아 있으면 바로, 없으면 이 PC에 남긴 확인값 lgOff로 비밀번호 확인).
     오프라인에서는 동기화하지 않고, 인터넷이 돌아오면(창으로 돌아올 때 · online) 다시 연결
   - 시험에서는 window.__TEST_NO_GATE로 게이트를 끔(tests/serve.py route) — 개발자 도구를 여는 사람은 어차피 이 PC 자료를 볼 수 있으므로 보안 경계가 아님
   - 화면: 게이트 gate* · 계정 단추 accDraw · 메뉴 accMenu / 로그인 lg* / 비밀번호 pw* / 직원 관리 창 st*
   ===================================================================== */
const escA = s => esc(s).replace(/"/g, '&quot;'); // 속성 값에도 쓸 수 있게
const DB_ROLE = { admin: '관리자', editor: '담당자', viewer: '열람자' };
const DB_INIT_PW = '0000';
const DB_MAIL_DOMAIN = 'vision.hoseo.edu'; // 계정 주소는 구분용일 뿐 메일을 보내지 않음(Supabase 「Confirm email」 끔)
const dbNameNorm = n =>
  String(n || '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();
const dbMail = name => 'pay.' + dbHex(dbTE.encode(dbNameNorm(name))).slice(0, 56) + '@' + DB_MAIL_DOMAIN;
const dbPwOf = async (name, pw) => 'hp1.' + (await dbSha(`hoseo-pay|${DB.cfg.url}|${dbNameNorm(name)}|${pw}`));
const dbRpc = (fn, args = {}, auth = true) => dbFetch('/rest/v1/rpc/' + fn, { method: 'POST', body: JSON.stringify(args) }, auth);
const dbBizList = () => BIZ.map(x => ({ k: x.key, n: x.name + (x.on ? '' : ' (종료)') })); // 사업 설정표(00b)
const dbBizText = m =>
  m.role === 'admin'
    ? '전체'
    : dbBizList()
        .filter(b => (m.biz || []).includes(b.k))
        .map(b => b.n)
        .join(' · ') || '없음';

/* ---------- 연결 설정 ---------- */
async function dbCfgSave() {
  const url = dbNormUrl($('dbUrl').value),
    key = $('dbKey').value.replace(/\s+/g, ''),
    pass = $('dbPass').value,
    bad = t => dbStatus(t, true);
  if (!/^https:\/\/[^/]+$/.test(url) || !key) return bad('Project URL(https://(프로젝트 ID).supabase.co)과 API Key를 입력하세요');
  $('dbUrl').value = url;
  $('dbKey').value = key;
  if (/^(secret|service_role)$/.test(dbKeyRole(key)))
    return bad('secret(service_role) 키는 넣지 마세요 — Project Settings → API Keys의 publishable(또는 anon public) 키를 넣으세요');
  if (pass.length < 8) return bad('암호 문구는 8자 이상으로 정하세요');
  if (!window.crypto || !crypto.subtle) return bad('이 브라우저에서는 암호화를 쓸 수 없습니다(https 주소로 접속하세요)');
  if (LK.wrapped && !LK.key && !(await lkTryPass(pass))) return bad('이 PC 자료를 잠근 암호 문구와 다릅니다 — 처음 정한 암호 문구를 넣으세요');
  const changed = DB.cfg && (DB.cfg.url !== url || lkSecGet('dbPass') !== pass);
  busyBtn($('dbSave'));
  try {
    DB.cfg = { url, key };
    await dbKeys(pass, url);
    lsSet('dbCfg', JSON.stringify(DB.cfg));
    await lkSecPut('dbPass', pass);
    if (LK.wrapped) await lkSetPass(pass); // 잠긴 자료를 여는 암호 문구도 새 값으로
    if (changed) dbSignOut();
    dbStatus('연결 설정을 저장했습니다');
    if (DB.ses && DB.me) await dbEnter();
    else {
      $('dbDlg').close();
      lgOpen();
    }
    gateDraw();
  } catch (e) {
    bad('저장하지 못했습니다: ' + (e.message || e));
  }
  $('dbSave').disabled = false;
  $('dbSave').textContent = '저장';
}
// 암호 문구 확인: 처음 연결한 사람이 정한 문구와 같아야 함(다르면 자료를 풀 수 없으므로 동기화하지 않음)
async function dbPassCheck() {
  const meta = await dbFetch('/rest/v1/pay_meta?select=v&k=eq.check');
  if (meta.length) {
    try {
      await dbDec(meta[0].v);
    } catch (e) {
      throw new Error('암호 문구가 다릅니다 — [연결 설정]에서 처음 정한 암호 문구를 입력하세요');
    }
  } else if (dbWriter())
    await dbFetch('/rest/v1/pay_meta', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ k: 'check', v: await dbEnc({ ok: 1 }) })
    });
}

/* ---------- 로그인 ---------- */
const dbToken = async (name, pw) =>
  dbFetch(
    '/auth/v1/token?grant_type=password',
    { method: 'POST', body: JSON.stringify({ email: dbMail(name), password: await dbPwOf(name, pw) }) },
    false
  );
async function dbSignUp(name, pw) {
  const j = await dbFetch(
    '/auth/v1/signup',
    { method: 'POST', body: JSON.stringify({ email: dbMail(name), password: await dbPwOf(name, pw) }) },
    false
  );
  const uid = (j && ((j.user && j.user.id) || j.id)) || '';
  if (!uid) throw new Error('계정을 만들지 못했습니다');
  return { uid, ses: j.access_token ? j : null };
}
// 직원 목록이 비어 있을 때: 지금 넣은 이름 · 비밀번호로 첫 관리자 등록
async function dbFirstAdmin(name, pw) {
  if (pw.length < 8) throw new Error('등록된 직원이 없습니다 — 첫 관리자로 등록하려면 비밀번호를 8자 이상으로 넣으세요');
  if (!confirm(`등록된 직원이 없습니다.\n「${name}」님을 첫 관리자로 등록할까요?\n지금 입력한 비밀번호가 관리자 비밀번호가 됩니다.`)) return false;
  const { ses } = await dbSignUp(name, pw);
  dbSetSes(ses || (await dbToken(name, pw)));
  DB.me = await dbRpc('pay_claim_admin', { p_name: name });
  return true;
}
async function dbLogin(name, pw) {
  name = dbNameNorm(name);
  if (!DB.cfg || !DB.key) throw new Error(LK.wrapped && !LK.key ? '이 PC 자료가 잠겨 있습니다' : '먼저 [연결 설정]을 하세요');
  if (!name || !pw) throw new Error('이름과 비밀번호를 입력하세요');
  try {
    dbSetSes(await dbToken(name, pw));
  } catch (e) {
    if (!/맞지 않습니다/.test(e.message)) throw e;
    const open = await dbRpc('pay_setup_open', {}, false).catch(() => false);
    if (open !== true || !(await dbFirstAdmin(name, pw))) throw e;
  }
  lgRemember(name);
  await lkAfterLogin(name, pw);
  await dbEnter(pw);
  if (dbOn()) await lgOffSave(name, pw);
}
// 로그인한 뒤 잠금(07a): 잠근 PC면 이 직원의 비밀번호로도 열리게 · 그날 키 기억, 아직 안 잠근 PC면 처음 잠그기(확인 창 · 백업 먼저)
async function lkAfterLogin(name, pw) {
  if (LK.wrapped && LK.key) {
    await lkAddUser(name, pw);
    lkRemember(DB.keep);
    return;
  }
  if (!lkNeed()) return;
  const pass = lsGet('dbPass', '');
  if (!pass) return;
  if (
    !confirm(
      '이 PC의 자료를 로그인 비밀번호로 잠급니다(암호화).\n\n- 다음부터는 로그인해야 자료가 열립니다(「로그인 상태 유지」면 그날 자정까지 자동).\n- 다른 직원이 이 PC에서 처음 열 때는 암호 문구를 한 번 넣습니다.\n- 잠그기 전에 이 PC 자료 백업 파일을 한 번 내려받습니다.\n\n지금 잠글까요? (취소하면 다음 로그인 때 다시 묻습니다)'
    )
  )
    return;
  dbStatus('잠그는 중…');
  try {
    startDownload(await bkMake(), `강사료시스템_백업_${bkDay()}_잠그기전.zip`);
  } catch (e) {
    if (!confirm('백업 파일을 만들지 못했습니다: ' + (e.message || e) + '\n백업 없이 잠글까요?')) return;
  }
  const n = await lkEnable(name, pw, pass, DB.keep);
  dbStatus(`이 PC 자료를 잠갔습니다(${n}개)`);
}
// 서버의 직원 목록에서 내 줄(없으면 null)
async function dbMeLoad() {
  const m = await dbRpc('pay_me');
  DB.me = m && m.uid ? m : null;
  return DB.me;
}
// 동기화할 때마다: 내 계정이 그 사이 바뀌었는지 서버에서 다시 확인. 막힌 계정이면 동기화하지 않음
// (막힌 계정에는 서버가 빈 목록을 주므로, 확인 없이 맞추면 「다른 PC에서 지운 자료」로 잘못 볼 수 있음)
async function dbMeCheck() {
  const me = await dbMeLoad();
  if (!me || !me.active) {
    dbSignOut();
    throw new Error(me ? '사용 중지된 계정입니다 — 관리자에게 문의하세요' : '직원 목록에 없는 계정입니다 — 관리자에게 등록을 요청하세요');
  }
  if (me.must_change) {
    pwOpen(true);
    throw new Error('비밀번호가 초기화되었습니다 — 새 비밀번호를 정하세요');
  }
  dbBizAllow();
}
// 로그인한 뒤: 직원 확인 → (초기 비밀번호면 새 비밀번호) → 암호 문구 확인 → 동기화. curPw = 방금 넣은 비밀번호(새 비밀번호 창에서 비교용)
async function dbEnter(curPw) {
  const me = await dbMeLoad();
  if (!me) {
    dbSignOut();
    throw new Error('직원 목록에 없는 계정입니다 — 관리자에게 등록을 요청하세요');
  }
  if (!me.active) {
    dbSignOut();
    throw new Error('사용 중지된 계정입니다 — 관리자에게 문의하세요');
  }
  accDraw();
  if (me.must_change) return pwOpen(true, curPw);
  await dbPassCheck();
  DB.offline = false;
  ['pwDlg', 'dbDlg'].forEach(id => $(id).open && $(id).close());
  gateHide();
  dbBizAllow();
  dbStatus('DB 연결됨');
  await dbSync(true);
}
function dbSignOut() {
  DB.me = null;
  DB.offline = false;
  dbSetSes(null);
  DB.syncAt = DB.tail = '';
  dbBizAllow();
  accDraw();
  if (gateOn()) lgOpen();
}
// 시작할 때: 지난번 연결 · 로그인을 이어서. 로그인 상태가 남아 있으면 로그인 화면 없이 바로
var dbStarted = false; // var: 17에서 먼저 부를 수 있음
async function dbStart() {
  if (dbStarted) return; // 잠긴 PC는 자료를 읽기 전에 먼저 부름(17) — 한 번만
  dbStarted = true;
  DB.keep = lsGet('lgKeep', '1') === '1';
  try {
    DB.cfg = JSON.parse(lsGet('dbCfg', 'null'));
  } catch (e) {}
  DB.ses = dbSesLoad();
  await LK.auto; // 잠근 PC: 그날 키가 있으면 자동으로 풀림(07a)
  const pass = lkSecGet('dbPass');
  if (DB.cfg) {
    $('dbUrl').value = DB.cfg.url;
    $('dbKey').value = DB.cfg.key;
    $('dbPass').value = pass;
  }
  gateDraw();
  if (!gateOn()) gateHide();
  accDraw();
  if (DB.cfg && LK.wrapped && !LK.key) return gateOn() && lgOpen(); // 잠긴 PC: 로그인해야 자료가 열림
  if (!DB.cfg || !pass || !window.crypto || !crypto.subtle) return gateOn() && gateShow('gateSetup');
  try {
    await dbKeys(pass, DB.cfg.url);
    if (!DB.ses) return gateOn() && lgOpen();
    await dbEnter();
  } catch (e) {
    const off = lsJson('lgOff');
    if (e.net && DB.ses && off && off.me) return dbOffline(off.me); // 로그인 상태가 남아 있는 PC: 바로 오프라인으로
    dbStatus(e.message || String(e), true);
    if (/로그인이 만료|직원 목록|사용 중지/.test(e.message)) dbSignOut();
    else if (gateOn() && $('pwForm').hidden) lgOpen();
    if (gateOn() && !$('lgForm').hidden) lgErr('lgErr', e.message || String(e));
  }
}
// 접근할 수 없는 사업은 사업 선택 줄에서 숨김(로그인 전에는 모두 보임 — 이 PC의 자료만 다룸)
function dbBizAllow() {
  bizSelDraw(); // 00b: 접근할 수 있는 사업만 그림
  const first = (BIZ.find(x => x.on && dbCan(x.key)) || BIZ.find(x => dbCan(x.key)) || {}).key;
  if (DB.me && first && !dbCan(biz) && typeof setBiz === 'function') setBiz(first);
  $('roBand').hidden = !(DB.me && DB.me.role === 'viewer');
}

/* ---------- 비밀번호 ---------- */
// forced = 초기 비밀번호 상태(바꿔야 자료가 열림 — 로그인 화면 안에서). 직접 바꿀 때는 창으로, 지금 비밀번호를 먼저 확인
// 방금 로그인할 때 넣은 비밀번호(초기 비밀번호 화면에서만 잠깐 — 화면 · 저장소에는 남기지 않음)
let pwCurNow = '';
function pwOpen(forced, curPw) {
  const F = $('pwForm');
  F.dataset.forced = forced ? '1' : '';
  pwCurNow = curPw || '';
  $('pwTitle').textContent = forced ? '새 비밀번호 정하기' : '비밀번호 변경';
  $('pwNote').textContent = forced
    ? '초기 비밀번호로는 자료를 열 수 없습니다. 새 비밀번호를 정하면 동기화가 시작됩니다.'
    : '새 비밀번호로 바꾸면 다른 PC에서는 다시 로그인해야 합니다.';
  $('pwCurRow').hidden = !!(forced && pwCurNow); // 로그인 상태가 남아 있던 PC(지금 비밀번호를 모름)는 입력 칸을 보임
  $('pwCancel').textContent = forced ? '로그아웃' : '닫기';
  ['pwCur', 'pwNew', 'pwNew2'].forEach(id => ($(id).value = ''));
  lgErr('pwErr', '');
  if (forced) {
    if ($('pwDlg').open) $('pwDlg').close();
    gateShow('pwForm');
  } else {
    $('pwDlg').append(F);
    F.hidden = false;
    if (!$('pwDlg').open) $('pwDlg').showModal();
  }
  $(forced ? 'pwNew' : 'pwCur').focus();
}
async function pwSave() {
  const F = $('pwForm'),
    forced = !!F.dataset.forced,
    a = $('pwNew').value,
    name = DB.me.name;
  if (a.length < 8) return lgErr('pwErr', '새 비밀번호는 8자 이상으로 정하세요', 'pwNew');
  if (a !== $('pwNew2').value) return lgErr('pwErr', '두 칸의 비밀번호가 서로 다릅니다', 'pwNew2');
  const cur = forced && pwCurNow ? pwCurNow : $('pwCur').value;
  if (!cur) return lgErr('pwErr', '지금 비밀번호를 입력하세요', 'pwCur');
  if (a === DB_INIT_PW || a === cur) return lgErr('pwErr', '지금 비밀번호와 다른 비밀번호를 정하세요', 'pwNew');
  busyBtn($('pwSave'));
  try {
    if (cur !== pwCurNow) dbSetSes(await dbToken(name, cur)); // 지금 비밀번호 확인
    // Supabase 「Secure password change」(현재 비밀번호 요구)가 켜져 있어도 되게 지금 비밀번호도 함께 보냄
    await dbFetch('/auth/v1/user', {
      method: 'PUT',
      body: JSON.stringify({ password: await dbPwOf(name, a), current_password: await dbPwOf(name, cur) })
    });
    if (forced) await dbRpc('pay_pw_done');
    dbSetSes(await dbToken(name, a)); // 비밀번호를 바꾸면 예전 로그인 표가 끊길 수 있어 새로 받음
    if (LK.key) await lkAddUser(name, a); // 잠근 PC: 새 비밀번호로 열리게(07a)
    if ($('pwDlg').open) $('pwDlg').close();
    showMsg('비밀번호를 바꿨습니다.');
    pwCurNow = '';
    $('pwCur').value = '';
    if (forced) await dbEnter();
    if (dbOn()) await lgOffSave(name, a);
  } catch (e) {
    const m = (e && e.message) || String(e);
    if (/current.?password|맞지 않습니다|invalid_credentials/i.test(m)) lgErr('pwErr', '지금 비밀번호가 맞지 않습니다', 'pwCur');
    else lgErr('pwErr', m, forced && pwCurNow ? 'pwNew' : 'pwCur');
  }
  $('pwSave').disabled = false;
  $('pwSave').textContent = '비밀번호 저장';
}

/* ---------- 로그인 화면(게이트) ---------- */
const gateOn = () => !window.__TEST_NO_GATE;
const GATE_VIEWS = ['gateBoot', 'gateSetup', 'lgForm', 'lkForm', 'pwForm'];
function gateShow(view) {
  if (view === 'pwForm' && $('pwForm').parentNode !== $('gateBox')) $('gateBox').insertBefore($('pwForm'), $('gateOff'));
  GATE_VIEWS.forEach(id => ($(id).hidden = id !== view));
  $('gateOff').hidden = true;
  $('gate').hidden = false;
  $('app').inert = true;
  document.body.classList.add('gating');
  if (!$('accMenu').hidden) accMenu(false);
}
function gateHide() {
  $('gate').hidden = true;
  $('app').inert = false;
  document.body.classList.remove('gating');
  updCardShow(); // 새로 바뀐 점(19e)
  if (gateOn()) setTimeout(tourStart, 700); // 따라 하기(23b): 이 PC에서 처음 한 번(시험 화면은 로그인 화면이 없어 띄우지 않음)
}
// 왼쪽 면: 사업 · 버전
function gateDraw() {
  $('gateBiz').innerHTML = [...new Set(BIZ.filter(x => x.on).map(x => x.group || x.name))].map(g => `<span>${escA(g)}</span>`).join(''); // 진행 중인 사업의 묶음
  $('gateVer').textContent = '버전 ' + APP_VERSION;
}

/* ---------- 오프라인 ---------- */
// 마지막에 로그인한 직원의 확인값(비밀번호 자체는 남기지 않음 — 이름과 함께 PBKDF2)과 역할 · 접근 사업
async function lgOffHash(name, pw, salt) {
  const k = await crypto.subtle.importKey('raw', dbTE.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return dbHex(
    await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: dbTE.encode(salt + '|' + dbNameNorm(name)), iterations: 210000, hash: 'SHA-256' }, k, 256)
  );
}
async function lgOffSave(name, pw) {
  const salt = dbHex(crypto.getRandomValues(new Uint8Array(16))),
    m = DB.me;
  lsSetJson('lgOff', {
    name: dbNameNorm(name),
    salt,
    h: await lgOffHash(name, pw, salt),
    me: { uid: m.uid, name: m.name, role: m.role, biz: m.biz }
  });
}
async function lgOffOk(name, pw) {
  const o = lsJson('lgOff');
  return !!(o && o.me && o.name === dbNameNorm(name) && (await lgOffHash(name, pw, o.salt)) === o.h);
}
function dbOffline(me) {
  DB.me = { ...me, active: true, must_change: false };
  DB.offline = true;
  gateHide();
  dbBizAllow();
  dbStatus('오프라인 — 이 PC 자료만 씁니다. 인터넷이 연결되면 계정 단추의 [다시 연결]을 누르세요');
}
async function dbReconnect(quiet) {
  if (!DB.ses) {
    DB.offline = false;
    DB.me = null;
    return lgOpen();
  }
  try {
    await dbEnter();
  } catch (e) {
    if (e.net) DB.offline = true;
    if (!quiet || !e.net) dbStatus(e.net ? '아직 서버에 연결하지 못했습니다 — 오프라인으로 계속합니다' : e.message || String(e), !e.net);
  }
}
['focus', 'online'].forEach(ev =>
  addEventListener(ev, () => {
    if (DB.offline && DB.ses && navigator.onLine !== false) dbReconnect(true);
  })
);

const lgReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// 칸 아래 오류 글 + 그 칸으로 초점 + 살짝 흔들림
function lgErr(id, t, focusId) {
  const e = $(id);
  e.textContent = t;
  if (!t) return;
  if (focusId) $(focusId).focus();
  const box = e.closest('form');
  if (box && !lgReduced() && box.animate)
    box.animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 240 });
}
function lgRemember(name) {
  if (lsGet('lgRemember', '1') !== '1') {
    lsDel('lgLast');
    return;
  }
  lsSet('lgLast', name);
  lsSetJson('lgRecent', [name, ...lgRecent().filter(n => n !== name)].slice(0, 3));
}
const lgRecent = () => {
  const a = lsJson('lgRecent');
  return Array.isArray(a) ? a : [];
};
function lgRecentDraw() {
  const a = lgRecent();
  $('lgRecent').hidden = !a.length;
  $('lgRecentList').innerHTML = a
    .map(
      n =>
        `<span class="lg-chip"><button type="button" class="lg-pick" data-pick="${escA(n)}"><i aria-hidden="true">${escA(n.slice(0, 1))}</i>${escA(n)}</button><button type="button" class="lg-x" data-forget="${escA(n)}" aria-label="${escA(n)} 기억 지우기">×</button></span>`
    )
    .join('');
}
function lgOpen() {
  if (!DB.cfg || !(DB.key || LK.wrapped)) return gateShow('gateSetup');
  $('lgName').value = lsGet('lgLast', '');
  $('lgPw').value = '';
  $('lgKeep').checked = lsGet('lgKeep', '1') === '1';
  $('lgRem').checked = lsGet('lgRemember', '1') === '1';
  $('lgCaps').hidden = true;
  lgErr('lgErr', '');
  lgRecentDraw();
  gateShow('lgForm');
  $($('lgName').value ? 'lgPw' : 'lgName').focus();
}
async function lgSubmit(e) {
  e.preventDefault();
  const b = $('lgGo');
  lgErr('lgErr', '');
  lsSet('lgKeep', $('lgKeep').checked ? '1' : '0');
  lsSet('lgRemember', $('lgRem').checked ? '1' : '0');
  DB.keep = $('lgKeep').checked;
  busyBtn(b, '확인 중…');
  const op = perfStart('로그인');
  try {
    if (LK.wrapped && !LK.key && !(await lkTryUser($('lgName').value, $('lgPw').value))) {
      // 이 PC의 비밀번호로는 안 열림: 서버에서 비밀번호부터 확인(틀리면 「맞지 않습니다」, 연결 안 되면 오프라인 안내)
      await dbToken(dbNameNorm($('lgName').value), $('lgPw').value);
      // 맞는 비밀번호인데 안 열림 = 이 계정으로 처음 여는 PC · 다른 곳에서 비밀번호를 바꾼 계정 → 암호 문구로 한 번 열기
      b.disabled = false;
      b.textContent = '로그인';
      perfEnd(op);
      return lkFormOpen();
    }
    if (LK.wrapped && LK.key && !DB.key) await dbKeys(lkSecGet('dbPass'), DB.cfg.url);
    await dbLogin($('lgName').value, $('lgPw').value);
  } catch (err) {
    // 서버에 닿지 않음: 이 PC에서 마지막에 로그인한 직원이면 오프라인으로 열 수 있게
    DB.offOk = !!err.net && (await lgOffOk($('lgName').value, $('lgPw').value).catch(() => false));
    if (DB.offOk) {
      lgErr('lgErr', '');
      $('gateOff').hidden = false;
      $('gateOffGo').focus();
    } else {
      lgErr(
        'lgErr',
        err.net
          ? '서버에 연결하지 못했습니다 — 인터넷 연결을 확인하세요. 오프라인으로는 이 PC에서 마지막에 로그인한 직원만 열 수 있습니다.'
          : /맞지 않습니다/.test(err.message)
            ? '이름 또는 비밀번호가 맞지 않습니다.'
            : err.message || String(err),
        'lgPw'
      );
      $('lgPw').select();
    }
  }
  b.disabled = false;
  perfEnd(op);
  b.textContent = '로그인';
}
function dbCfgOpen() {
  $('dbMsg').textContent = DB.cfg ? '' : 'PC마다 처음 한 번만 넣습니다. 저장한 뒤에는 이름과 비밀번호로 로그인합니다.';
  $('dbMsg').classList.remove('bad');
  $('dbDlg').showModal();
}

/* ---------- 계정 단추 · 메뉴 ---------- */
function accDraw() {
  const me = DB.me,
    on = dbOn(),
    t = DB.note || '';
  $('dbBtn').className = 'accbtn' + (DB.bad ? ' bad' : on ? ' on' : '');
  $('accAv').textContent = DB.bad ? '!' : me ? me.name.slice(0, 1) : '';
  $('accAv').classList.toggle('lock', !me && !DB.bad);
  $('accName').textContent = me ? me.name + '님' : DB.cfg ? '로그인' : '데이터베이스 연결';
  const sub = DB.offline
    ? '오프라인 · 이 PC 자료만'
    : DB.bad
      ? t
      : me
        ? on
          ? DB_ROLE[me.role] + (DB.syncAt ? ` · ${DB.syncAt} 동기화` : '') + (DB.tail || '')
          : t || '확인 중…'
        : '자료는 이 PC에만 저장됩니다';
  $('dbState').textContent = sub;
  $('dbBtn').title = DB.bad ? t : me ? `${me.name} · ${DB_ROLE[me.role]} · 접근 사업: ${dbBizText(me)}` : '';
  $('dbBtn').setAttribute('aria-haspopup', me ? 'menu' : 'dialog');
  $('accStaff').hidden = !(me && me.role === 'admin' && on);
  $('accBiz').hidden = !(me && me.role !== 'viewer' && on); // 사업 관리: 관리자 = 전부, 담당자 = 자기 사업 설정(19f)
  $('accPw').hidden = !on;
  $('dbBtn').classList.toggle('off', !!DB.offline);
  $('accSync').textContent = DB.offline ? '다시 연결' : '지금 동기화';
  perfDraw();
}
function accMenu(open) {
  const m = $('accMenu');
  m.hidden = !open;
  $('dbBtn').setAttribute('aria-expanded', String(!!open));
  if (open) {
    if (!lgReduced() && m.animate)
      m.animate(
        [
          { opacity: 0, transform: 'translateY(6px)' },
          { opacity: 1, transform: 'none' }
        ],
        { duration: 140, easing: 'ease-out' }
      );
    m.querySelector('button:not([hidden])').focus();
  }
}
const ACC_ACT = {
  pw: () => pwOpen(false),
  staff: () => stOpen(),
  biz: () => bmOpen(),
  sync: () => (DB.offline ? dbReconnect() : dbSync(true)),
  cfg: () => dbCfgOpen(),
  upd: () => updListOpen(),
  tour: () => manOpen(), // 사용 방법 창(23c): 매뉴얼 · 따라 하기
  out: () => {
    if (!confirm('로그아웃할까요?\n이 PC에 저장된 자료는 그대로 남고, 다시 로그인해야 프로그램을 쓸 수 있습니다.')) return;
    dbStatus('로그아웃했습니다');
    dbSignOut();
    if (LK.wrapped) {
      lkForget(); // 잠근 PC: 다시 로그인해야 열림 — 화면에 남은 자료도 지우려고 다시 엶
      setTimeout(() => location.reload(), 150);
    }
  },
  forget: () => {
    if (
      !confirm('이 PC에서 연결을 지울까요?\nProject URL · API Key · 암호 문구 · 로그인 기억을 모두 지웁니다. 이 PC에 저장된 자료는 그대로 남습니다.')
    )
      return;
    if (!confirm('다시 쓰려면 연결 설정을 처음부터 넣어야 합니다. 계속할까요?')) return;
    ['dbCfg', 'dbPass', 'lgLast', 'lgRecent', 'lgOff'].forEach(lsDel);
    lkSecPut('dbPass', '');
    lkForget();
    DB.cfg = DB.key = DB.mac = null;
    ['dbUrl', 'dbKey', 'dbPass'].forEach(id => ($(id).value = ''));
    dbStatus('이 PC의 연결 설정을 지웠습니다');
    dbSignOut();
  }
};

/* ---------- 직원 관리 (관리자) ---------- */
let stRows = [];
const stMsg = (t, bad) => {
  $('stMsg').textContent = t;
  $('stMsg').classList.toggle('bad', !!bad);
};
async function stLoad() {
  stRows = await dbFetch('/rest/v1/pay_staff?select=uid,name,role,biz,active,must_change&order=name');
  stDraw();
}
function stDraw() {
  const B = dbBizList(),
    admins = stRows.filter(r => r.role === 'admin' && r.active).length;
  $('stCount').textContent = `${stRows.length}명 · 관리자 ${admins}명`;
  $('stBody').innerHTML = stRows
    .map(r => {
      const self = r.uid === DB.me.uid,
        state = !r.active ? ['off', '사용 중지'] : r.must_change ? ['wait', '비밀번호 변경 전'] : ['ok', '사용 중'];
      return `<tr data-uid="${escA(r.uid)}"><th scope="row">${escA(r.name)}${self ? '<small>본인</small>' : ''}</th>
<td><select data-st="role" aria-label="${escA(r.name)} 역할"${self ? ' disabled' : ''}>${Object.entries(DB_ROLE)
        .map(([k, n]) => `<option value="${k}"${k === r.role ? ' selected' : ''}>${n}</option>`)
        .join('')}</select></td>
<td class="st-biz">${
        r.role === 'admin'
          ? '<span class="st-all">전체</span>'
          : B.map(
              b =>
                `<label><input type="checkbox" data-st="biz" value="${escA(b.k)}"${(r.biz || []).includes(b.k) ? ' checked' : ''}>${escA(b.n)}</label>`
            ).join('')
      }</td>
<td><span class="st-s ${state[0]}">${state[1]}</span></td>
<td class="st-act">${
        self
          ? ''
          : `<button type="button" class="ghost" data-st="reset">초기화</button><button type="button" class="ghost" data-st="active">${r.active ? '중지' : '다시 사용'}</button>`
      }</td></tr>`;
    })
    .join('');
  $('stNewBiz').innerHTML = B.map((b, i) => `<label><input type="checkbox" value="${escA(b.k)}"${i ? '' : ' checked'}>${escA(b.n)}</label>`).join('');
}
async function stOpen() {
  stMsg('불러오는 중…');
  $('stBody').innerHTML = '';
  $('stDlg').showModal();
  try {
    await stLoad();
    stMsg('');
  } catch (e) {
    stMsg(e.message || String(e), true);
  }
}
// 바꾸기 · 초기화 · 중지: 확인 창 → 「저장 중…」 → 서버 함수 → 목록 다시
async function stChange(el) {
  const r = stRows.find(x => x.uid === el.closest('tr').dataset.uid),
    kind = el.dataset.st,
    tr = el.closest('tr'),
    next = { role: r.role, biz: [...tr.querySelectorAll('[data-st=biz]:checked')].map(c => c.value), active: r.active };
  if (r.role === 'admin') next.biz = r.biz || [];
  let ask = '',
    call = () => dbRpc('pay_staff_set', { p_uid: r.uid, p_role: next.role, p_biz: next.biz, p_active: next.active });
  if (kind === 'role') {
    next.role = el.value;
    ask = `「${r.name}」의 역할을 ${DB_ROLE[r.role]} → ${DB_ROLE[next.role]}(으)로 바꿀까요?`;
  } else if (kind === 'biz') ask = `「${r.name}」의 접근 사업을 「${dbBizText({ role: next.role, biz: next.biz })}」(으)로 바꿀까요?`;
  else if (kind === 'active') {
    next.active = !r.active;
    ask = r.active
      ? `「${r.name}」 계정을 사용 중지할까요?\n로그인된 PC가 모두 끊기고, 다시 사용으로 바꿀 때까지 자료를 볼 수 없습니다.`
      : `「${r.name}」 계정을 다시 사용할까요?`;
  } else {
    ask = `「${r.name}」의 비밀번호를 초기 비밀번호(${DB_INIT_PW})로 되돌릴까요?\n로그인된 PC가 모두 끊기고, 본인이 다시 로그인해 새 비밀번호를 정해야 합니다.`;
    call = async () => dbRpc('pay_staff_reset', { p_uid: r.uid, p_init: await dbPwOf(r.name, DB_INIT_PW) });
  }
  if (!confirm(ask)) return stDraw();
  stMsg('저장 중…');
  try {
    await call();
    await stLoad();
    stMsg(kind === 'reset' ? `「${r.name}」의 비밀번호를 ${DB_INIT_PW}(으)로 되돌렸습니다.` : '저장했습니다.');
  } catch (e) {
    stDraw();
    stMsg(e.message || String(e), true);
  }
}
async function stAdd(e) {
  e.preventDefault();
  const name = dbNameNorm($('stNewName').value),
    role = $('stNewRole').value,
    bizs = [...$('stNewBiz').querySelectorAll('input:checked')].map(c => c.value);
  if (!name) return stMsg('이름을 입력하세요', true);
  if (stRows.some(r => r.name === name)) return stMsg('같은 이름의 직원이 있습니다 — 「홍길동2」처럼 구분해서 넣으세요', true);
  if (role !== 'admin' && !bizs.length) return stMsg('접근할 사업을 하나 이상 고르세요', true);
  if (
    !confirm(
      `「${name}」 계정을 만들까요?\n역할: ${DB_ROLE[role]} · 접근 사업: ${dbBizText({ role, biz: bizs })}\n초기 비밀번호는 ${DB_INIT_PW}입니다.`
    )
  )
    return;
  busyBtn($('stAddBtn'));
  stMsg('저장 중…');
  try {
    const init = await dbPwOf(name, DB_INIT_PW),
      { uid } = await dbSignUp(name, DB_INIT_PW);
    await dbRpc('pay_staff_add', { p_uid: uid, p_name: name, p_role: role, p_biz: bizs, p_init: init });
    $('stNewName').value = '';
    await stLoad();
    stMsg(`「${name}」 계정을 만들었습니다. 초기 비밀번호 ${DB_INIT_PW}(으)로 처음 로그인해 새 비밀번호를 정하도록 알려 주세요.`);
  } catch (err) {
    stMsg(err.message || String(err), true);
  }
  $('stAddBtn').disabled = false;
  $('stAddBtn').textContent = '계정 만들기';
}

/* ---------- 동작 연결 ---------- */
$('dbBtn').addEventListener('click', e => {
  e.stopPropagation();
  if (!DB.cfg || !DB.key) return gateOn() ? gateShow('gateSetup') : dbCfgOpen();
  if (!DB.me) return lgOpen();
  accMenu($('accMenu').hidden);
});
$('accMenu').addEventListener('click', e => {
  const b = e.target.closest('[data-acc]');
  if (!b) return;
  accMenu(false);
  ACC_ACT[b.dataset.acc]();
});
document.addEventListener('click', e => {
  if (!$('accMenu').hidden && !e.target.closest('#accMenu')) accMenu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('accMenu').hidden) {
    accMenu(false);
    $('dbBtn').focus();
  }
});
$('dbForm').addEventListener('submit', e => {
  if (e.submitter && e.submitter.id === 'dbSave') {
    e.preventDefault();
    dbCfgSave();
  }
});
$('dbSqlCopy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(DB_SQL);
    dbStatus('초기 설정 SQL을 복사했습니다 — Supabase의 SQL Editor에 붙여 넣고 실행하세요');
  } catch (e) {
    prompt('아래 내용을 복사하세요', DB_SQL);
  }
});
$('lgForm').addEventListener('submit', lgSubmit);
// 이 PC 자료 열기(암호 문구) → 열리면 같은 이름 · 비밀번호로 로그인을 이어서
function lkFormOpen() {
  $('lkPass').value = '';
  lgErr('lkErr', '');
  gateShow('lkForm');
  $('lkPass').focus();
}
$('lkForm').addEventListener('submit', async e => {
  e.preventDefault();
  const b = $('lkGo'),
    pass = $('lkPass').value;
  if (!pass) return lgErr('lkErr', '암호 문구를 넣으세요', 'lkPass');
  busyBtn(b, '여는 중…');
  const ok = await lkTryPass(pass);
  b.disabled = false;
  b.textContent = '열기';
  if (!ok) return lgErr('lkErr', '암호 문구가 맞지 않습니다', 'lkPass');
  $('lkPass').value = '';
  gateShow('lgForm');
  $('lgForm').requestSubmit();
});
$('lkBack').addEventListener('click', () => gateShow('lgForm'));
$('lgCfg').addEventListener('click', dbCfgOpen);
$('lgRecentList').addEventListener('click', e => {
  const p = e.target.closest('[data-pick]'),
    f = e.target.closest('[data-forget]');
  if (p) {
    $('lgName').value = p.dataset.pick;
    $('lgPw').focus();
  } else if (f) {
    lsSetJson(
      'lgRecent',
      lgRecent().filter(n => n !== f.dataset.forget)
    );
    if (lsGet('lgLast', '') === f.dataset.forget) lsDel('lgLast');
    lgRecentDraw();
  }
});
['keydown', 'keyup'].forEach(ev =>
  $('lgPw').addEventListener(ev, e => {
    if (e.getModifierState) $('lgCaps').hidden = !e.getModifierState('CapsLock');
  })
);
$('pwForm').addEventListener('submit', e => {
  e.preventDefault();
  pwSave();
});
$('pwCancel').addEventListener('click', () => {
  if ($('pwForm').dataset.forced) {
    if (!confirm('새 비밀번호를 정하지 않으면 자료를 열 수 없습니다. 로그아웃할까요?')) return;
    return dbSignOut();
  }
  $('pwDlg').close();
});
$('gateCfg').addEventListener('click', dbCfgOpen);
$('gateOffGo').addEventListener('click', () => {
  const o = lsJson('lgOff');
  if (DB.offOk && o && o.me) dbOffline(o.me);
});
// 비밀번호 보기 단추(로그인 · 새 비밀번호 · 암호 문구 공통)
document.addEventListener('click', e => {
  const b = e.target.closest('[data-eye]');
  if (!b) return;
  const i = $(b.dataset.eye),
    show = i.type === 'password';
  i.type = show ? 'text' : 'password';
  b.setAttribute('aria-pressed', String(show));
  b.setAttribute('aria-label', show ? '숨기기' : '보기');
  b.textContent = show ? '숨기기' : '보기';
  i.focus();
});
$('stBody').addEventListener('change', e => {
  if (e.target.dataset.st) stChange(e.target);
});
$('stBody').addEventListener('click', e => {
  const b = e.target.closest('button[data-st]');
  if (b) stChange(b);
});
$('stForm').addEventListener('submit', stAdd);
