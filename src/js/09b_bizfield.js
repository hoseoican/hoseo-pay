/* =====================================================================
   사업 설정 칸: 화면에서 바로 고치는 사업 설정(00b) — 청구내역 서식 · 기본 학급 · 지급신청서 제목 · 내용 서식 · 기본 소속 · 서명란
   - 칸에는 그 사업의 설정 값이 보임(자리표시자 {연도} 등은 원문 그대로, 쓸 때 바꿈)
   - 화면에서 고치면 「이번만 적용 중」: 이 프로그램을 열어 둔 동안만 쓰이고, 다시 열면 사업 설정 값
   - [이 사업 설정으로 저장](담당자 · 관리자) = 확인 → 「저장 중…」 → 사업 설정(bizOv, 동기화 'bz|사업')에 저장 → 이 사업을 쓰는 모든 PC에 적용
   - [되돌리기] = 사업 설정 값으로
   - 예전에는 PC마다 따로 기억했음(localStorage) → 그 값은 「물어볼 것」(hp_bfPend)으로 옮겨, 사업 설정과 다르면 사업마다 한 번 어느 쪽을 쓸지 물음(bfMoveAsk)
   ===================================================================== */
// 화면 칸(data-bf) → 입력 칸 id · 사업 설정 이름(지급신청서 제목은 강사료 · 자문료가 따로)
const BF_FLD = {
  payFmt: ['payFmt', () => 'payFmt'],
  payFeeFmt: ['payFeeFmt', () => 'payFeeFmt'],
  payClass: ['payClass', () => 'payClass'],
  appTitle: ['appTitle', () => (isFee() ? 'appFee' : 'appLec')],
  appFmt: ['appFmt', () => 'appFmt'],
  appOrg: ['appOrg', () => 'org'],
  appBoss: ['appBoss', () => 'boss']
};
// 사업 설정 이름 → 예전에 이 PC가 기억하던 자리(1권역은 이름 그대로, 다른 사업은 _사업 열쇠가 붙음 — 기본 학급만 사업 구분 없이 하나)
const BF_OLD = {
  payFmt: 'payFmt',
  payFeeFmt: 'payFeeFmt',
  payClass: 'payClassDefault',
  appLec: 'appTitle',
  appFee: 'appFeeTitle',
  appFmt: 'appFmt',
  org: 'appOrg',
  boss: 'appBoss'
};
// 예전 기본 제목 · 서명란이 그대로 기억돼 있던 것은 고친 값으로 보지 않음
const BF_OLD_DEF = {
  appLec: ['(2차년도)앵커 초등돌봄·교육 고도화 방과후강사 인건비 지급 신청서'],
  appFee: ['(2차년도)앵커 초등돌봄·교육 고도화 자문료 지급 신청서']
};
const bfTmp = {}; // 이번만 적용 중인 값: '사업|설정 이름' → 값
const bfKey = f => BF_FLD[f][1]();
const bfTk = key => biz + '|' + key;
const bfSaved = key => String(bizCfg()[key] ?? '');
const bfVal = key => (bfTk(key) in bfTmp ? bfTmp[bfTk(key)] : bfSaved(key));
const bfGet = f => bfVal(bfKey(f)); // 화면 칸 이름으로 지금 쓰는 값(원문)
const bfText = f => bizText(bfGet(f)); // 쓸 때: {연도} → 지금 달의 연도
const bfLabel = key => BIZ_FIELDS[key] || key;
// 사업 설정을 저장할 수 있는가: 관리자 · 이 사업 담당자(로그인하지 않은 PC는 이 PC 설정만 다룸)
function bfCanSave() {
  try {
    return !DB.me ? true : DB.me.role !== 'viewer' && dbCan(biz);
  } catch (e) {
    return false; // 시작 순서: 19가 아직 안 읽힘
  }
}
// 칸 옆 상태: 「이번만 적용 중」 [이 사업 설정으로 저장] [되돌리기]
function bfDraw(f) {
  const el = document.querySelector(`.bf[data-bf="${f}"]`),
    on = bfTk(bfKey(f)) in bfTmp;
  el.classList.toggle('on', on);
  el.classList.toggle('need', f === 'appBoss' && !bfGet(f).trim());
  let st = el.querySelector('.bf-st');
  if (!on) {
    if (st) st.remove();
    return;
  }
  if (st) return;
  st = document.createElement('span');
  st.className = 'bf-st';
  st.innerHTML = `<span class="bf-on">이번만 적용 중</span>${bfCanSave() ? `<button type="button" class="ghost sm" data-bfsave="${f}">이 사업 설정으로 저장</button>` : ''}<button type="button" class="ghost sm" data-bfundo="${f}">되돌리기</button>`;
  el.appendChild(st);
}
// 칸 채우기: 사업 · 강사료/자문료를 바꿨을 때, 사업 설정을 저장하거나 받았을 때
function bfLoad() {
  Object.keys(bfTmp).forEach(k => {
    const [b, key] = k.split('|');
    if (b === biz && bfTmp[k] === bfSaved(key)) delete bfTmp[k]; // 그 사이 사업 설정이 같은 값이 됨
  });
  Object.keys(BF_FLD).forEach(f => {
    $(BF_FLD[f][0]).value = bfGet(f);
    const st = document.querySelector(`.bf[data-bf="${f}"] .bf-st`);
    if (st) st.remove(); // 저장 권한 · 설정 이름이 바뀌었을 수 있으므로 다시 그림
    bfDraw(f);
  });
}
$('optCard').addEventListener('input', e => {
  const w = e.target.closest('.bf[data-bf]');
  if (!w) return;
  const f = w.dataset.bf,
    key = bfKey(f);
  if (e.target.value === bfSaved(key)) delete bfTmp[bfTk(key)];
  else bfTmp[bfTk(key)] = e.target.value;
  bfDraw(f);
  render();
});
$('optCard').addEventListener('click', e => {
  const b = e.target.closest('[data-bfsave],[data-bfundo]');
  if (!b) return;
  if (b.dataset.bfsave) bfSave(b.dataset.bfsave, b);
  else bfUndo(b.dataset.bfundo);
});
const bfShow = v => (String(v).trim() ? String(v).trim() : '(빈칸)');
function bfUndo(f) {
  const key = bfKey(f);
  if (
    !confirm(`「${bfLabel(key)}」을(를) 사업 설정 값으로 되돌릴까요?\n\n지금 적은 값: ${bfShow(bfVal(key))}\n사업 설정 값: ${bfShow(bfSaved(key))}`)
  )
    return;
  delete bfTmp[bfTk(key)];
  bfLoad();
  render();
  $(BF_FLD[f][0]).focus();
}
// 사업 설정에 저장(여러 칸을 한 번에: vals = { 설정 이름: 값 })
async function bfStore(vals) {
  const by = (DB.me && DB.me.name) || '이 PC';
  await bizSetOv(biz, { ...bizMinePick(bizCfg()), ...vals, by, at: Date.now() });
  Object.keys(vals).forEach(key => delete bfTmp[bfTk(key)]);
}
async function bfSave(f, btn) {
  const key = bfKey(f),
    val = bfVal(key).trim();
  if (!bfCanSave()) return;
  if (
    !confirm(
      `「${bizName()}」 사업 설정의 「${bfLabel(key)}」을(를) 바꿉니다.\n\n지금 설정: ${bfShow(bfSaved(key))}\n바꿀 값: ${bfShow(val)}\n\n이 사업을 쓰는 모든 PC에 적용됩니다. 저장할까요?`
    )
  )
    return;
  busyBtn(btn);
  try {
    await bfStore({ [key]: val });
    bfLoad();
    render();
    showMsg(`「${bfLabel(key)}」을(를) 사업 설정에 저장했습니다.` + (dbOn() ? ' 다른 PC에도 동기화됩니다.' : ''));
  } catch (e) {
    console.error(e);
    btn.disabled = false;
    btn.textContent = '이 사업 설정으로 저장';
    showMsg('사업 설정에 저장하지 못했습니다: ' + (e.message || e), '#B42318');
  }
}

/* --- 예전에 PC마다 따로 기억하던 값 옮기기 --- */
// 예전 자리(localStorage)에 남은 값을 「물어볼 것」(hp_bfPend: { 사업: { 설정 이름: 값 } })으로 옮기고 예전 자리는 비움 — 예전 백업을 복원했을 때도 같음
function bfCollect() {
  const P = lsJson('hp_bfPend');
  let n = 0;
  BIZ.forEach(x => {
    Object.entries(BF_OLD).forEach(([key, name]) => {
      const one = name === 'payClassDefault',
        v = lsGet(one || x.key === 'nb' ? name : name + '_' + x.key);
      if (v == null) return;
      (P[x.key] = P[x.key] || {})[key] = String(v);
      n++;
    });
  });
  if (!n) return;
  lsSetJson('hp_bfPend', P);
  BIZ.forEach(x => Object.values(BF_OLD).forEach(name => lsDel(name === 'payClassDefault' || x.key === 'nb' ? name : name + '_' + x.key)));
  BIZ.forEach(x => bfPendList(x.key)); // 사업 설정과 같은 값은 바로 치움(물을 것만 남김)
}
// 같은 값으로 볼 것인가: 예전 화면은 {연도}를 숫자로 바꿔 보여 줬으므로 그렇게 기억된 것도 같은 값
function bfSame(pc, saved) {
  if (pc === saved) return true;
  const re = saved.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{연도\\\}/g, '\\d{4}');
  return new RegExp('^' + re + '$').test(pc);
}
// 그 사업에서 물어볼 것: 이 PC 값이 사업 설정 값과 다른 것만(같은 것 · 뜻 없는 것은 조용히 치움)
function bfPendList(b = biz) {
  const P = lsJson('hp_bfPend'),
    mine = P[b] || {},
    cfg = bizCfg(b),
    out = [];
  let drop = 0;
  Object.keys(mine).forEach(key => {
    const pc = String(mine[key]).trim(),
      saved = String(cfg[key] ?? '').trim();
    const skip =
      !(key in BF_OLD) ||
      (!pc && key !== 'org') || // 빈 값은 예전에도 기본값으로 다룸(소속만 빈칸도 값)
      bfSame(pc, saved) ||
      (BF_OLD_DEF[key] || []).includes(pc) ||
      (key === 'payClass' && !/\{학급\}/.test(String(cfg.payFmt || ''))); // 청구내역 서식에 {학급}이 없으면 쓰이지 않음
    if (skip) {
      delete mine[key];
      drop++;
    } else out.push({ key, pc, saved });
  });
  if (drop || (b in P && !Object.keys(mine).length)) {
    if (Object.keys(mine).length) P[b] = mine;
    else delete P[b];
    lsSetJson('hp_bfPend', P);
  }
  return out;
}
// 물어보기 전까지는 이 PC 값이 그대로 쓰이게(「이번만 적용 중」으로 보임) — 프로그램을 열 때 · 사업을 바꿀 때
function bfPendApply() {
  bfCollect();
  bfPendList().forEach(({ key, pc }) => {
    if (!(bfTk(key) in bfTmp)) bfTmp[bfTk(key)] = pc;
  });
  bfLoad();
}
const bfTourOn = () => typeof TOUR !== 'undefined' && TOUR.on;
// 물어볼 수 있는 때: 서버와 한 번 맞춘 뒤(사업 설정이 최신일 때) — 데이터베이스를 쓰지 않는 PC는 바로
function bfReady() {
  try {
    return !DB.cfg || (dbOn() && !!DB.at);
  } catch (e) {
    return false;
  }
}
const bfAskSoon = () => setTimeout(() => bfReady() && bfMoveAsk(), 400);
// 사업마다 한 번: 이 PC 값과 사업 설정 값 중 어느 쪽을 쓸지
function bfMoveAsk() {
  const D = $('bfDlg');
  if (D.open || !$('gate').hidden || bfTourOn() || document.querySelector('dialog[open]')) return;
  const L = bfPendList();
  if (!L.length) return;
  const can = bfCanSave(),
    base = BIZ_BASE[biz] || BIZ_BASE.nb;
  $('bfNote').innerHTML =
    `<b>${esc(bizName())}</b> — 아래 설정은 이제 PC마다 따로 기억하지 않고 <b>사업 설정 하나</b>로 씁니다. 이 PC에 기억해 둔 값이 사업 설정과 달라서, 어느 쪽을 쓸지 한 번만 정해 주세요.` +
    (can ? '' : '<br>열람 전용 계정은 사업 설정을 바꿀 수 없습니다. 이 PC 값이 맞다면 담당자에게 알려 주세요.');
  $('bfBody').innerHTML = L.map(({ key, pc, saved }) => {
    const pick = can && saved === String(base[key] ?? '').trim() ? 'pc' : can ? '' : 'biz'; // 사업 설정이 처음 값 그대로면 이 PC 값을 먼저 골라 둠
    const opt = (v, t) =>
      `<td><label><input type="radio" name="bf_${key}" value="${v}"${pick === v ? ' checked' : ''}${v === 'pc' && !can ? ' disabled' : ''}><span>${esc(bfShow(t))}</span></label></td>`;
    return `<tr><th scope="row">${esc(bfLabel(key))}</th>${opt('pc', pc)}${opt('biz', saved)}</tr>`;
  }).join('');
  $('bfAllPc').hidden = !can;
  $('bfMsg').textContent = '';
  $('bfGo').disabled = false;
  $('bfGo').textContent = '고른 대로 저장';
  D.showModal();
}
function bfMovePickAll(v) {
  $('bfBody')
    .querySelectorAll(`input[value="${v}"]:not(:disabled)`)
    .forEach(r => (r.checked = true));
}
async function bfMoveGo() {
  const L = bfPendList(),
    pick = {};
  for (const { key } of L) {
    const r = $('bfBody').querySelector(`input[name="bf_${key}"]:checked`);
    if (!r) {
      $('bfMsg').textContent = `「${bfLabel(key)}」에서 쓸 값을 골라 주세요.`;
      const first = $('bfBody').querySelector(`input[name="bf_${key}"]:not(:disabled)`);
      if (first) first.focus();
      return;
    }
    pick[key] = r.value;
  }
  const up = L.filter(x => pick[x.key] === 'pc'),
    vals = Object.fromEntries(up.map(x => [x.key, x.pc]));
  if (
    !confirm(
      (up.length
        ? `이 PC 값 ${up.length}개를 「${bizName()}」 사업 설정에 저장합니다(이 사업을 쓰는 모든 PC에 적용).\n${up.map(x => ' · ' + bfLabel(x.key)).join('\n')}\n\n`
        : '') +
        (L.length - up.length ? `나머지 ${L.length - up.length}개는 사업 설정 값을 씁니다.\n` : '') +
        '이 PC에 따로 기억해 둔 값은 지워집니다. 계속할까요?'
    )
  )
    return;
  busyBtn($('bfGo'));
  try {
    if (up.length) await bfStore(vals);
    const P = lsJson('hp_bfPend');
    delete P[biz];
    lsSetJson('hp_bfPend', P);
    L.forEach(x => delete bfTmp[bfTk(x.key)]);
    $('bfDlg').close();
    bfLoad();
    render();
    showMsg(up.length ? `사업 설정에 ${up.length}개 값을 저장했습니다.` + (dbOn() ? ' 다른 PC에도 동기화됩니다.' : '') : '사업 설정 값을 씁니다.');
  } catch (e) {
    console.error(e);
    $('bfGo').disabled = false;
    $('bfGo').textContent = '고른 대로 저장';
    $('bfMsg').textContent = '저장하지 못했습니다: ' + (e.message || e);
  }
}
$('bfGo').addEventListener('click', bfMoveGo);
$('bfLater').addEventListener('click', () => $('bfDlg').close());
$('bfAllPc').addEventListener('click', () => bfMovePickAll('pc'));
$('bfAllBiz').addEventListener('click', () => bfMovePickAll('biz'));
