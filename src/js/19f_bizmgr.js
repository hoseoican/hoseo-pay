/* =====================================================================
   사업 관리(관리자): 사업 설정표(00b)를 화면에서 — 목록 · 설정 고치기 · 사업 추가(비슷한 사업 복사) · 종료 / 다시 진행
   - 저장하면 IndexedDB 'bizList' → 서버 동기화(19b 'bz|list', 관리자만 씀) → 다른 PC는 받아서 화면을 다시 엶
   - 지우기는 없음(지급 기록은 증빙이라 남김) — 종료하면 사업 구분 줄의 「종료된 사업」에 접힘, 새 입력은 그대로 할 수 있으나 목록에서 숨김
   ===================================================================== */
const BM = { sel: '', draft: null };
const bmCanEdit = () => !DB.me || DB.me.role === 'admin'; // 로그인하지 않은 PC(시험)는 이 PC 설정만
const BM_WAYS = { xls: '엑셀 불러오기', man: '수기 입력', app: '지급신청서 등록' };
const bmWays = x =>
  Object.keys(BM_WAYS)
    .filter(k => x.ways[k])
    .map(k => BM_WAYS[k].replace(' 불러오기', '').replace(' 입력', '').replace(' 등록', ''))
    .join(' · ') || '없음';
function bmMsg(t, bad) {
  $('bmMsg').textContent = t;
  $('bmMsg').classList.toggle('bad', !!bad);
}
function bmDraw() {
  $('bmCount').textContent = `진행 ${BIZ.filter(x => x.on).length} · 종료 ${BIZ.filter(x => !x.on).length}`;
  $('bmBody').innerHTML = BIZ.map(
    x => `<tr data-k="${escA(x.key)}" class="${x.key === BM.sel ? 'sel' : ''}"><th scope="row"><button type="button" class="linkbtn" data-bm="pick">${esc(x.name)}</button><small>${esc(x.group || '')}</small></th>
<td>${esc(bmWays(x))}</td><td>${x.ins ? '공제' : '안 함'}</td><td><span class="st-s ${x.on ? 'ok' : 'off'}">${x.on ? '진행 중' : '종료'}</span></td></tr>`
  ).join('');
  $('bmEdit').hidden = !BM.draft;
  if (BM.draft) bmFormFill(BM.draft);
}
// 설정 칸 채우기 / 읽기
function bmFormFill(d) {
  $('bmEditTitle').textContent = d._new ? '새 사업' : d.name;
  Object.keys(BIZ_FIELDS).forEach(k => ($('bm_' + k).value = d[k] || ''));
  Object.keys(BM_WAYS).forEach(k => ($('bmw_' + k).checked = !!d.ways[k]));
  $('bm_app').checked = !!d.app;
  $('bm_ins').checked = !!d.ins;
  $('bm_mark').value = d.mark || 'O';
  $('bm_logo').value = d.logo || 'nb';
  $('bmOnBtn').textContent = d.on ? '사업 종료' : '다시 진행';
  $('bmOnBtn').hidden = !!d._new;
  $('bmCopyRow').hidden = !d._new;
}
function bmFormRead() {
  const d = { ...BM.draft, ways: {} };
  Object.keys(BIZ_FIELDS).forEach(k => (d[k] = $('bm_' + k).value.trim()));
  Object.keys(BM_WAYS).forEach(k => (d.ways[k] = $('bmw_' + k).checked));
  d.app = $('bm_app').checked;
  d.ins = $('bm_ins').checked;
  d.mark = $('bm_mark').value;
  d.logo = $('bm_logo').value;
  return d;
}
async function bmOpen() {
  BM.sel = '';
  BM.draft = null;
  bmMsg(bmCanEdit() ? '' : '관리자만 고칠 수 있습니다.');
  $('bmAdd').hidden = !bmCanEdit();
  bmDraw();
  $('bmDlg').showModal();
}
function bmPick(k) {
  BM.sel = k;
  BM.draft = JSON.parse(JSON.stringify(bizCfg(k)));
  bmMsg('');
  bmDraw();
  $('bm_name').focus();
}
function bmAdd() {
  const from = BIZ.find(x => x.key === biz) || BIZ[0];
  BM.sel = '';
  BM.draft = {
    ...JSON.parse(JSON.stringify(from)),
    key: 'b' + Date.now().toString(36),
    name: '',
    full: '',
    word: '',
    on: true,
    order: (Math.max(...BIZ.map(x => x.order || 0)) || 0) + 10,
    _new: true
  };
  $('bmCopy').innerHTML = BIZ.map(x => `<option value="${escA(x.key)}"${x.key === from.key ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
  bmMsg('비슷한 사업의 설정을 복사했습니다. 이름과 다른 부분을 고친 뒤 저장하세요.');
  bmDraw();
  $('bm_name').focus();
}
// 저장: 확인 창 → 「저장 중…」 → 사업 설정표 저장(→ 동기화)
async function bmSave(next, ask) {
  if (!bmCanEdit()) return bmMsg('관리자만 고칠 수 있습니다.', true);
  if (!next.name) return bmMsg('이름을 입력하세요.', true) || $('bm_name').focus();
  if (BIZ.some(x => x.key !== next.key && x.name === next.name)) return bmMsg('같은 이름의 사업이 있습니다.', true);
  if (!Object.values(next.ways).some(Boolean)) return bmMsg('처리 방식을 하나 이상 고르세요.', true);
  if (!confirm(ask)) return;
  busyBtn($('bmSave'));
  bmMsg('저장 중…');
  try {
    const { _new, ...clean } = next;
    if (!clean.word) clean.word = clean.name;
    if (!clean.full) clean.full = clean.name;
    await bizSetList(_new ? [...BIZ, clean] : BIZ.map(x => (x.key === clean.key ? clean : x)));
    BM.sel = clean.key;
    BM.draft = JSON.parse(JSON.stringify(bizCfg(clean.key)));
    bizSelDraw();
    syncBizUI();
    if (clean.key === biz) {
      loadBizFields();
      updateDropText();
      render();
    }
    bmDraw();
    bmMsg('저장했습니다.' + (dbOn() ? ' 다른 PC에도 동기화됩니다.' : ''));
  } catch (e) {
    bmMsg('저장하지 못했습니다: ' + (e.message || e), true);
  }
  $('bmSave').disabled = false;
  $('bmSave').textContent = '저장';
}
$('bmAdd').addEventListener('click', bmAdd);
$('bmBody').addEventListener('click', e => {
  const b = e.target.closest('[data-bm=pick]');
  if (b) bmPick(b.closest('tr').dataset.k);
});
$('bmCopy').addEventListener('change', () => {
  const src = bizCfg($('bmCopy').value),
    keep = { key: BM.draft.key, name: $('bm_name').value.trim(), on: true, order: BM.draft.order, _new: true };
  BM.draft = { ...JSON.parse(JSON.stringify(src)), ...keep, full: '', word: '' };
  bmDraw();
});
$('bmForm').addEventListener('submit', e => {
  e.preventDefault();
  const d = bmFormRead();
  bmSave(
    d,
    d._new
      ? `새 사업 「${d.name}」을(를) 추가할까요?`
      : `「${d.name}」 사업 설정을 저장할까요?\n지급신청서 제목 · 청구내역 서식 등은 이 사업의 새 파일부터 적용됩니다.`
  );
});
$('bmOnBtn').addEventListener('click', () => {
  const d = { ...bmFormRead(), on: !BM.draft.on };
  bmSave(
    d,
    d.on
      ? `「${d.name}」 사업을 다시 진행 중으로 바꿀까요?`
      : `「${d.name}」 사업을 종료할까요?\n자료는 지우지 않고, 사업 구분 줄의 「종료된 사업」에 접혀 들어갑니다. 언제든 다시 진행으로 바꿀 수 있습니다.`
  );
});
$('bmCancel').addEventListener('click', () => {
  BM.sel = '';
  BM.draft = null;
  bmMsg('');
  bmDraw();
});
// 시작할 때: 저장해 둔 사업 설정표(IndexedDB 원본)가 화면 사본과 다르면 맞춤
idb
  .get('bizList')
  .then(v => {
    if (!Array.isArray(v) || JSON.stringify(bizNorm(v)) === JSON.stringify(BIZ)) return;
    bizSetList(v, false);
    if (!bizOk(biz)) setBiz('nb');
    bizSelDraw();
    syncBizUI();
  })
  .catch(() => {});
