/* =====================================================================
   업데이트 내역 · 새 버전 알림
   - 내역: src/changes.json(빌드가 APP_CHANGES로 넣음, 맨 위 판 = APP_VERSION이어야 빌드됨)
   - 새로 바뀐 점 카드: 이 브라우저에서 마지막으로 확인한 판(lsGet('updSeen')) 뒤의 항목을 로그인 뒤 한 번. [확인했습니다] = 지금 판까지 읽음, [닫기] = 이번 접속 동안만 숨김
   - 업데이트 내역 창: 계정 메뉴 「업데이트 내역 (새 n)」, 새 기능 · 개선 · 고침으로 거르기
   - 새 버전 알림 띠: 인터넷 주소로 열었을 때 같은 곳의 version.json을 10분마다 · 창으로 돌아올 때 읽어, 더 새 판이면 화면 맨 위에.
     [새로 고침] = 저장 · 동기화가 끝나길 기다렸다가 주소 끝에 ?v=새판을 붙여 엶(브라우저에 남은 예전 파일을 피함)
   ===================================================================== */
const APP_CHANGES = '@@json:changes.json@@'; // 빌드가 따옴표째 JSON으로 바꿈
const UPD = { hideCard: false, later: '', latest: '', kind: 'all', timer: 0 };
const UPD_KIND = { new: '새 기능', imp: '개선', fix: '고침' };
// 판 비교: 2026.12.17-8 < 2026.12.21 < 2026.12.21-2
function verCmp(a, b) {
  const n = v =>
      String(v || '')
        .split(/[.-]/)
        .map(x => +x || 0),
    x = n(a),
    y = n(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}
// 이 브라우저에서 아직 확인하지 않은 판들(처음 쓰는 브라우저면 지금 판 하나)
function updUnseen() {
  const seen = lsGet('updSeen', '');
  return seen ? APP_CHANGES.filter(e => verCmp(e.v, seen) > 0) : APP_CHANGES.slice(0, 1);
}
const updCount = () => updUnseen().reduce((n, e) => n + e.items.length, 0);
const updItem = it =>
  `<li><span class="upd-k ${escA(it.k)}">${UPD_KIND[it.k]}</span><span><b>${esc(it.t)}</b><small>${esc(it.w)} · ${esc(it.s)}</small></span></li>`;
function updDraw() {
  const n = updCount();
  $('accUpd').innerHTML = '업데이트 내역' + (n ? ` <span class="upd-n">새 ${n}</span>` : '');
}
// 새로 바뀐 점 카드: 로그인 화면이 사라진 뒤(gateHide)에 부름
function updCardShow() {
  const list = updUnseen();
  updDraw();
  if (UPD.hideCard || !list.length) return ($('updCard').hidden = true);
  $('updCardVer').textContent =
    `${list[0].v}${list.length > 1 ? ` 외 ${list.length - 1}개 판` : ''} · ${list.reduce((n, e) => n + e.items.length, 0)}개`;
  const items = list.flatMap(e => e.items);
  $('updCardList').innerHTML =
    items.slice(0, 4).map(updItem).join('') +
    (items.length > 4 ? `<li class="upd-more">외 ${items.length - 4}개 — [전체 내역]에서 볼 수 있습니다</li>` : '');
  $('updCard').hidden = false;
}
function updSeenNow() {
  lsSet('updSeen', APP_VERSION);
  $('updCard').hidden = true;
  updDraw();
}
// 업데이트 내역 창
function updListDraw() {
  const k = UPD.kind,
    seen = lsGet('updSeen', '');
  document.querySelectorAll('#updKinds button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === k)));
  $('updList').innerHTML = APP_CHANGES.map(e => {
    const items = e.items.filter(it => k === 'all' || it.k === k);
    if (!items.length) return '';
    const isNew = !seen || verCmp(e.v, seen) > 0;
    return `<section><h4>${esc(e.v)}<small>${esc(e.d)}</small>${isNew ? '<span class="upd-n">새</span>' : ''}${e.v === APP_VERSION ? '<span class="upd-cur">지금 버전</span>' : ''}</h4><ul>${items.map(updItem).join('')}</ul></section>`;
  }).join('');
}
function updListOpen() {
  UPD.kind = 'all';
  updListDraw();
  $('updDlg').showModal();
}
// 새 버전 확인(인터넷 주소로 열었을 때만)
async function updCheck() {
  if (!/^https?:$/.test(location.protocol)) return;
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const v = (await r.json()).v;
    if (v && verCmp(v, APP_VERSION) > 0) {
      UPD.latest = v;
      $('updBandText').textContent = `새 버전이 나왔습니다(${v}). 저장 중인 작업이 끝나면 새로 고침하세요.`;
      $('updBand').hidden = UPD.later === v;
    }
  } catch (e) {}
}
// 새로 고침: 남은 저장 · 동기화를 먼저 끝냄(최대 20초)
async function updReload() {
  busyBtn($('updGo'), '저장 확인 중…');
  if (DB.timer) {
    clearTimeout(DB.timer);
    DB.timer = 0;
    if (dbOn()) await dbSync();
  }
  for (let i = 0; i < 40 && DB.busy; i++) await new Promise(r => setTimeout(r, 500));
  location.replace(location.pathname + '?v=' + encodeURIComponent(UPD.latest || APP_VERSION));
}
$('updGo').addEventListener('click', updReload);
$('updLater').addEventListener('click', () => {
  UPD.later = UPD.latest;
  $('updBand').hidden = true;
});
$('updSeenBtn').addEventListener('click', updSeenNow);
$('updCardClose').addEventListener('click', () => {
  UPD.hideCard = true;
  $('updCard').hidden = true;
});
$('updCardMore').addEventListener('click', () => {
  updSeenNow();
  updListOpen();
});
$('updKinds').addEventListener('click', e => {
  const b = e.target.closest('[data-k]');
  if (!b) return;
  UPD.kind = b.dataset.k;
  updListDraw();
});
updDraw();
updCheck();
UPD.timer = setInterval(updCheck, 600000);
addEventListener('focus', () => updCheck());
