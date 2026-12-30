/* =====================================================================
   사업 관리: 사업 설정표(00b)를 화면에서 — 목록 · 설정 고치기 · 사업 추가(비슷한 사업 복사 또는 빈 설정으로 새로 · 묶음은 있는 것에서 고르거나 추가) · 종료 / 다시 진행
   - 관리자 = 모든 사업 · 모든 칸 · 추가 · 종료, 담당자 = 접근할 수 있는 사업의 BIZ_MINE 칸만(bizOv · 'bz|사업'), 열람자는 메뉴 없음
   - 「보험료 기준」 탭: 적용 시작 연월별 요율 · 구간 · 필요경비율(06 INS_STD, 필요경비율은 해마다 7월 고시), 관리자만 고침
   - 저장하면 IndexedDB 'bizList' → 서버 동기화(19b 'bz|list', 관리자만 씀) → 다른 PC는 받아서 화면을 다시 엶
   - 지우기는 없음(지급 기록은 증빙이라 남김) — 종료하면 사업 구분 줄의 「종료된 사업」에 접힘, 새 입력은 그대로 할 수 있으나 목록에서 숨김
   ===================================================================== */
const BM = { sel: '', draft: null, insWas: false }; // insWas: 연수 · 강의로 바꾸며 잠그기 전의 보험 공제 체크
const bmRole = () => (!DB.me ? 'admin' : DB.me.role); // 로그인하지 않은 PC(시험)는 이 PC 설정만 → 관리자처럼
const bmAdmin = () => bmRole() === 'admin';
const bmCanEdit = () => bmRole() !== 'viewer';
const bmList = () => (bmAdmin() ? BIZ : BIZ.filter(x => dbCan(x.key)));
const BM_ADMIN_ONLY = ['bm_group', 'bm_name', 'bm_full', 'bm_logo', 'bm_app', 'bm_kind'];
const bmWhen = t => (t ? new Date(t).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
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
  const L = bmList();
  $('bmCount').textContent = bmAdmin()
    ? `진행 ${L.filter(x => x.on).length} · 종료 ${L.filter(x => !x.on).length}`
    : `내 담당 사업 ${L.length}개 · 사업 추가 · 종료는 관리자에게 요청`;
  $('bmBody').innerHTML = L.map(
    x => `<tr data-k="${escA(x.key)}" class="${x.key === BM.sel ? 'sel' : ''}"><th scope="row"><button type="button" class="linkbtn" data-bm="pick">${esc(x.name)}</button><small>${esc(x.group || '')}${x.kind === 'train' ? ' · 연수 · 강의' : ''}</small></th>
<td>${esc(bmWays(x))}</td><td>${x.ins ? '공제' : '안 함'}</td><td><span class="st-s ${x.on ? 'ok' : 'off'}">${x.on ? '진행 중' : '종료'}</span></td></tr>`
  ).join('');
  $('bmEdit').hidden = !BM.draft;
  if (BM.draft) bmFormFill(BM.draft);
}
// 설정 칸 채우기 / 읽기
function bmFormFill(d) {
  $('bmEditTitle').textContent = d._new ? '새 사업' : d.name;
  bmGroupDraw(d.group);
  Object.keys(BIZ_FIELDS).forEach(k => k === 'group' || ($('bm_' + k).value = d[k] || ''));
  Object.keys(BM_WAYS).forEach(k => ($('bmw_' + k).checked = !!d.ways[k]));
  $('bm_app').checked = !!d.app;
  $('bm_ins').checked = !!d.ins;
  $('bm_mark').value = d.mark || 'O';
  $('bm_logo').value = d.logo || 'nb';
  $('bm_kind').value = LES_KIND[d.kind] ? d.kind : 'class';
  $('bm_unit').value = +d.unit ? Number(d.unit).toLocaleString('ko-KR') : '';
  $('bm_hwpLine').value = d.hwpLine || '';
  $('bmOnBtn').textContent = d.on ? '사업 종료' : '다시 진행';
  $('bmOnBtn').hidden = !!d._new || !bmAdmin();
  BM_ADMIN_ONLY.forEach(id => ($(id).disabled = !bmAdmin()));
  $('bmLock').hidden = bmAdmin();
  $('bmWho').textContent = d._at ? `마지막 수정: ${d._by || '알 수 없음'} · ${bmWhen(d._at)}` : '';
  $('bmCopyRow').hidden = !d._new;
  BM.insWas = false;
  $('bm_ins').disabled = false;
  bmKindSync();
}
// 묶음은 있는 것 중에서 고름(오타로 묶음이 갈라지지 않게). 「+ 묶음 추가…」를 고르면 이름 칸이 열림 — 관리자만
const BM_NEWG = '\u0001new';
function bmGroupDraw(cur) {
  const G = bizGroups();
  if (cur && !G.includes(cur)) G.push(cur);
  $('bm_group').innerHTML =
    G.map(g => `<option value="${escA(g)}">${esc(g)}</option>`).join('') +
    (bmAdmin() ? `<option disabled>──────────</option><option value="${BM_NEWG}">+ 묶음 추가…</option>` : '');
  $('bm_group').value = cur && G.includes(cur) ? cur : G[0] || BM_NEWG;
  $('bm_groupNew').value = '';
  bmGroupSync();
}
function bmGroupSync() {
  $('bmGroupNewRow').hidden = $('bm_group').value !== BM_NEWG;
}
const bmGroupVal = () => ($('bm_group').value === BM_NEWG ? $('bm_groupNew').value.trim() : $('bm_group').value);
// 수업 자료 모양(00b LES_KIND)에 따라 칸을 맞춤: 연수 · 강의면 기본 단가 칸 · 안내가 보이고, 보험 공제는 끈 채로 잠김
function bmKindSync() {
  const tr = $('bm_kind').value === 'train',
    ins = $('bm_ins');
  $('bmUnitRow').hidden = $('bmLineRow').hidden = $('bmKindNote').hidden = !tr;
  $('bm_unit').placeholder = '비우면 ' + LES_KIND.train.unit.toLocaleString('ko-KR');
  $('bm_hwpLine').placeholder = LES_KIND.train.line;
  if (tr && !ins.disabled) BM.insWas = ins.checked; // 잠그기 전 값 — 학교 수업으로 되돌리면 돌려놓음
  if (!tr && ins.disabled) ins.checked = !!BM.insWas;
  if (tr) ins.checked = false;
  ins.disabled = tr;
  $('bm_acqHead').closest('.fld').hidden = tr; // 취득신고를 하지 않으므로 그 제목 칸도 숨김(적어 둔 값은 그대로 둠)
}
function bmFormRead() {
  const d = { ...BM.draft, ways: {} };
  Object.keys(BIZ_FIELDS).forEach(k => (d[k] = k === 'group' ? bmGroupVal() : $('bm_' + k).value.trim()));
  Object.keys(BM_WAYS).forEach(k => (d.ways[k] = $('bmw_' + k).checked));
  d.app = $('bm_app').checked;
  d.ins = $('bm_ins').checked;
  d.mark = $('bm_mark').value;
  d.logo = $('bm_logo').value;
  d.kind = $('bm_kind').value;
  d.unit = $('bm_unit').value.replace(/[^\d]/g, '');
  d.hwpLine = $('bm_hwpLine').value.trim();
  if (d.kind === 'train') d.ins = false; // 연수 · 강의 모양은 보험 공제를 하지 않음
  return d;
}
async function bmOpen() {
  BM.sel = '';
  BM.draft = null;
  bmMsg(bmCanEdit() ? '' : '열람 전용 계정은 볼 수만 있습니다.');
  $('bmAdd').hidden = !bmAdmin();
  bmTab('biz');
  bmDraw();
  $('bmDlg').showModal();
}
function bmPick(k) {
  BM.sel = k;
  BM.draft = JSON.parse(JSON.stringify(bizCfg(k)));
  bmMsg('');
  bmDraw();
  $(bmAdmin() ? 'bm_name' : 'bm_word').focus();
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
    _new: true
  };
  $('bmCopy').innerHTML =
    '<option value="">복사하지 않음 (새로 만들기)</option>' +
    BIZ.map(x => `<option value="${escA(x.key)}"${x.key === from.key ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
  bmMsg('비슷한 사업의 설정을 복사했습니다. 이름과 다른 부분을 고친 뒤 저장하세요.');
  bmDraw();
  $('bm_name').focus();
}
// 저장: 확인 창 → 「저장 중…」 → 사업 설정표 저장(→ 동기화)
async function bmSave(next, ask) {
  if (!bmCanEdit()) return bmMsg('열람 전용 계정은 고칠 수 없습니다.', true);
  if (!bmAdmin()) return bmSaveMine(next);
  if (!next.name) return bmMsg('이름을 입력하세요.', true) || $('bm_name').focus();
  if (!next.group) return bmMsg('새 묶음 이름을 입력하세요.', true) || $('bm_groupNew').focus();
  if (BIZ.some(x => x.key !== next.key && x.name === next.name)) return bmMsg('같은 이름의 사업이 있습니다.', true);
  if (!Object.values(next.ways).some(Boolean)) return bmMsg('처리 방식을 하나 이상 고르세요.', true);
  if (!confirm(ask)) return;
  busyBtn($('bmSave'));
  bmMsg('저장 중…');
  try {
    const { _new, ...clean } = next;
    if (!clean.word) clean.word = clean.name;
    if (!clean.full) clean.full = clean.name;
    await bizSetList(_new ? [...BIZ_LIST, clean] : BIZ_LIST.map(x => (x.key === clean.key ? { ...x, ...clean } : x)));
    await bizSetOv(clean.key, { ...bizMinePick(clean), by: bmBy(), at: Date.now() }); // 담당자 칸도 함께(관리자가 고친 값이 가장 최근)
    BM.sel = clean.key;
    BM.draft = JSON.parse(JSON.stringify(bizCfg(clean.key)));
    bizSelDraw();
    syncBizUI();
    if (clean.key === biz) bmApplyNow();
    bmDraw();
    bmMsg('저장했습니다.' + (dbOn() ? ' 다른 PC에도 동기화됩니다.' : ''));
  } catch (e) {
    bmMsg('저장하지 못했습니다: ' + (e.message || e), true);
  }
  $('bmSave').disabled = false;
  $('bmSave').textContent = '저장';
}
const bmBy = () => (DB.me && DB.me.name) || '이 PC';
// 지금 보는 사업의 설정을 저장한 뒤: 수기 자료로 만든 표를 새 설정(낱말 · 기본 단가)으로 다시 만들고 화면을 다시 그림
function bmApplyNow() {
  loadBizFields();
  if (srcInternal) maybeApplyInternal();
  revFix();
  updateDropText();
  render();
}
// 담당자: 자기 사업의 담당자 칸만 저장
async function bmSaveMine(next) {
  if (!dbCan(next.key)) return bmMsg('접근할 수 있는 사업이 아닙니다.', true);
  if (!Object.values(next.ways).some(Boolean)) return bmMsg('처리 방식을 하나 이상 고르세요.', true);
  if (!confirm(`「${bizCfg(next.key).name}」 사업 설정을 저장할까요?\n지급신청서 제목 · 청구내역 서식 등은 이 사업의 새 파일부터 적용됩니다.`))
    return;
  busyBtn($('bmSave'));
  bmMsg('저장 중…');
  try {
    await bizSetOv(next.key, { ...bizMinePick(next), by: bmBy(), at: Date.now() });
    BM.draft = JSON.parse(JSON.stringify(bizCfg(next.key)));
    syncBizUI();
    if (next.key === biz) bmApplyNow();
    bmDraw();
    bmMsg('저장했습니다.' + (dbOn() ? ' 다른 PC에도 동기화됩니다.' : ''));
  } catch (e) {
    bmMsg('저장하지 못했습니다: ' + (e.message || e), true);
  }
  $('bmSave').disabled = false;
  $('bmSave').textContent = '저장';
}
/* --- 보험료 기준 탭 --- */
const BI = { rows: null, more: false };
function bmTab(t) {
  ['biz', 'ins'].forEach(k => {
    const on = k === t,
      b = $(k === 'biz' ? 'bmTabBiz' : 'bmTabIns');
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on);
    $(k === 'biz' ? 'bmBizPane' : 'bmInsPane').hidden = !on;
  });
  $('bmAdd').hidden = t !== 'biz' || !bmAdmin();
  $('bmCount').hidden = t !== 'biz';
  if (t === 'ins') biOpen();
}
function biOpen() {
  BI.rows = Object.entries(INS_STD.years || {})
    .map(([k, v]) => ({ y: insYm(k), ...INS_STD0, ...v }))
    .sort((a, b) => b.y.localeCompare(a.y));
  biDraw();
  $('biMsg').textContent = bmAdmin() ? insStdNote(new Date().toISOString().slice(0, 7)) : '보험료 기준은 관리자만 바꿉니다.';
  $('biWho').textContent = INS_STD.at ? `마지막 수정: ${INS_STD.by || '알 수 없음'} · ${bmWhen(INS_STD.at)}` : '';
  $('biAdd').hidden = $('biSave').hidden = !bmAdmin();
}
// 해마다 바뀌는 것은 필요경비율뿐 → 기본은 「적용 시작 · 필요경비율」만, 고용 · 산재 요율 · 구간은 [고용 · 산재 요율도 보기]로 펼침
function biDraw() {
  const ro = bmAdmin() ? '' : ' disabled',
    F = BI.more ? [...INS_STD_F.filter(x => x[0] === 'cost'), ...INS_STD_F.filter(x => x[0] !== 'cost')] : INS_STD_F.filter(x => x[0] === 'cost');
  $('biHead').innerHTML =
    `<tr><th scope="col">적용 시작</th>${F.map(([, l]) => `<th scope="col">${esc(l)}</th>`).join('')}<th scope="col"><span class="sr-only">지우기</span></th></tr>`;
  $('biMore').textContent = BI.more ? '고용 · 산재 요율 접기' : '고용 · 산재 요율도 보기';
  $('biMore').setAttribute('aria-pressed', !!BI.more);
  const t = BI.rows[0];
  $('biSum').textContent =
    BI.more || !t
      ? ''
      : `고용 · 산재(최근 기준): 고용보험 ${t.emp}% · 산재보험 ${t.acc}% · 월 보수 ${Number(t.low).toLocaleString()}원 미만 제외 · ${Number(t.flatTo).toLocaleString()}원 이하 ${Number(t.flat).toLocaleString()}원 — 법이 바뀔 때만 펼쳐 고치세요`;
  $('biBody').innerHTML = BI.rows
    .map(
      (r, i) =>
        `<tr><th scope="row"><input type="month" class="bi-y" data-bi="${i}|y" value="${eAttr(r.y)}" aria-label="적용 시작 연월"${ro}></th>${F.map(
          ([f, l]) =>
            `<td><input type="text" inputmode="decimal" data-bi="${i}|${f}" value="${eAttr(r[f])}" aria-label="${eAttr(r.y)} 기준 ${l}"${ro}></td>`
        ).join('')}<td>${bmAdmin() && BI.rows.length > 1 ? `<button type="button" class="ghost dg" data-bidel="${i}">지우기</button>` : ''}</td></tr>`
    )
    .join('');
}
$('biMore').addEventListener('click', () => {
  BI.more = !BI.more;
  biDraw();
});
$('bmTabBiz').addEventListener('click', () => bmTab('biz'));
$('bmTabIns').addEventListener('click', () => bmTab('ins'));
$('biBody').addEventListener('input', e => {
  const k = e.target.dataset.bi;
  if (!k) return;
  const [i, f] = k.split('|');
  BI.rows[+i][f] = e.target.value;
});
$('biBody').addEventListener('click', e => {
  const b = e.target.closest('[data-bidel]');
  if (!b) return;
  const r = BI.rows[+b.dataset.bidel];
  if (!confirm(`${insYmText(r.y)}부터 적용하는 보험료 기준을 지울까요?\n저장하면 그 기간 자료는 바로 앞 기준으로 계산됩니다.`)) return;
  BI.rows.splice(+b.dataset.bidel, 1);
  biDraw();
  $('biMsg').textContent = '지웠습니다. [저장]을 눌러야 반영됩니다.';
});
$('biAdd').addEventListener('click', () => {
  const top = BI.rows[0] || { y: new Date().getFullYear() - 1 + '-07', ...INS_STD0 };
  // 다음 7월(필요경비율 고시가 바뀌는 달)
  const ny = +top.y.slice(0, 4) + (+top.y.slice(5, 7) >= 7 ? 1 : 0),
    y = `${ny}-07`;
  BI.rows.unshift({ ...top, y });
  biDraw();
  $('biMsg').textContent = `${insYmText(y)}부터 적용할 줄을 바로 앞 기준 값으로 넣었습니다. 새 고시 값(필요경비율 등)으로 고친 뒤 저장하세요.`;
});
$('biSave').addEventListener('click', async () => {
  if (!bmAdmin()) return;
  const Y = {},
    bad = [];
  BI.rows.forEach(r => {
    const y = insYm(r.y);
    if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(y)) return bad.push('적용 시작 연월');
    if (Y[y]) return bad.push(`${insYmText(y)}이 두 번 있음`);
    const v = {};
    INS_STD_F.forEach(([f, l]) => {
      const n = parseFloat(String(r[f]).replace(/[,%\s원]/g, ''));
      if (!isFinite(n) || n < 0 || (/(emp|acc|cost)/.test(f) && n >= 100)) bad.push(`${insYmText(y)} ${l}`);
      v[f] = n;
    });
    Y[y] = v;
  });
  if (!Object.keys(Y).length) bad.push('기준 줄이 하나도 없음');
  if (bad.length) return ($('biMsg').textContent = '확인할 칸: ' + [...new Set(bad)].join(', '));
  if (
    !confirm(
      `보험료 기준(${Object.keys(Y).sort().map(insYmText).join(' · ')}부터)을 저장할까요?\n그 기간 귀속 자료의 보험료 계산 · 산출 양식 · 현황표에 바로 반영됩니다.`
    )
  )
    return;
  busyBtn($('biSave'));
  $('biMsg').textContent = '저장 중…';
  try {
    await insStdSet({ years: Y, by: bmBy(), at: Date.now() });
    biOpen();
    render();
    $('biMsg').textContent = '저장했습니다.' + (dbOn() ? ' 다른 PC에도 동기화됩니다.' : '');
  } catch (e) {
    $('biMsg').textContent = '저장하지 못했습니다: ' + (e.message || e);
  }
  $('biSave').disabled = false;
  $('biSave').textContent = '저장';
});
$('bmAdd').addEventListener('click', bmAdd);
$('bm_kind').addEventListener('change', bmKindSync);
$('bm_unit').addEventListener('change', e => {
  const n = +e.target.value.replace(/[^\d]/g, ''); // 적고 나면 천 단위 쉼표로
  e.target.value = n ? n.toLocaleString('ko-KR') : '';
});
$('bmBody').addEventListener('click', e => {
  const b = e.target.closest('[data-bm=pick]');
  if (b) bmPick(b.closest('tr').dataset.k);
});
// 복사하지 않고 새로 만들 때의 빈 설정: 글자 칸은 비우고, 처리 방식 셋 · 학교 수업 · 보험 공제로 시작
const bmBlank = () => ({
  ...Object.fromEntries(Object.keys(BIZ_FIELDS).map(k => [k, ''])),
  group: bmGroupVal(),
  ways: { xls: true, man: true, app: true },
  app: false,
  ins: true,
  kind: 'class',
  unit: '',
  hwpLine: '',
  mark: 'O',
  hwpTag: '',
  logo: 'nb'
});
$('bm_group').addEventListener('change', () => {
  bmGroupSync();
  if ($('bm_group').value === BM_NEWG) $('bm_groupNew').focus();
});
$('bmCopy').addEventListener('change', () => {
  const k = $('bmCopy').value,
    keep = { key: BM.draft.key, name: $('bm_name').value.trim(), on: true, _new: true };
  BM.draft = { ...(k ? JSON.parse(JSON.stringify(bizCfg(k))) : bmBlank()), ...keep, full: '', word: '' };
  bmDraw();
  $('bmCopy').value = k;
  bmMsg(
    k
      ? '비슷한 사업의 설정을 복사했습니다. 이름과 다른 부분을 고친 뒤 저장하세요.'
      : '빈 설정으로 시작합니다. 이름 · 제목 · 서식을 적은 뒤 저장하세요.'
  );
});
$('bmForm').addEventListener('submit', e => {
  e.preventDefault();
  const d = bmFormRead();
  bmSave(
    d,
    d._new
      ? `새 사업 「${d.name}」을(를) 추가할까요?` +
          (d.appLec && d.payFmt ? '' : '\n지급신청서 제목 또는 청구내역 서식이 비어 있습니다. 나중에 사업 관리에서 채울 수 있습니다.')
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
// 시작할 때: 담당자 칸(IndexedDB 원본)도 화면 사본과 맞춤
idb
  .get('bizOv')
  .then(v => {
    if (v && typeof v === 'object' && JSON.stringify(v) !== JSON.stringify(BIZ_OV)) {
      bizSetOvAll(v, false);
      bizSelDraw();
      syncBizUI();
    }
  })
  .catch(() => {});
// 시작할 때: 저장해 둔 사업 설정표(IndexedDB 원본)가 화면 사본과 다르면 맞춤
idb
  .get('bizList')
  .then(v => {
    if (!Array.isArray(v) || JSON.stringify(bizNorm(v)) === JSON.stringify(BIZ_LIST)) return;
    bizSetList(v, false);
    if (!bizOk(biz)) setBiz('nb');
    bizSelDraw();
    syncBizUI();
  })
  .catch(() => {});
