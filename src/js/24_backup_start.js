/* =====================================================================
   데이터 백업·복원 (IndexedDB 전체 + 이 프로그램의 설정)
   ===================================================================== */
function bkSkip(k) {
  return /^(dbSynced|bkDir|lk:sec)$/.test(k);
} // 백업·자동 저장 대상에서 뺄 IndexedDB 키
function bkLsKey(k) {
  // 이 프로그램의 설정 키(같은 주소의 다른 프로그램 설정은 건드리지 않음)
  return /^(appBoss|appFmt|appOrg|appOrgByName|appTitle|appFeeTitle|biz|hwOutCv|hwOutParts|hwOutSig|hwOutFmt|insGroupByFile|payBankByName|payClassByName|payClassDefault|payFeeFmt|payFmt|payKind|regLec|regFee|insRatePct|pickSave)(_aisw)?$/.test(
    k
  );
}
function bkCfg() {
  return { mode: 'off', last: '', ...lsJson('bkCfg') };
}
const bkCfgSet = c => lsSetJson('bkCfg', c);
function bkDay(d = new Date()) {
  const z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
var bkTimer = null;
function bkDirty() {
  try {
    const c = bkCfg();
    if (c.mode === 'off' || (c.mode === 'daily' && c.last && c.last.slice(0, 10) === bkDay())) return;
    clearTimeout(bkTimer);
    bkTimer = setTimeout(() => bkAuto(), 120000);
  } catch (e) {}
}
async function bkEnc(v, bins) {
  if (v instanceof Blob) {
    bins.push(v);
    return { $bin: bins.length - 1, t: 'Blob', type: v.type };
  }
  if (v instanceof ArrayBuffer) {
    bins.push(new Blob([v]));
    return { $bin: bins.length - 1, t: 'ArrayBuffer' };
  }
  if (ArrayBuffer.isView(v)) {
    bins.push(new Blob([v]));
    return { $bin: bins.length - 1, t: v.constructor.name };
  }
  if (v instanceof Date) return { $date: v.toISOString() };
  if (Array.isArray(v)) {
    const o = [];
    for (const x of v) o.push(await bkEnc(x, bins));
    return o;
  }
  if (v && typeof v === 'object') {
    if (typeof FileSystemHandle !== 'undefined' && v instanceof FileSystemHandle) return null;
    const o = {};
    for (const k of Object.keys(v)) o[k] = await bkEnc(v[k], bins);
    return o;
  }
  return v;
}
async function bkDec(v, zip) {
  if (Array.isArray(v)) {
    const o = [];
    for (const x of v) o.push(await bkDec(x, zip));
    return o;
  }
  if (v && typeof v === 'object') {
    if ('$date' in v) return new Date(v.$date);
    if ('$bin' in v) {
      const f = zip.file('bin/' + v.$bin);
      const ab = f ? await f.async('arraybuffer') : new ArrayBuffer(0);
      if (v.t === 'Blob') return new Blob([ab], { type: v.type || '' });
      if (v.t === 'ArrayBuffer') return ab;
      const C = self[v.t];
      return C ? new C(ab) : new Uint8Array(ab);
    }
    const o = {};
    for (const k of Object.keys(v)) o[k] = await bkDec(v[k], zip);
    return o;
  }
  return v;
}
/* --- 백업 암호화 (강사서류와 같은 방식: AES-256 암호화 뒤 HMAC-SHA256 위변조 확인, 키는 따로 보관) ---
   키: 'HPK1-' + base64url(32바이트). 이 PC의 localStorage 'bkKey'에만 저장(백업 대상 아님).
   암호화 백업 파일(.zip): backup-info.json(개인정보 없는 요약 + 키 확인값) + backup.enc(IV 16 + 암호문 + MAC 32, 속은 예전 형식 백업 zip) */
const BK_KEY_LS = 'bkKey';
const bkCryptoOk = () => !!(window.crypto && crypto.subtle);
const bkKeyText = () => lkSecGet(BK_KEY_LS); // 잠근 PC는 잠긴 자료 안(07a)
const bkKeyNorm = t =>
  'HPK1-' +
  String(t)
    .replace(/\s+/g, '')
    .replace(/^HPK1-/i, ''); // 붙여 넣은 키 → 저장 형식
function bkKeyBytes(t) {
  const s = String(t || '')
    .replace(/\s+/g, '')
    .replace(/^HPK1-/i, '');
  if (!/^[A-Za-z0-9_-]{43}$/.test(s)) return null;
  try {
    const u = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='), c => c.charCodeAt(0));
    return u.length === 32 ? u : null;
  } catch (e) {
    return null;
  }
}
function bkKeyNewText() {
  const u = crypto.getRandomValues(new Uint8Array(32));
  return (
    'HPK1-' +
    btoa(String.fromCharCode(...u))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')
  );
}
async function bkKeys(raw) {
  const te = new TextEncoder(),
    base = await crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveKey']);
  const d = (info, alg, use) =>
    crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: te.encode('hoseo-pay backup|' + info) },
      base,
      alg,
      false,
      use
    );
  const enc = await d('enc', { name: 'AES-CBC', length: 256 }, ['encrypt', 'decrypt']),
    mac = await d('mac', { name: 'HMAC', hash: 'SHA-256', length: 256 }, ['sign', 'verify']);
  const chk = new Uint8Array(await crypto.subtle.sign('HMAC', mac, te.encode('key-check'))).slice(0, 6);
  const hex = [...chk]
    .map(x => x.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return { enc, mac, kid: hex.match(/.{4}/g).join('-') };
}
async function bkSeal(blob, K) {
  const iv = crypto.getRandomValues(new Uint8Array(16)),
    ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, K.enc, await blob.arrayBuffer()));
  const body = new Uint8Array(16 + ct.length);
  body.set(iv);
  body.set(ct, 16);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', K.mac, body));
  return new Blob([body, mac]);
}
async function bkUnseal(ab, K) {
  const u = new Uint8Array(ab);
  if (u.length < 16 + 16 + 32) throw new Error('백업 파일이 손상되었습니다');
  const body = u.subarray(0, u.length - 32),
    mac = u.subarray(u.length - 32);
  if (!(await crypto.subtle.verify('HMAC', K.mac, mac, body))) throw new Error('백업 키가 맞지 않거나 파일이 손상되었습니다');
  return crypto.subtle.decrypt({ name: 'AES-CBC', iv: body.subarray(0, 16) }, K.enc, body.subarray(16));
}
// 암호화 묶음 만들기: 키가 없으면 null. 키가 있는데 암호화할 수 없으면 평문으로 저장하지 않고 멈춤
async function bkEncWrap(blob, info) {
  const kt = bkKeyText();
  if (!kt) return null;
  const raw = bkKeyBytes(kt);
  if (!raw) throw new Error('이 PC에 저장된 백업 키가 올바르지 않습니다 — [데이터 백업·복원 → 키 지우기] 뒤 따로 보관한 키를 다시 입력하세요');
  if (!bkCryptoOk()) throw new Error('이 브라우저에서는 암호화를 쓸 수 없습니다(https 주소로 접속하세요)');
  if (noZip()) throw new Error('압축 라이브러리를 불러오지 못했습니다');
  const K = await bkKeys(raw),
    zip = new JSZip();
  zip.file('backup-info.json', JSON.stringify({ ...info, enc: 'enc1', kid: K.kid }));
  zip.file('backup.enc', await bkSeal(blob, K));
  return zip.generateAsync({ type: 'blob', compression: 'STORE' });
}
// 암호화 묶음 풀기: { ab, info }. 이 PC 키가 없거나 다르면 키 입력 칸을 띄우고 null(mode: 'restore' 데이터 백업 / 'manual' 수기 입력 백업)
async function bkDecryptZip(zip, f, keyText, mode) {
  const ef = zip.file('backup.enc'),
    inf = zip.file('backup-info.json'),
    I = inf ? JSON.parse(await inf.async('string')) : {};
  if (!ef || (I.app && I.app !== 'hoseo-pay')) throw new Error('이 프로그램의 백업 파일이 아닙니다');
  if (!bkCryptoOk()) throw new Error('이 브라우저에서는 암호화를 풀 수 없습니다(https 주소로 접속하세요)');
  const mine = bkKeyText(),
    raw = bkKeyBytes(keyText || mine),
    K = raw ? await bkKeys(raw) : null,
    kidTxt = I.kid ? ` (이 백업의 키 확인값 ${I.kid})` : '';
  if (!K || (I.kid && K.kid !== I.kid)) {
    if (keyText) throw new Error('백업 키가 맞지 않습니다' + kidTxt);
    bkAsk(
      mode,
      (mine ? '이 백업은 다른 백업 키로 암호화되어 있습니다.' : '암호화된 백업입니다.') + ` 따로 보관한 백업 키를 붙여 넣으세요${kidTxt}.`,
      f
    );
    bkMsg('');
    return null;
  }
  bkMsg('암호를 푸는 중…');
  const ab = await bkUnseal(await ef.async('arraybuffer'), K);
  bkAskHide();
  if (keyText && !mine && confirm(`이 백업 키(키 확인값 ${K.kid})를 이 PC에도 저장할까요?\n저장하면 이후 이 PC의 백업도 같은 키로 암호화됩니다.`)) {
    await lkSecPut(BK_KEY_LS, bkKeyNorm(keyText));
    await bkKeyRender();
  }
  return { ab, info: I };
}
async function bkMake() {
  const { blob, info } = await bkMakePlain();
  return (await bkEncWrap(blob, { ...info, format: 2 })) || blob;
}
async function bkMakePlain() {
  if (noZip()) throw new Error('압축 라이브러리를 불러오지 못했습니다');
  const bins = [],
    kv = {};
  for (const k of await idb.keys()) {
    if (bkSkip(k)) continue;
    kv[k] = await bkEnc(await idb.get(k), bins);
  }
  const ls = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (bkLsKey(k)) ls[k] = localStorage.getItem(k);
    }
  } catch (e) {}
  const zip = new JSZip();
  const nApps = ((kv.aiswData && kv.aiswData.apps) || []).length;
  const info = { app: 'hoseo-pay', format: 1, version: APP_VERSION, created: new Date().toISOString(), apps: nApps };
  zip.file('backup.json', JSON.stringify({ ...info, kv, ls }));
  bins.forEach((b, i) => zip.file('bin/' + i, b));
  return { blob: await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } }), info };
}
/* --- 백업 키 화면 --- */
async function bkKeyRender() {
  const kt = bkKeyText(),
    raw = bkKeyBytes(kt),
    ok = bkCryptoOk();
  let kid = '';
  if (raw && ok)
    try {
      kid = (await bkKeys(raw)).kid;
    } catch (e) {}
  const st = $('bkKeyState');
  if (!ok) {
    st.className = 'bkkey off';
    st.innerHTML = '<b>암호화를 쓸 수 없음</b><small>이 브라우저에서는 암호화를 쓸 수 없습니다(https 주소로 접속하세요).</small>';
  } else if (kt && !raw) {
    st.className = 'bkkey off';
    st.innerHTML =
      '<b>저장된 백업 키가 올바르지 않음</b><small>[키 지우기] 뒤 따로 보관한 키를 [다른 PC의 키 입력]으로 다시 넣으세요. 그 전까지 백업하지 않습니다.</small>';
  } else if (raw) {
    st.className = 'bkkey on';
    st.innerHTML = `<b>암호화 사용 중</b> · 키 확인값 <code>${esc(kid)}</code><small>백업 파일 전체를 이 키로 암호화합니다(자동 백업 포함). 키를 잃으면 암호화된 백업을 복원할 수 없습니다.</small>`;
  } else {
    st.className = 'bkkey off';
    st.innerHTML =
      '<b>암호화 안 됨</b><small>백업 파일에 개인식별번호·계좌번호가 그대로 들어갑니다. [백업 키 만들기]를 누르면 이후 백업은 모두 암호화됩니다.</small>';
  }
  $('bkKeyNew').hidden = !ok || !!kt;
  $('bkKeyEnter').hidden = !ok || !!kt;
  $('bkKeyView').hidden = !raw;
  $('bkKeyFile').hidden = !raw;
  $('bkKeyDel').hidden = !kt;
  bkHintSet();
  $('bkNote').textContent = raw
    ? '백업 파일은 백업 키로 암호화됩니다. 백업 키는 백업 파일과 다른 곳에 따로 보관하세요.'
    : '개인식별번호·계좌번호가 들어 있는 파일입니다. 보관에 유의하세요.';
  return kid;
}
// 수기 입력 화면의 백업 안내 글
function bkHintSet() {
  const e = $('eBkHint');
  if (e) e.textContent = bkKeyBytes(bkKeyText()) ? '백업 파일은 백업 키로 암호화됩니다' : '백업 파일에는 개인식별번호·계좌가 있어요 — 안전하게 보관';
}
function bkKeyBox(kt, kid, fresh) {
  const box = $('bkKeyShow');
  box.innerHTML =
    (fresh ? '<b>백업 키를 만들었습니다.</b> 지금 복사하거나 키 파일로 저장해 PC 밖에 따로 보관하세요(인쇄 후 잠금 보관 등).' : '백업 키') +
    `<code id="bkKeyTxt">${esc(kt)}</code>키 확인값 ${esc(kid)} · <b>키를 잃으면 암호화된 백업을 복원할 수 없습니다.</b>` +
    '<div class="bkrow" style="margin-top:8px"><button type="button" class="ghost" id="bkKeyCopy">복사</button><button type="button" class="ghost" id="bkKeyFile2">키 파일 저장</button><button type="button" class="ghost" id="bkKeyHide">숨기기</button></div>';
  box.hidden = false;
  $('bkKeyCopy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(kt);
      bkMsg('백업 키를 복사했습니다. 메모장 등에 붙여 넣어 따로 보관하세요.');
    } catch (e) {
      getSelection().selectAllChildren($('bkKeyTxt'));
      bkMsg('복사하지 못했습니다 — 키를 선택해 두었으니 Ctrl+C로 복사하세요.', true);
    }
  };
  $('bkKeyFile2').onclick = () => bkKeySaveFile();
  $('bkKeyHide').onclick = () => {
    box.hidden = true;
    box.innerHTML = '';
  };
}
async function bkKeySaveFile() {
  const kt = bkKeyText(),
    raw = bkKeyBytes(kt);
  if (!raw) return;
  const kid = (await bkKeys(raw)).kid;
  const txt = [
    '호서대학교 강사료·자문료 통합 처리 시스템 — 데이터 백업 키',
    '',
    '백업 키: ' + kt,
    '키 확인값: ' + kid,
    '저장한 날: ' + bkDay(),
    '',
    '- 암호화된 백업 파일을 복원할 때 이 키가 필요합니다. 키를 잃으면 복원할 수 없습니다.',
    '- 백업 파일과 다른 곳(USB·인쇄 후 잠금 보관 등)에 보관하고, 공유 폴더·메일에 두지 마세요.',
    '- 다른 PC에서도 같은 키로 백업하려면 [데이터 백업·복원 → 다른 PC의 키 입력]에 넣으세요.'
  ].join('\r\n');
  startDownload(new Blob(['﻿' + txt], { type: 'text/plain;charset=utf-8' }), '강사료시스템_백업키.txt');
  bkMsg('「강사료시스템_백업키.txt」를 저장했습니다 — 백업 파일과 다른 곳에 옮겨 보관하고 [다운로드] 폴더에서는 지우세요.');
}
var bkAskMode = '',
  bkPend = null; // 키 입력 칸 용도('enter' 다른 PC 키 저장 / 'restore' 복원), 키를 기다리는 백업 파일
function bkAsk(mode, label, f) {
  if (!$('bkDlg').open) {
    $('bkKeyShow').hidden = true;
    $('bkKeyShow').innerHTML = '';
    bkKeyRender();
    $('bkDlg').showModal();
  }
  bkAskMode = mode;
  bkPend = f || null;
  $('bkAskLabel').textContent = label;
  $('bkAskIn').value = '';
  $('bkAsk').hidden = false;
  $('bkAskIn').focus();
}
function bkAskHide() {
  bkAskMode = '';
  bkPend = null;
  $('bkAsk').hidden = true;
  $('bkAskIn').value = '';
}
$('bkKeyNew').addEventListener('click', async () => {
  if (bkKeyText()) return;
  try {
    const kt = bkKeyNewText(),
      kid = (await bkKeys(bkKeyBytes(kt))).kid;
    if (LK.wrapped) await lkSecPut(BK_KEY_LS, kt);
    else localStorage.setItem(BK_KEY_LS, kt); // 저장 실패를 알리려고 lsSet 대신 직접
    await bkKeyRender();
    bkKeyBox(kt, kid, true);
    bkMsg('');
  } catch (e) {
    console.error(e);
    bkMsg('백업 키를 만들지 못했습니다: ' + (e.message || e), true);
  }
});
$('bkKeyEnter').addEventListener('click', () => bkAsk('enter', '다른 PC에서 만든 백업 키를 붙여 넣으세요. 이 PC의 백업도 같은 키로 암호화됩니다.'));
$('bkKeyView').addEventListener('click', async () => {
  const kt = bkKeyText(),
    raw = bkKeyBytes(kt);
  if (raw) bkKeyBox(kt, (await bkKeys(raw)).kid, false);
});
$('bkKeyFile').addEventListener('click', () => bkKeySaveFile());
$('bkKeyDel').addEventListener('click', async () => {
  if (
    !confirm(
      '이 PC에서 백업 키를 지웁니다.\n\n- 이후 백업은 암호화되지 않습니다.\n- 이미 만든 암호화 백업을 복원하려면 따로 보관한 키가 있어야 합니다.\n\n키를 따로 보관해 두었습니까? 계속할까요?'
    )
  )
    return;
  await lkSecPut(BK_KEY_LS, '');
  $('bkKeyShow').hidden = true;
  $('bkKeyShow').innerHTML = '';
  await bkKeyRender();
  bkMsg('이 PC에서 백업 키를 지웠습니다.');
});
$('bkAskNo').addEventListener('click', () => {
  bkAskHide();
  bkMsg('');
});
$('bkAskIn').addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    $('bkAskOk').click();
  }
});
$('bkAskOk').addEventListener('click', async () => {
  const t = $('bkAskIn').value,
    raw = bkKeyBytes(t);
  if (!raw) {
    bkMsg('백업 키 형식이 아닙니다 — HPK1-로 시작하는 키 전체를 붙여 넣으세요.', true);
    return;
  }
  if (bkAskMode === 'enter') {
    if (bkKeyText()) return;
    try {
      const kid = (await bkKeys(raw)).kid;
      if (LK.wrapped) await lkSecPut(BK_KEY_LS, bkKeyNorm(t));
      else localStorage.setItem(BK_KEY_LS, bkKeyNorm(t)); // 저장 실패를 알리려고 lsSet 대신 직접(실패하면 catch로)
      bkAskHide();
      await bkKeyRender();
      bkMsg(`백업 키를 저장했습니다(키 확인값 ${kid}). 이후 이 PC의 백업도 이 키로 암호화됩니다.`);
    } catch (e) {
      bkMsg('백업 키를 저장하지 못했습니다: ' + (e.message || e), true);
    }
  } else if (bkAskMode === 'restore' && bkPend) bkRestore(bkPend, t);
  else if (bkAskMode === 'manual' && bkPend) manRestoreZip(bkPend, t);
});
function bkShow(warn) {
  const c = bkCfg(),
    last = c.last ? atText(c.last) : '';
  $('bkState').innerHTML = `데이터 백업·복원<small>${warn ? esc(warn) : last ? '마지막 ' + esc(last) : '백업한 적 없음'}</small>`;
  $('bkBtn').className = 'dbbtn bkbtn' + (warn ? ' warn' : c.last ? ' on' : '');
  $('bkLast').textContent = c.last ? `마지막 백업 ${bkDay(new Date(c.last))} ${atText(c.last).split(' ').pop()}` : '백업한 적 없음';
  document.querySelectorAll('input[name=bkMode]').forEach(r => {
    r.checked = r.value === c.mode;
  });
}
function bkDone() {
  const c = bkCfg();
  c.last = new Date().toISOString();
  bkCfgSet(c);
  bkShow();
}
const bkMsg = (t, bad) => {
  $('bkMsg').textContent = t;
  $('bkMsg').style.color = bad ? '#B42318' : '';
};
async function bkHasData() {
  try {
    return (await idb.keys()).some(k => !bkSkip(k));
  } catch (e) {
    return false;
  }
}
async function bkAuto() {
  const c = bkCfg();
  try {
    if (c.mode === 'dir') {
      const h = await idb.get('bkDir').catch(() => null);
      if (!h) {
        bkShow('자동 백업 폴더를 다시 선택하세요');
        return;
      }
      if ((await h.queryPermission({ mode: 'readwrite' })) !== 'granted') {
        bkShow('자동 백업: 폴더 권한 허용 필요');
        return;
      }
      const blob = await bkMake(),
        name = `강사료시스템_백업_${bkDay()}.zip`;
      const fh = await h.getFileHandle(name, { create: true }),
        w = await fh.createWritable();
      await w.write(blob);
      await w.close();
      const old = bkDay(new Date(Date.now() - 14 * 864e5));
      for await (const [n, x] of h.entries()) {
        const m = /^강사료시스템_백업_(\d{4}-\d{2}-\d{2})\.zip$/.exec(n);
        if (x.kind === 'file' && m && m[1] < old) await h.removeEntry(n).catch(() => {});
      }
      bkDone();
    } else if (c.mode === 'daily') {
      if (c.last && c.last.slice(0, 10) === bkDay()) return;
      if (!(await bkHasData())) return;
      startDownload(await bkMake(), `강사료시스템_백업_${bkDay()}.zip`);
      bkDone();
    }
  } catch (e) {
    console.error(e);
    bkShow('자동 백업 실패');
  }
}
$('bkBtn').addEventListener('click', async () => {
  bkShow();
  bkMsg('');
  const h = await idb.get('bkDir').catch(() => null);
  $('bkDirName').textContent = h ? `「${h.name}」` : '';
  if (typeof window.showDirectoryPicker !== 'function') {
    const r = document.querySelector('input[name=bkMode][value=dir]');
    r.disabled = true;
    $('bkPickDir').disabled = true;
    $('bkDirName').textContent = '이 브라우저는 폴더 저장을 지원하지 않습니다(Chrome·Edge 사용)';
  }
  if (bkCfg().mode === 'dir' && h && (await h.queryPermission({ mode: 'readwrite' })) !== 'granted')
    $('bkDirName').textContent = `「${h.name}」 — [폴더 선택]을 눌러 권한을 다시 허용하세요`;
  bkAskHide();
  $('bkKeyShow').hidden = true;
  $('bkKeyShow').innerHTML = '';
  await bkKeyRender();
  $('bkDlg').showModal();
});
$('bkNow').addEventListener('click', async () => {
  bkMsg('백업 파일을 만드는 중…');
  try {
    const blob = await bkMake(),
      d = new Date(),
      name = `강사료시스템_백업_${bkDay(d)}_${pad2(d.getHours())}${pad2(d.getMinutes())}.zip`;
    let how = 'dl';
    if (canPick && $('pick').checked) {
      try {
        const fh = await window.showSaveFilePicker({
          suggestedName: name,
          types: [{ description: '백업 파일', accept: { 'application/zip': ['.zip'] } }]
        });
        const w = await fh.createWritable();
        await w.write(blob);
        await w.close();
        how = 'pick';
      } catch (e) {
        if (e && e.name === 'AbortError') {
          bkMsg('백업을 취소했습니다.');
          return;
        }
      }
    }
    if (how === 'dl') startDownload(blob, name);
    bkDone();
    bkMsg(`「${name}」(으)로 저장했습니다${how === 'dl' ? ' — [다운로드] 폴더(Ctrl+J)' : ''}.`);
  } catch (e) {
    console.error(e);
    bkMsg('백업하지 못했습니다: ' + (e.message || e), true);
  }
});
document.querySelectorAll('input[name=bkMode]').forEach(r =>
  r.addEventListener('change', async () => {
    const c = bkCfg();
    c.mode = r.value;
    bkCfgSet(c);
    if (r.value === 'dir' && !(await idb.get('bkDir').catch(() => null))) {
      bkMsg('[폴더 선택]으로 백업을 저장할 폴더를 고르세요.');
    } else
      bkMsg(
        r.value === 'off'
          ? '자동 백업을 껐습니다.'
          : r.value === 'daily'
            ? '하루 한 번 자동으로 백업 파일을 내려받습니다.'
            : '자료가 바뀌면 2분 뒤 고른 폴더에 저장합니다.'
      );
    bkShow();
    if (r.value !== 'off') bkDirty();
  })
);
$('bkPickDir').addEventListener('click', async () => {
  try {
    let h = await idb.get('bkDir').catch(() => null);
    if (h && (await h.queryPermission({ mode: 'readwrite' })) !== 'granted' && (await h.requestPermission({ mode: 'readwrite' })) === 'granted') {
      /* 같은 폴더 권한만 다시 허용 */
    } else h = await window.showDirectoryPicker({ mode: 'readwrite', id: 'hoseo-pay-backup' });
    await idb.set('bkDir', h);
    const c = bkCfg();
    c.mode = 'dir';
    bkCfgSet(c);
    $('bkDirName').textContent = `「${h.name}」`;
    bkShow();
    bkMsg('저장 중…');
    await bkAuto();
    bkMsg(`「${h.name}」 폴더에 백업했습니다. 이후 자료가 바뀌면 2분 뒤 자동 저장합니다.`);
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    console.error(e);
    bkMsg('폴더를 고르지 못했습니다: ' + (e.message || e), true);
  }
});
$('bkRestoreBtn').addEventListener('click', () => {
  $('bkFile').value = '';
  $('bkFile').click();
});
$('bkFile').addEventListener('change', () => {
  const f = $('bkFile').files[0];
  if (!f) return;
  bkAskHide();
  bkRestore(f);
});
// 복원: keyText = 키 입력 칸에 넣은 키(없으면 이 PC의 키)
async function bkRestore(f, keyText) {
  const over = document.querySelector('input[name=bkHow]:checked').value === 'over';
  try {
    if (noZip()) return;
    let zip = await JSZip.loadAsync(await f.arrayBuffer());
    if (zip.file('backup.enc')) {
      const r = await bkDecryptZip(zip, f, keyText, 'restore');
      if (!r) return;
      if (r.info.kind === 'manual') throw new Error('수기 입력 백업 파일입니다 — 「수기 입력」의 [복원]으로 불러오세요');
      zip = await JSZip.loadAsync(r.ab);
    }
    const jf = zip.file('backup.json');
    if (!jf) throw new Error('이 프로그램의 백업 파일이 아닙니다');
    const B = JSON.parse(await jf.async('string'));
    if (B.app !== 'hoseo-pay') throw new Error('이 프로그램의 백업 파일이 아닙니다');
    const when = B.created ? `${bkDay(new Date(B.created))} ${atText(B.created).split(' ').pop()}` : '';
    if (
      !confirm(
        `백업 파일: ${when} (버전 ${B.version || '?'}) · 지급신청서 ${B.apps || 0}건\n\n` +
          (over ? '지금 이 PC의 자료를 모두 지우고 백업 내용으로 바꿉니다. 계속할까요?' : '지금 자료에 백업에만 있는 내용을 더합니다. 계속할까요?')
      )
    )
      return;
    bkMsg('복원 중…');
    const kv = {};
    for (const k of Object.keys(B.kv || {})) kv[k] = await bkDec(B.kv[k], zip);
    if (over) {
      for (const k of await idb.keys()) if (!bkSkip(k)) await idb.del(k);
      for (const k of Object.keys(kv)) await idb.set(k, kv[k]);
      try {
        Object.keys(localStorage)
          .filter(bkLsKey)
          .forEach(k => localStorage.removeItem(k));
      } catch (e) {}
      Object.entries(B.ls || {}).forEach(([k, v]) => {
        try {
          localStorage.setItem(k, v);
        } catch (e) {}
      });
    } else {
      for (const k of Object.keys(kv)) {
        const cur = await idb.get(k).catch(() => undefined),
          v = kv[k];
        if (cur === undefined || cur === null) {
          await idb.set(k, v);
          continue;
        }
        if (k === 'aiswData') {
          const ids = new Set((cur.apps || []).map(a => a.id));
          cur.apps = [...(cur.apps || []), ...(v.apps || []).filter(a => !ids.has(a.id))];
          cur.cv = { ...(v.cv || {}), ...(cur.cv || {}) };
          await idb.set(k, cur);
        } else if (k === 'workData') {
          const key = r => (r.name || '') + '|' + String(r.jumin || '').replace(/\D/g, '');
          const have = new Set((cur.roster || []).map(key));
          cur.roster = [...(cur.roster || []), ...(v.roster || []).filter(r => !have.has(key(r)))];
          cur.lessons = cur.lessons || {};
          Object.entries(v.lessons || {}).forEach(([m, L]) => {
            if (!cur.lessons[m] || !cur.lessons[m].length) cur.lessons[m] = L;
          });
          await idb.set(k, cur);
        } else if (k === 'payHist') {
          cur.groups = cur.groups || {};
          if (v.alias) {
            cur.alias = cur.alias || {};
            Object.entries(v.alias).forEach(([b, m]) => {
              cur.alias[b] = { ...m, ...(cur.alias[b] || {}) };
            });
          }
          if (v.period) {
            cur.period = cur.period || {};
            Object.entries(v.period).forEach(([b, m]) => {
              cur.period[b] = { ...m, ...(cur.period[b] || {}) };
            });
          }
          if (v.budget) {
            // 예산: 지금 PC에 없는 사업·구분·학년도만 더하고, 있으면 백업에만 있는 추가 예정을 더함
            cur.budget = cur.budget || {};
            Object.entries(v.budget).forEach(([b, P]) => {
              const cb = (cur.budget[b] = cur.budget[b] || {});
              Object.entries(P || {}).forEach(([pt, Y]) => {
                const cp = (cb[pt] = cb[pt] || {});
                Object.entries(Y || {}).forEach(([y, x]) => {
                  if (!cp[y]) cp[y] = x;
                  else {
                    const ids = new Set((cp[y].extra || []).map(e => e.id));
                    cp[y].extra = [...(cp[y].extra || []), ...((x && x.extra) || []).filter(e => !ids.has(e.id))];
                  }
                });
              });
            });
          }
          if (v.rowMove) {
            cur.rowMove = cur.rowMove || {};
            Object.entries(v.rowMove).forEach(([b, m]) => {
              cur.rowMove[b] = { ...m, ...(cur.rowMove[b] || {}) };
            });
          }
          Object.entries(v.groups || {}).forEach(([gk, g]) => {
            const c = cur.groups[gk];
            if (!c) {
              cur.groups[gk] = g;
              return;
            }
            const ids = new Set((c.files || []).map(x => x.id));
            c.files = [...(c.files || []), ...(g.files || []).filter(x => !ids.has(x.id))];
            c.specs = c.specs || {};
            if (c.spec && !c.specMoved) {
              c.specs[''] = c.spec;
              c.specMoved = true;
            }
            const gs = g.specs || (g.spec ? { '': g.spec } : {});
            Object.entries(gs).forEach(([k, sp]) => {
              if (!c.specs[k] || sp.at > c.specs[k].at) c.specs[k] = sp;
            });
            if (g.done) {
              c.done = c.done || {};
              Object.entries(g.done).forEach(([k, d]) => {
                c.done[k] = { ...d, ...(c.done[k] || {}) };
              });
            }
            if (g.noIns) c.noIns = { ...g.noIns, ...(c.noIns || {}) }; // 보험료 제외 기안 표시
          });
          await idb.set(k, cur);
        } else if (k === 'workSets') {
          const have = new Set((cur.list || []).map(d => d.id));
          cur.list = [...(cur.list || []), ...(v.list || []).filter(d => !have.has(d.id))];
          await idb.set(k, cur);
        } else if (k === 'drafts') {
          const have = new Set((cur.list || []).map(d => d.id));
          cur.list = [...(cur.list || []), ...(v.list || []).filter(d => !have.has(d.id))];
          await idb.set(k, cur);
        } else if (k === 'hwpOutTpl' && typeof cur === 'object') {
          await idb.set(k, { ...v, ...cur });
        } // 그 밖의 키(양식·파일)는 지금 것을 그대로
      }
      Object.entries(B.ls || {}).forEach(([k, v]) => {
        try {
          const c = localStorage.getItem(k);
          if (c === null || c === '' || c === '[]' || c === '{}') {
            localStorage.setItem(k, v);
            return;
          }
          const a = JSON.parse(c),
            b = JSON.parse(v);
          if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b))
            localStorage.setItem(k, JSON.stringify({ ...b, ...a }));
        } catch (e) {}
      });
    }
    bkMsg('복원했습니다. 화면을 다시 엽니다…');
    setTimeout(() => location.reload(), 800);
  } catch (e) {
    console.error(e);
    bkMsg('복원하지 못했습니다: ' + (e.message || e), true);
  }
}
bkShow();
bkHintSet();
setTimeout(() => {
  const c = bkCfg();
  if (c.mode === 'daily') bkAuto();
  else if (c.mode === 'dir')
    idb
      .get('bkDir')
      .then(
        h =>
          h &&
          h.queryPermission({ mode: 'readwrite' }).then(p => {
            if (p !== 'granted') bkShow('자동 백업: 폴더 권한 허용 필요');
          })
      )
      .catch(() => {});
}, 8000);
if (lsGet('payKind', 'lec') === 'fee') setAppPart('fee');
// 처음 접속: 「지급신청서 등록」 / 다시 접속: 마지막에 보던 화면
(() => {
  let m = lsGet('lastMode', 'edit');
  if (!MODE_META[m] || (isFee() && !FEE_MODES.includes(m))) m = isFee() ? 'hwp' : 'edit';
  setMode(m);
})();
// 처리 현황으로 시작할 때: 다른 화면은 저장 자료를 읽은 뒤 각자 다시 그리지만 처리 현황은 그려 주는 곳이 없어 빈 화면으로 남았음
// → 수기 입력 · 기안 · 신청서 자료를 다 읽으면(최대 5초) 한 번 그림
(function bootStat(n = 0) {
  if (mode !== 'stat') return;
  if ((workLoaded && wsReady && draftsLoaded && aiswLoaded) || n > 50) return render();
  setTimeout(() => bootStat(n + 1), 100);
})();
