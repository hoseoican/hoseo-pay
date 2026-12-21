/* ---------- 시트 판별 ---------- */
const T = r => r.map(c => String(c).trim());
const findInfoHeader = rows =>
  rows.findIndex(r => {
    const t = T(r);
    return t.includes('연번') && t.includes('강사명');
  });
const findDaysHeader = rows =>
  rows.findIndex(r => {
    const t = T(r);
    return t.includes('연번') && t.includes('프로그램') && t.includes('일자');
  });
const findHeader = (rows, m) => (m === 'days' ? findDaysHeader(rows) : findInfoHeader(rows));
const sheetRows = name => XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: '' });
// 수업일수 시트에서 (주)강사 이름 열: '주강사'가 없으면 연번 바로 다음 열 (보조강사 전용 파일)
const mainNameIdx = head => {
  const iTot = head.findIndex(c => String(c).startsWith('총액')),
    i = head.indexOf('주강사');
  if (i >= 0 && (iTot < 0 || i < iTot)) return i; // 오른쪽 요약 칸의 '주강사'는 제외
  return head.indexOf('연번') >= 0 ? head.indexOf('연번') + 1 : -1;
};
const NAME_RE = { info: /강사\s*정보/, days: /수업\s*일수|월별/ };

function pickSheet(m) {
  m = m === 'days' ? 'days' : 'info'; // 취득신고·대량청구·인력등록파일 탭 등은 강사정보 시트 기준
  const ok = wb.SheetNames.filter(n => findHeader(sheetRows(n), m) >= 0);
  return ok.find(n => NAME_RE[m].test(n)) || ok[0] || null;
}
function modeOfSheet(name) {
  const rows = sheetRows(name);
  if (findDaysHeader(rows) >= 0) return 'days';
  if (findInfoHeader(rows) >= 0) return 'info';
  return null;
}

/* ---------- 모드 전환 ---------- */
function setMode(m) {
  titles[mode] = $('title').value;
  curTitle();
  mode = m;
  document.querySelectorAll('#modes label').forEach(l => {
    const r = l.querySelector('input');
    r.checked = r.value === m;
    l.classList.toggle('on', r.checked);
  });
  if (isReview(m)) {
    $('navReview').classList.add('on');
    lastReview = m;
    lsSet('lastReview', m);
  }
  if (isReg(m)) {
    $('navReg').classList.add('on');
    lastReg = m;
    lsSet('lastReg', m);
  }
  if (isPay(m)) {
    $('navPay').classList.add('on');
    lastPay = m;
    lsSet('lastPay', m);
  }
  revFlow();
  $('title').value = m === 'info' || m === 'days' ? curTitle() : (titles[m] ?? '');
  const ins = m === 'ins',
    pay = m === 'pay',
    edit = m === 'edit',
    acq = m === 'acq',
    reg = m === 'reg',
    app = m === 'app',
    hwp = m === 'hwp',
    stat = m === 'stat';
  $('statRow').style.display = stat ? 'block' : 'none';
  $('noteRow').style.display = m === 'days' ? 'flex' : 'none';
  $('priv').style.display = m === 'info' ? 'flex' : 'none';
  $('btnXlsx').style.display = m === 'days' ? '' : 'none';
  $('btnIns').style.display = ins ? '' : 'none';
  $('insRow').style.display = ins ? 'block' : 'none';
  $('payRow').style.display = pay ? 'block' : 'none';
  $('editRow').style.display = edit ? 'block' : 'none';
  $('acqRow').style.display = acq ? 'block' : 'none';
  $('regRow').style.display = reg ? 'block' : 'none';
  $('appRow').style.display = app ? 'block' : 'none';
  $('hwpRow').style.display = hwp ? 'block' : 'none';
  $('btnPrint').style.display = pay || edit || reg || app || hwp || stat ? 'none' : '';
  $('allRow').style.display = pay || edit || reg || app || hwp || stat ? 'none' : 'flex';
  $('saveRow').style.display = edit || hwp || stat ? 'none' : 'flex';
  $('paper').classList.toggle('statp', stat);
  $('optCard').style.display = stat ? 'none' : '';
  const plain = ins || pay || edit || acq || reg || app || hwp || stat;
  $('sheetLbl').style.display = plain ? 'none' : '';
  $('titleLbl').style.display = plain ? 'none' : '';
  $('searchRow').style.display = plain ? 'none' : 'flex';
  $('optBox').style.display = plain ? 'none' : '';
  if (pay) payDefaults();
  if (reg) regDefaults();
  if (app) appDefaults();
  $('viewRow').style.display = plain ? 'none' : 'flex';
  modeChrome(m);
  lsSet('lastMode', m); // 다시 접속하면 마지막 화면으로
  updateDropText();
  showSaveInfo(); // 저장 안내 줄은 탭마다 따로
}
// 화면 위쪽 제목: [단계, 탭 이름, 한 줄 설명]
function modeChrome(m) {
  // 위쪽 제목·한 줄 설명과 오른쪽 위 저장 버튼을 탭에 맞춤
  document.querySelectorAll('#actBar [data-modes]').forEach(el => {
    el.hidden = !el.dataset.modes.split(' ').includes(m);
  });
  const mm = MODE_META[m] || ['', m, ''];
  $('phStep').textContent = mm[0];
  $('phName').textContent = m === 'edit' && typeof editView !== 'undefined' && editView === 'ros' ? '강사 명부' : mm[1];
  // 탭 맨 앞 안내(ⓘ)는 화면 이름 옆으로
  const row = { stat: 'statRow', hwp: 'hwpRow', edit: 'editRow', ins: 'insRow', acq: 'acqRow', pay: 'payRow', app: 'appRow', reg: 'regRow' }[m];
  const tip = row && $(row).querySelector(':scope > .hint.tip');
  if (tip) tip.dataset.intro = '1';
  $('phTip').innerHTML = tip ? tip.outerHTML : '';
}
const BIZ_LOGO = {
  nb: ['data:image/png;base64,@@asset:assets/logo_biz_nb.png@@', '앵커늘봄총괄센터'],
  aisw: ['data:image/png;base64,@@asset:assets/logo_biz_aisw.png@@', 'AI·SW교육센터']
};
function showBizLogo() {
  const l = BIZ_LOGO[bizCfg().logo] || BIZ_LOGO.nb,
    im = document.getElementById('bizLogo');
  if (im) {
    im.src = l[0];
    im.alt = l[1];
    im.className = 'biz-' + bizCfg().logo;
  }
}
var MODE_META = {
  stat: ['④ 현황', '처리 현황', '귀속 연월별 등록·지급 진행과 저장한 파일·지급 명세를 봅니다.'],
  hwp: ['① 자료 등록', '지급신청서 등록', '강사가 낸 인건비 지급 신청서(.hwpx·.hwp)를 넣으면 강사정보부터 신청서까지 모든 탭이 만들어집니다.'],
  edit: ['① 자료 등록', '수기 입력', '엑셀 없이 강사 명단과 이번 달 수업만 입력하면 모든 탭이 자동으로 계산됩니다.'],
  info: ['② 내역 검토', '강사 인적사항', '불러온 자료의 강사별 인적사항과 청구액을 확인합니다. 체크를 끈 사람은 인쇄·저장에서 빠집니다.'],
  days: ['② 내역 검토', '월별 출강 내역', '수업별 수업일과 총액을 확인합니다. 체크를 끈 수업은 청구액에서 차감됩니다.'],
  ins: ['② 내역 검토', '보험료 집계', '지역(사업)별 강사료 파일의 산재·고용보험료를 한 장으로 취합합니다.'],
  acq: ['② 내역 검토', '피보험자격 취득신고', '수업마다 한 줄, 수업일에 ○를 표시한 취득신고 자료를 만듭니다.'],
  pay: ['③ 지급 청구', '대량청구 일괄등록', '연구행정 시스템에 그대로 올리는 일괄등록 엑셀 파일을 만듭니다.'],
  app: ['③ 지급 청구', '지급신청서(증빙)', '대량청구 때 증빙으로 붙이는 인건비 지급 신청서를 엑셀·한글로 만듭니다.'],
  reg: ['③ 지급 청구', '인력 등록', '강사마다 실지급액·공제액 두 줄로 된 인력등록파일을 만듭니다.']
};
modeChrome(mode);
showBizLogo();
let singleText = ''; // 강사정보/수업일수 모드에서 불러온 파일 안내
function updateDropText() {
  const d = $('drop');
  if (mode === 'ins') {
    d.classList.toggle('loaded', insFiles.length > 0);
    $('dropText').textContent = insFiles.length
      ? `${insFiles.length}개 파일 집계 중`
      : '지역(사업)별 강사료 파일 업로드 (여러 개 가능, .xlsx · .xlsm)';
  } else if (mode === 'hwp') {
    d.classList.remove('loaded');
    $('dropText').textContent = `[${bizName()}] ` + '인건비 지급신청서 업로드 (여러 개 가능, .hwpx · .hwp)';
  } else if (mode === 'edit') {
    d.classList.remove('loaded');
    $('dropText').textContent = '기존 강사료 엑셀 · 백업 파일 · 강사 카드(PDF) 업로드';
  } else {
    d.classList.toggle('loaded', !!singleText);
    $('dropText').textContent =
      singleText ||
      (bizCfg().ways.xls
        ? '강사료 엑셀 파일 업로드 (.xlsx · .xlsm · .xls)'
        : `[${bizName()}] 엑셀 불러오기를 쓰지 않는 사업입니다 — 자료 등록에서 입력하세요`);
  }
  updCloseBtn();
}
function updCloseBtn() {
  let internal = false;
  try {
    internal = srcInternal;
  } catch (e) {}
  $('closeFile').style.display = wb && !internal && !srcHwp && mode !== 'ins' && mode !== 'edit' && mode !== 'hwp' ? '' : 'none';
}
// 불러온 강사료 파일만 비움 (자료 입력·인력등록 입력·양식 등 브라우저에 저장된 자료는 그대로)
$('closeFile').addEventListener('click', e => {
  e.stopPropagation();
  if (!wb || srcInternal || srcHwp) return;
  const nm = loadedFname;
  if (
    !confirm(
      `불러온 파일 「${nm}」을(를) 닫을까요?\n화면에서 체크 해제한 내용도 함께 초기화됩니다. (입력해 둔 자료는 그대로입니다)` +
        (draftOn() ? `\n기안 「${draftNow().name}」도 목록에서 지워집니다.` : '')
    )
  )
    return;
  if (draftOn()) draftRemove(draftCur);
  wb = null;
  srcInternal = false;
  lastSig = '';
  singleText = '';
  loadedFname = '';
  noteMemo = {};
  excluded = new Set();
  linkedOff = new Set();
  forcedOn = new Set();
  $('sheet').innerHTML = '';
  $('note').value = '';
  clearAutoFname();
  updateDropText();
  render();
  const msg = $('msg');
  msg.style.color = '';
  msg.textContent = `「${nm}」을(를) 닫았습니다. 다른 파일을 끌어다 놓거나 클릭해서 선택하세요.`;
});
document.querySelectorAll('#modes input').forEach(r =>
  r.addEventListener('change', e => {
    if (e.isTrusted && r.closest('#navReview') && lastReview !== 'info') {
      // 왼쪽 「내역 검토」 → 마지막에 보던 단계
      const t = document.querySelector(`#modes input[value="${lastReview}"]`);
      if (t) {
        t.checked = true;
        t.dispatchEvent(new Event('change'));
        return;
      }
    }
    if (
      e.isTrusted &&
      r.closest('#navReg') &&
      !isFee() &&
      (lastReg !== 'hwp' || !bizWayOk('hwp')) &&
      bizWayOk(lastReg === 'hwp' ? 'edit' : lastReg)
    ) {
      // 왼쪽 「자료 등록」 → 마지막에 보던 화면
      const t = document.querySelector(`#modes input[value="${lastReg}"]`);
      if (t) {
        t.checked = true;
        t.dispatchEvent(new Event('change'));
        return;
      }
    }
    if (e.isTrusted && r.closest('#navPay') && lastPay !== 'pay') {
      // 왼쪽 「지급 청구」 → 마지막에 보던 단계
      const t = document.querySelector(`#modes input[value="${lastPay}"]`);
      if (t) {
        t.checked = true;
        t.dispatchEvent(new Event('change'));
        return;
      }
    }
    if (bizApp()) {
      if (r.value !== 'hwp') maybeApplyAisw();
    } else if (r.value !== 'edit' && r.value !== 'hwp') {
      if (srcHwp || (!wb && aiswLoaded && hwpUsable())) maybeApplyAisw();
      else maybeApplyInternalJump();
    }
    const op = perfStart('화면 · ' + (MODE_META[r.value] || ['', r.value])[1]); // 응답 시간 상자(19d)
    setMode(r.value);
    if (wb && (mode === 'info' || mode === 'days')) {
      const p = pickSheet(mode);
      if (p) $('sheet').value = p;
      loadNote();
    }
    render();
    showJumpNote();
    perfEnd(op);
  })
);

// 화면에서 고친 안내 문구는 시트별로 기억 (모드 전환·한 파일로 저장 때도 그대로 사용)
let noteMemo = {};
// 미리보기에서 체크 해제한 행 (모드|시트|원래 행 번호)
let excluded = new Set();
let linkedOff = new Set(); // 강사정보 해제에 따라 자동으로 해제된 수업일수 행 (차감 대상 아님)
let forcedOn = new Set(); // 0원이 되어 자동 제외됐지만 직접 다시 체크한 강사정보 행
let loadedFname = '';
const exactName = v => String(v ?? '').trim(); // 띄어쓰기까지 정확히 비교 (앞뒤 공백만 제거)
// 같은 사람인지 볼 때(여러 기안 보험료 합산): 겉보기에 같은 이름이면 같게 — 글자 조합 방식(PDF·맥에서 온 자모 분리 등)을 맞추고 띄어쓰기·보이지 않는 글자를 뺌
const sameName = v =>
  String(v ?? '')
    .normalize('NFC')
    .replace(/[\s\u00a0\u200b-\u200f\u2060\ufeff]/g, '');

/* 강사별 수업일수 = 월별 수업 일수 시트에서 그 강사(주강사·보조강사)의 서로 다른 수업 날짜 수 (체크 해제한 수업 제외) */
function dayCountMap() {
  if (!wb) return null;
  let found = false;
  const m = new Map();
  wb.SheetNames.forEach(sn => {
    const rows = sheetRows(sn),
      hi = findDaysHeader(rows);
    if (hi < 0) return;
    found = true;
    const head = T(rows[hi]);
    const iTot1 = head.findIndex(c => c.startsWith('총액'));
    const mainEnd = iTot1 >= 0 ? iTot1 : 8;
    const iSub = head.findIndex((c, k) => k > mainEnd && c === '보조강사');
    const subEnd = iSub > 0 ? head.findIndex((c, k) => k > iSub && c.startsWith('총액')) : -1;
    const findIn = (name, a, b) => {
      for (let k = a; k <= b; k++) if (head[k] === name) return k;
      return -1;
    };
    const parts = [{ iN: mainNameIdx(head), iD: findIn('일자', 0, mainEnd) }];
    if (iSub > 0 && subEnd > iSub) parts.push({ iN: iSub, iD: findIn('일자', iSub, subEnd) });
    for (let i = hi + 1; i < rows.length; i++) {
      const r = rows[i],
        first = String(r[0]).trim();
      if (!/^\d+$/.test(first)) {
        if (first === '합계') break;
        continue;
      }
      if (excluded.has('days|' + sn + '|' + i)) continue;
      parts.forEach(pt => {
        if (pt.iN < 0 || pt.iD < 0) return;
        const nm = exactName(r[pt.iN]);
        if (!nm || nm === '-') return;
        if (!m.has(nm)) m.set(nm, new Set());
        dateList(r[pt.iD]).forEach(d => m.get(nm).add(d));
      });
    }
  });
  return found ? m : null;
}

/* 월별 수업일수에서 직접 체크 해제한 행의 총액 → 강사별 차감액 (주강사·보조강사 각각) */
function computeDed() {
  const ded = new Map();
  if (!wb) return ded;
  const add = (nm, v) => {
    nm = exactName(nm);
    if (!nm || nm === '-' || !v) return;
    ded.set(nm, (ded.get(nm) || 0) + v);
  };
  wb.SheetNames.forEach(sn => {
    const rows = sheetRows(sn);
    const hi = findDaysHeader(rows);
    if (hi < 0) return;
    const head = T(rows[hi]);
    const iTot1 = head.findIndex(c => c.startsWith('총액'));
    const mainEnd = iTot1 >= 0 ? iTot1 : 8;
    const iSub = head.findIndex((c, k) => k > mainEnd && c === '보조강사');
    const subEnd = iSub > 0 ? head.findIndex((c, k) => k > iSub && c.startsWith('총액')) : -1;
    const findIn = (name, a, b) => {
      for (let k = a; k <= b; k++) if (head[k] === name) return k;
      return -1;
    };
    const parts = [{ iN: mainNameIdx(head), iA: findIn('금액', 0, mainEnd), iC: findIn('차수', 0, mainEnd), iT: mainEnd }];
    if (iSub > 0 && subEnd > iSub) parts.push({ iN: iSub, iA: findIn('금액', iSub, subEnd), iC: findIn('차수', iSub, subEnd), iT: subEnd });
    for (let i = hi + 1; i < rows.length; i++) {
      const r = rows[i],
        first = String(r[0]).trim();
      if (!/^\d+$/.test(first)) {
        if (first === '합계') break;
        continue;
      }
      const key = 'days|' + sn + '|' + i;
      if (!excluded.has(key) || linkedOff.has(key)) continue;
      parts.forEach(pt => {
        if (pt.iN < 0) return;
        let v = toNum(r[pt.iT]);
        if (!v && pt.iA >= 0 && pt.iC >= 0) v = toNum(r[pt.iA]) * toNum(r[pt.iC]);
        add(r[pt.iN], v);
      });
    }
  });
  return ded;
}
// 강사정보 행이 선택 상태인지: 직접 해제했거나, 0원이 되어 자동 제외(다시 직접 체크한 경우는 유지)
function infoOn(sheet, k, zero) {
  const key = 'info|' + sheet + '|' + k;
  if (excluded.has(key)) return false;
  return !(zero && !forcedOn.has(key));
}
/* 보험료 산출용: 불러온 파일의 차감액과 강사정보에서 빠진 강사 */
function insAdjust() {
  if (!wb) return null;
  const ded = computeDed(),
    off = new Set();
  const sn = pickSheet('info');
  if (sn) {
    const rows = sheetRows(sn),
      hi = findInfoHeader(rows),
      t = T(rows[hi]);
    const iN = t.indexOf('강사명');
    let iC = t.findIndex(c => /청구액/.test(c));
    if (iC < 0) iC = t.findIndex(c => /취득신고/.test(c));
    const onBy = new Map();
    let seenData = false;
    for (let i = hi + 1; i < rows.length; i++) {
      const r = rows[i],
        first = String(r[0]).trim();
      if (!/^\d+$/.test(first)) {
        if (first === '합계' || seenData) break;
        continue;
      }
      seenData = true;
      const nm = exactName(r[iN]),
        d = ded.get(nm) || 0;
      const zero = d > 0 && iC >= 0 && toNum(r[iC]) - d <= 0;
      onBy.set(nm, onBy.get(nm) || false || infoOn(sn, i, zero));
    }
    onBy.forEach((on, nm) => {
      if (!on) off.add(nm);
    });
  }
  return { ded, off };
}
const adjustPeople = (people, adj) =>
  !adj
    ? people
    : people.filter(p => !adj.off.has(exactName(p.name))).map(p => ({ ...p, amt: Math.max(0, p.amt - (adj.ded.get(exactName(p.name)) || 0)) }));
const selKey = () => mode + '|' + $('sheet').value + '|';
let printing = false;
window.addEventListener('beforeprint', () => {
  if (pdfMode) return;
  printing = true;
  render();
});
window.addEventListener('afterprint', () => {
  if (pdfMode) {
    // PDF 저장 창을 닫으면 원래 화면으로
    pdfMode = false;
    document.title = pdfTitleKeep;
    render();
    $('msg').textContent = 'PDF 저장 창을 닫았습니다. (「PDF로 저장」에서 [저장]을 눌렀다면 파일이 저장되었습니다)';
    return;
  }
  printing = false;
  render();
});
// 월별 수업일수 안내 문구 기본값 (직접 고치면 시트별로 유지)
const NOTE_DEFAULT = '초등학생의 수업은 실제 수업시간이 1시간 미만(최소 40분)이므로, 수업 준비 및 정리 시간을 포함하여 수업시간을 1시간으로 산정';
function loadNote() {
  $('note').value = '';
  if (!wb || mode !== 'days') return;
  const sn = $('sheet').value;
  if (Object.prototype.hasOwnProperty.call(noteMemo, sn)) {
    $('note').value = noteMemo[sn];
    return;
  }
  $('note').value = srcHwp && bizApp() ? '' : NOTE_DEFAULT; // AISW 한글 신청서 자료는 안내 문구 없이 시작
}
