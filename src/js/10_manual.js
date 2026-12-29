/* =====================================================================
   자료 입력: 엑셀 없이 강사 명부 + 월별 수업만 입력 → 나머지는 자동 계산
   ===================================================================== */
let work = { ym: '', mainLabel: '주강사', proj: '', roster: [], lessons: {} };
let srcInternal = false,
  workLoaded = false,
  lastSig = '';
const pad2 = n => String(n).padStart(2, '0');
const prevYM = () => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
};
work.ym = prevYM();
const ymParts = () => {
  const [y, m] = work.ym.split('-').map(Number);
  return { y, m };
};
const curLessons = () => (work.lessons[work.ym] = work.lessons[work.ym] || []);
const dateList = s =>
  String(s ?? '')
    .split(/[^\d]+/)
    .filter(Boolean)
    .map(Number)
    .filter(n => n >= 1 && n <= 31);
// 일일 차수: 시간(13:50~15:50)에서 계산, 1시간 미만은 1, 못 읽으면 2
// 구간이 여럿이면(08:30~09:30, 16:30~17:30) 모두 더함 → 2
const derivePer = t => {
  const ms = [...String(t ?? '').matchAll(/(\d{1,2})\s*:\s*(\d{2})\s*[~\-–∼]\s*(\d{1,2})\s*:\s*(\d{2})/g)];
  if (!ms.length) return 2;
  const d = ms.reduce((a, m) => a + Math.max(0, +m[3] * 60 + +m[4] - (+m[1] * 60 + +m[2])), 0);
  return d > 0 ? Math.max(1, Math.ceil(d / 60)) : 2;
};
const hasName = v => {
  const s = exactName(v);
  return s !== '' && s !== '-';
};
// 수업 줄이 있는가: 주강사나 보조강사 중 한 명이라도(보조강사만 있는 줄 — 주강사가 다른 대학 소속인 행사 등)
const lesHas = L => !!L && (hasName(L.name) || hasName(L.sName));
// 기본 단가: 금액 칸을 비우면 주강사 40,000 / 보조강사 20,000 (강사 열이 '보조강사'인 사업은 20,000)
// 연수 · 강의 모양(00b LES_KIND)은 사업 설정의 기본 단가(trainUnit — 기본 100,000)
const DEF_MAIN = 40000,
  DEF_SUB = 20000;
const defMainAmt = () => (isTrain() ? trainUnit() : work.mainLabel === '보조강사' ? DEF_SUB : DEF_MAIN);
// 강사 칸 이름: 학교 수업은 기안의 강사 구분(주강사 · 보조강사), 연수 · 강의는 「강사」
const mainWord = () => (isTrain() ? lesW().main : work.mainLabel || '주강사');
const amtOf = L => toNum(L.amt) || defMainAmt();
const sAmtOf = L => toNum(L.sAmt) || DEF_SUB;
const amtShow = v => (toNum(v) ? toNum(v).toLocaleString('ko-KR') : '');
function lesCalc(L) {
  const per = toNum(L.per) || derivePer(L.time);
  const cha = dateList(L.dates).length * per,
    tot = amtOf(L) * cha;
  const hasSub = hasName(L.sName);
  const sDates = hasSub ? exactName(L.sDates) || L.dates : '',
    sTime = hasSub ? exactName(L.sTime) || L.time : '';
  const sPer = toNum(L.per) || derivePer(sTime);
  const sCha = hasSub ? dateList(sDates).length * sPer : 0,
    sTot = hasSub ? sAmtOf(L) * sCha : 0;
  return { per, cha, tot, hasSub, sDates, sTime, sPer, sCha, sTot };
}
const hasLessons = () => curLessons().some(lesHas);
// 수업 표에 보조강사 칸을 보일지: 학교 수업은 늘, 연수 · 강의 모양은 숨김 — 다만 이미 보조강사가 적힌 수업이 있으면 보임(보이지 않는 값이 합계에 들어가지 않게)
const lesSubOn = (L = curLessons()) => lesW().sub || L.some(x => hasName(x.sName));
let saveTimer = null;
function saveWork() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => idb.set('workData', work).catch(e => console.error(e)), 300);
  if (typeof wsetSync === 'function') wsetSync();
  if (mode === 'edit' && typeof revFlow === 'function') revFlow(); // 단계 막대의 수업·강사 수
}
idb
  .get('workData')
  .then(v => {
    if (v && Array.isArray(v.roster)) work = { ...work, ...v };
    if (!/^\d{4}-\d{2}$/.test(work.ym)) work.ym = prevYM();
    workLoaded = true;
    if (typeof wsetsInit === 'function') wsetsInit();
    if (mode === 'edit') render();
  })
  .catch(() => {
    workLoaded = true;
  });

// 이름별 청구액(주강사 + 보조강사)과 수업일
/* --- 동명이인: 명부에 같은 이름이 여럿이면 주민번호로 구분 ---
   내부에서는 이름 뒤에 보이지 않는 표시(U+2063)를 붙여 서로 다른 사람으로 다루고,
   엑셀·대량청구로 저장할 때는 표시를 지워 이름만 남긴다. */
const MARK = '\u2063';
const dn = v => String(v ?? '').replace(/\u2063+/g, '');
const jkey = j => String(j ?? '').replace(/[^\d]/g, '');
function rosterKeys() {
  const groups = new Map();
  work.roster.forEach(r => {
    const n = exactName(r.name);
    if (!hasName(n)) return;
    if (!groups.has(n)) groups.set(n, []);
    groups.get(n).push(r);
  });
  const keyOf = new Map(),
    dups = new Map();
  groups.forEach((arr, n) => {
    if (arr.length === 1) keyOf.set(arr[0], n);
    else {
      dups.set(n, arr);
      arr.forEach((r, i) => keyOf.set(r, n + MARK.repeat(i + 1)));
    }
  });
  return { keyOf, dups };
}
// 수업의 강사 이름 + 선택한 주민번호 → 사람 열쇠
function pickDup(arr, jid) {
  if (!jid) return null;
  if (/^#\d+$/.test(jid)) return arr[+jid.slice(1)] || null;
  return arr.find(x => jkey(x.jumin) && jkey(x.jumin) === jkey(jid)) || null;
}
function personKey(name, jid, RK) {
  name = exactName(name);
  const arr = RK.dups.get(name);
  if (!arr) return name;
  const r = pickDup(arr, jid);
  return r ? RK.keyOf.get(r) : name; // 선택 안 했으면 이름만 (명부와 연결 안 됨 → 경고)
}
const dupLabel = (r, k) => {
  const j = jkey(r.jumin);
  return (
    (j.length >= 7 ? `${j.slice(0, 6)}-${j[6]}` : j ? j.slice(0, 6) : `개인식별번호 없음 ${k + 1}`) +
    (exactName(r.tel) ? ` · ${exactName(r.tel).slice(-4)}` : '')
  );
};
// 엑셀로 저장하기 직전에 보이지 않는 표시 제거
function stripMarks(wbx) {
  wbx.eachSheet(ws =>
    ws.eachRow({ includeEmpty: false }, row =>
      row.eachCell({ includeEmpty: false }, c => {
        if (typeof c.value === 'string' && c.value.includes(MARK)) c.value = dn(c.value);
      })
    )
  );
}
function claimMap(RK = rosterKeys()) {
  const m = new Map();
  const add = (nm, tot, dates) => {
    if (!hasName(nm)) return;
    const o = m.get(nm) || { tot: 0, dates: new Set() };
    o.tot += tot;
    dateList(dates).forEach(d => o.dates.add(d));
    m.set(nm, o);
  };
  curLessons().forEach(L => {
    const c = lesCalc(L);
    add(personKey(L.name, L.nid, RK), c.tot, L.dates);
    if (c.hasSub) add(personKey(L.sName, L.sid, RK), c.sTot, c.sDates);
  });
  return m;
}
const fmtN = v => Number(v || 0).toLocaleString('ko-KR');

/* --- 입력 자료 → 기존과 같은 모양의 엑셀(메모리)로 만들어 다른 탭이 그대로 쓰게 함 --- */
function buildInternalWb() {
  const { m } = ymParts();
  const RK = rosterKeys(),
    claim = claimMap(RK);
  const names = [...claim.keys()].sort((a, b) => dn(a).localeCompare(dn(b), 'ko') || a.length - b.length);
  const ros = new Map([...RK.keyOf].map(([r, k]) => [k, r]));
  const info = [[], ['연번', '강사명', '연락처', '주민번호', '은행명', '계좌번호', '청구액', '취득신고', '검증', '수업일', '수업일수', '서류제출']];
  let sum = 0;
  names.forEach((nm, i) => {
    const r = ros.get(nm) || {},
      c = claim.get(nm),
      ds = [...c.dates].sort((a, b) => a - b);
    sum += c.tot;
    info.push([
      String(i + 1),
      nm,
      exactName(r.tel),
      String(r.jumin ?? '').replace(/[^\d]/g, ''),
      exactName(r.bank),
      exactName(r.acct),
      fmtN(c.tot),
      fmtN(c.tot),
      ros.has(nm) ? '정상' : '명부없음',
      ds.join(','),
      String(ds.length),
      ''
    ]);
  });
  info.push(['합계', '', '', '', '', '', fmtN(sum), fmtN(sum)]);

  const ML = mainWord(),
    W = lesW();
  const days = [
    // 첫 줄 = 안내 문구 자리(초등 수업시간 산정). 연수 · 강의 모양은 비워 둠(줄 수는 같게)
    [
      '',
      '',
      '',
      isTrain() ? '' : '초등학생의 수업은 실제 수업시간이 1시간 미만(최소 40분)이므로, 수업 준비 및 정리 시간을 포함하여 수업시간을 1시간으로 산정'
    ],
    ['연번', ML, W.place, W.prog, '일자', '시간', '금액', '차수', '총액', '보조강사', '일자', '시간', '금액', '차수', '총액']
  ];
  let cha = 0,
    tot = 0,
    sCha = 0,
    sTot = 0,
    anySub = false,
    n = 0;
  curLessons()
    .filter(lesHas)
    .forEach(L => {
      const c = lesCalc(L),
        hm = hasName(L.name); // 보조강사만 있는 줄은 주강사 칸(이름·일자·시간·금액·차수·총액)을 비움
      n++;
      cha += c.cha;
      tot += c.tot;
      sCha += c.sCha;
      sTot += c.sTot;
      anySub = anySub || c.hasSub;
      days.push([
        String(n),
        hm ? personKey(L.name, L.nid, RK) : '',
        exactName(L.school),
        exactName(L.program),
        hm ? exactName(L.dates) : '',
        hm ? exactName(L.time) : '',
        hm ? fmtN(amtOf(L)) : '',
        hm ? String(c.cha) : '',
        hm ? fmtN(c.tot) : '',
        ...(c.hasSub ? [personKey(L.sName, L.sid, RK), c.sDates, c.sTime, fmtN(sAmtOf(L)), String(c.sCha), fmtN(c.sTot)] : ['', '', '', '', '', ''])
      ]);
    });
  days.push(['합계', '', '', '', '', '', '', String(cha), fmtN(tot), '', '', '', '', anySub ? String(sCha) : '', anySub ? fmtN(sTot) : '']);

  const ins = [[], [], [], [], [], [], [], ['', '연번', '성명', '총 지급액'], []];
  names.forEach((nm, i) => ins.push(['', i + 1, nm, claim.get(nm).tot]));
  ins.push(['', '합계', '', sum]);

  const w = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet(info), '강사 정보');
  XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet(days), '월별 수업 일수');
  XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet(ins), `${m}월 보험료 산출 양식`);
  return { w, sig: JSON.stringify([info, days]), n };
}
function applyInternal() {
  const { y, m } = ymParts();
  const { w, sig, n } = buildInternalWb();
  wb = w;
  srcInternal = true;
  srcHwp = false;
  clearAutoFname();
  if (sig !== lastSig) {
    excluded = new Set();
    linkedOff = new Set();
    forcedOn = new Set();
    noteMemo = {};
    lastSig = sig;
  }
  loadedFname = `${y}년 ${m}월 ${exactName(work.proj) || '강사료'}.xlsx`;
  singleText = `수기 입력 자료 (${y}년 ${m}월 · 수업 ${n}건) — 적용 중`;
  $('sheet').innerHTML = wb.SheetNames.map(s => `<option>${s}</option>`).join('');
  // 시트 목록을 새로 만들면 첫 시트(강사 정보)가 골라지므로, 지금 화면(월별 출강 내역 등)에 맞는 시트로 (월별 띠로 달을 바꿀 때 출강 내역이 비던 문제)
  if (mode === 'info' || mode === 'days') {
    const pk = pickSheet(mode);
    if (pk) $('sheet').value = pk;
    try {
      loadNote();
    } catch (e) {}
  }
  defaultTitles();
  ymSync(y, m);
  try {
    updateDropText();
  } catch (e) {}
}
// 다른 탭으로 갈 때: 입력 자료를 쓰는 중이거나 불러온 엑셀이 없으면 입력 자료로 작업
function maybeApplyInternal() {
  if (!workLoaded || !(srcInternal || !wb) || !hasLessons()) return;
  const t = $('title').value;
  applyInternal();
  if (mode === 'info' && t && t !== titles.info) titles.info = t; // 직접 고친 제목은 유지
}

// 자료 등록 → 내역 검토·지급 청구로 갈 때: 지금 달(work.ym)에 수업이 없으면 그 기안의 수업이 있는 달(지금 달 이전 중 마지막, 없으면 이후 첫 달)로 옮겨 적용
// (예: 1학기 기안을 7월·12월에 두고 내역 검토로 가면 아무것도 안 뜨던 문제). 수업이 하나도 없는 기안은 「고른 상태」로 둠(기안 상자·월별 띠)
var internalJumpNote = '';
function maybeApplyInternalJump() {
  internalJumpNote = '';
  if (!workLoaded || !(srcInternal || !wb)) return;
  if (!hasLessons()) {
    const yms = Object.keys(work.lessons || {})
      .filter(k => (work.lessons[k] || []).some(lesHas))
      .sort();
    if (!yms.length) {
      try {
        if (!wb && wsReady && wsetNow()) wsetEmptyPick = wsetNow().id;
      } catch (e) {}
      return;
    }
    const before = yms.filter(k => k <= work.ym),
      to = before.length ? before[before.length - 1] : yms[0],
      from = work.ym;
    work.ym = to;
    saveWork();
    internalJumpNote = `${ymText(from)}에는 수업이 없어 수업이 있는 ${ymText(to)}로 열었습니다`;
  }
  maybeApplyInternal();
}
const showJumpNote = () => {
  if (internalJumpNote) {
    const m = $('msg');
    m.style.color = '';
    m.textContent = internalJumpNote;
    internalJumpNote = '';
  }
};

/* --- 화면 --- */
const eAttr = v => esc(v).replace(/"/g, '&quot;');
function renderEdit() {
  const paper = $('paper'),
    { y, m } = ymParts();
  paper.style.width = 'calc(100% - 32px)'; // 입력 화면은 창 너비 전체 사용
  $('eMain').value = work.mainLabel || '주강사';
  $('eMain').closest('label').hidden = isTrain(); // 연수 · 강의 모양은 강사 구분(주강사 · 보조강사)이 없음
  if (document.activeElement !== $('eProj')) $('eProj').value = work.proj || '';
  $('eApply').style.display = wb && !srcInternal ? '' : 'none';
  $('eWipeRos').hidden = editView !== 'ros'; // 일자 초기화 · 수업 삭제는 타임라인 아래 「그 달 작업 상자」에(12)
  const L = curLessons(),
    ML = mainWord(),
    W = lesW(),
    subOn = lesSubOn(L);
  // 칸 이름(화면 낭독 · 음성 입력용): 「3번 줄 일자」
  const FLD = {
    name: '이름',
    school: W.place,
    program: W.prog,
    dates: '일자',
    time: '시간',
    amt: '단가',
    per: '일일 차수',
    sName: '보조강사',
    sDates: '보조 일자',
    sTime: '보조 시간',
    sAmt: '보조 단가',
    jumin: '개인식별번호',
    org: '소속',
    tel: '연락처',
    bank: '은행명',
    acct: '계좌번호',
    addr: '주소'
  };
  const inp = (t, i, f, v, o = {}) =>
    `<input data-t="${t}" data-i="${i}" data-f="${f}" aria-label="${i + 1}번 줄 ${FLD[f] || f}" title="${eAttr(v ?? '')}" value="${eAttr(v ?? '')}"${o.list ? ` list="${o.list}"` : ''}${o.cls ? ` class="${o.cls}"` : ''}${o.ph ? ` placeholder="${eAttr(o.ph)}"` : ''}${o.w === 0 ? '' : ` style="width:${o.w || 80}px"`} autocomplete="off">`;
  const ck = (t, i, r) =>
    `<td class="bsel"><input type="checkbox" class="bsel" data-bs="${t}" data-i="${i}" aria-label="${i + 1}번 줄 선택"${(t === 'les' ? selLes : selRos).has(r) ? ' checked' : ''}></td>`;
  const lesRows = L.map(
    (r, i) => `<tr${selLes.has(r) ? ' class="bon"' : ''}>${ck('les', i, r)}
    <td style="text-align:center">${i + 1}</td>
    <td>${inp('les', i, 'name', r.name, { list: 'rosNames', w: 76 })}<div class="warn" id="c-warn-${i}"></div></td>
    <td>${inp('les', i, 'school', r.school, subOn ? { w: 130 } : { w: 0, cls: 'w-place' })}</td>
    <td>${inp('les', i, 'program', r.program, subOn ? { w: 210 } : { w: 0, cls: 'w-prog' })}</td>
    <td>${inp('les', i, 'dates', r.dates, { w: 110, ph: '7,14,21', cls: r.stale ? 'stale' : '' })}</td>
    <td>${inp('les', i, 'time', r.time, { w: 96, ph: '14:00~16:00' })}</td>
    <td>${inp('les', i, 'amt', amtShow(r.amt), { w: 66, ph: fmtN(defMainAmt()) })}</td>
    <td>${inp('les', i, 'per', r.per, { w: 36 })}</td>
    <td class="calc" id="c-cha-${i}"></td><td class="calc" id="c-tot-${i}"></td>
    ${
      subOn
        ? `<td>${inp('les', i, 'sName', r.sName, { list: 'rosNames', w: 76 })}<div class="warn" id="c-swarn-${i}"></div></td>
    <td>${inp('les', i, 'sDates', r.sDates, { w: 100, ph: '같으면 비움', cls: r.stale && r.sDates ? 'stale' : '' })}</td>
    <td>${inp('les', i, 'sTime', r.sTime, { w: 96, ph: '같으면 비움' })}</td>
    <td>${inp('les', i, 'sAmt', amtShow(r.sAmt), { w: 66, ph: fmtN(DEF_SUB) })}</td>
    <td class="calc" id="c-stot-${i}"></td>`
        : ''
    }
    <td><button type="button" data-act="delLes" data-i="${i}">삭제</button></td></tr>`
  ).join('');
  const rosRows = work.roster
    .map(r => [r, rosImg(r, 'sig'), rosImg(r, 'bk')]) // 줄에 넣은 그림, 없으면 공용 강사 명단의 그림(13h)
    .map(
      ([r, sg, bk], j) => `<tr${selRos.has(r) ? ' class="bon"' : ''}>${ck('ros', j, r)}
    <td style="text-align:center">${j + 1}</td>
    <td>${inp('ros', j, 'name', r.name, { w: 80 })}</td>
    <td>${inp('ros', j, 'jumin', r.jumin, { w: 120, cls: 'secret', ph: '13자리' })}</td>
    <td>${inp('ros', j, 'org', r.org, { w: 110 })}</td>
    <td>${inp('ros', j, 'tel', r.tel, { w: 110 })}</td>
    <td>${inp('ros', j, 'bank', r.bank, { w: 90, list: 'bankNames2' })}</td>
    <td>${inp('ros', j, 'acct', r.acct, { w: 150, cls: 'secret' })}</td>
    <td>${inp('ros', j, 'addr', r.addr, { w: 300 })}</td>
    <td class="ros-sigc"><button type="button" class="ros-sigb${sg ? '' : ' none'}" data-act="sigEdit" data-i="${j}" data-drop="${sg ? '놓으면 바꿈' : '놓기'}" data-dropon="${eAttr(dn(r.name))} 서명" title="${eAttr(sg ? (sg.pool ? '공용 강사 명단의 서명 · ' : '') + '서명 고치기(그리기·그림 파일·지우기)' : '서명 넣기(마우스로 그리기·그림 파일)')}">${sg ? `<img src="${sg.url}" alt="${eAttr(dn(r.name))} 서명">` : '서명 넣기'}</button></td>
    <td class="ros-sigc"><button type="button" class="ros-sigb ros-bkb${bk ? '' : ' none'}" data-act="bkEdit" data-i="${j}" data-drop="${bk ? '놓으면 바꿈' : '놓기'}" data-dropon="${eAttr(dn(r.name))} 통장" title="${eAttr(bk ? (bk.pool ? '공용 강사 명단의 통장 사본 · ' : '') + '통장 사본 보기 · 바꾸기 · 지우기' : '통장 사본 넣기(그림 · PDF)')}">${bk ? '넣음 · 보기' : '넣기'}</button></td>
    <td class="calc" id="r-claim-${j}"></td>
    <td><button type="button" data-act="delRos" data-i="${j}">삭제</button></td></tr>`
    )
    .join('');
  const sec = $('eSec').checked ? ' sec' : '';
  paper.innerHTML = `
    <datalist id="rosNames">${[...new Set(work.roster.map(r => exactName(r.name)).filter(hasName))].map(n => `<option value="${eAttr(n)}">`).join('')}</datalist>
    <datalist id="bankNames2">${(payTpl ? [...payTpl.banks.keys()] : []).map(b => `<option value="${eAttr(b)}">`).join('')}</datalist>
    <div id="eLes"${editView === 'ros' ? ' hidden' : ''}>
    <div id="tlBox"></div>
    <div class="eh-line"><h3 class="eh">① ${y}년 ${m}월 수업 (${L.length}건)</h3>
    <span class="hint tip" tabindex="0">일자는 쉼표로 구분 (예: 7,14,21) · <b>노란 칸</b>은 공휴일·휴강 확인<i class="ti">i</i><span class="tipbody">일자는 쉼표로 구분합니다(예: 7,14,21). 차수 = 일자 개수 × 일일 차수(비우면 시간에서 계산: 2시간 수업 → 2), 총액 = 단가 × 차수. 단가를 비우면 ${isTrain() ? `사업 관리에서 정한 기본 단가(${fmtN(defMainAmt())}원)로` : `기본값(${esc(ML)} ${fmtN(defMainAmt())}원, 보조강사 ${fmtN(DEF_SUB)}원)으로`} 계산합니다. 노란 칸은 지난달에서 복사해 요일에 맞춰 바꾼 일자이니 공휴일·휴강을 확인하세요.</span></span>
    <span class="eh-drop">엑셀 파일을 이 화면에 끌어다 놓으면 수업을 가져옵니다 · 줄 왼쪽을 체크하면 일괄 변경</span>
    ${bulkBar('les', ML, subOn)}</div>
    <div class="escroll"><table class="data m-edit"><thead><tr>
      <th class="bsel"><input type="checkbox" class="bsel-all" data-bs="les" title="전체 선택" aria-label="수업 전체 선택"></th><th>연번</th><th>${esc(ML)}</th><th>${esc(W.place)}</th><th>${esc(W.prog)}</th><th>일자</th><th>시간</th><th>단가(원)</th><th>일일<br>차수</th><th>차수</th><th>총액(원)</th>
      ${subOn ? '<th class="sub">보조강사</th><th class="sub">보조 일자</th><th class="sub">보조 시간</th><th class="sub">단가(원)</th><th class="sub">보조 총액(원)</th>' : ''}<th></th></tr></thead>
      <tbody>${lesRows}</tbody>
      <tfoot><tr><td colspan="9" style="text-align:center;font-weight:bold">합계</td><td class="calc" id="c-sumcha"></td><td class="calc" id="c-sum"></td>${subOn ? '<td colspan="4"></td><td class="calc" id="c-ssum"></td>' : ''}<td></td></tr></tfoot>
    </table><div class="eadd"><button type="button" data-act="addLes">수업 추가</button></div></div>
    </div><div id="eRos"${editView === 'ros' ? '' : ' hidden'}>
    <div class="ra-seg"><button type="button" data-rosv="cur" class="${ROS.view === 'all' ? '' : 'on'}">이 기안 명부</button><button type="button" data-rosv="all" class="${ROS.view === 'all' ? 'on' : ''}">공용 강사 명단</button></div>
    ${ROS.view === 'all' ? `<div id="rosAll">${poolHtml()}</div>` : ''}
    <div id="rosCur"${ROS.view === 'all' ? ' hidden' : ''}>
    <div class="eh-line"><h3 class="eh">② 강사 명부 (${work.roster.length}명)</h3>
    <span class="hint tip" tabindex="0">한 번 등록하면 매달 그대로 사용<i class="ti">i</i><span class="tipbody">한 번 등록하면 매달 그대로 씁니다. 은행명은 「국민」처럼 줄여 써도 대량청구 일괄등록 파일에서 자동으로 맞춥니다.<br><b>강사 카드 넣기(PDF)</b>: 강사 카드 PDF(여러 장 가능, 화면에 끌어다 놓아도 됨)에서 개인식별번호·소속·연락처·은행·계좌·주소·서명을 읽어 명부에 넣습니다. 같은 이름의 기안(기본 「○월 집합교육」)이 없으면 수업 없이 명부만 든 새 기안을 만듭니다. 서명은 개인별 지급신청서(한글)의 「(인)」 자리에 들어갑니다.<br>사진에 손글씨로 적은 카드(아이폰 PDF 등)는 글자를 읽을 수 없어, 확인 창에서 카드 그림을 크게 보며 직접 입력합니다(이름·구분·강좌는 파일 이름에서, 서명은 손글씨에서 자동). 읽은 카드도 「고치기」로 값을 고칠 수 있습니다.<br><b>서명</b> 칸을 누르면 서명을 마우스·터치·펜으로 그리거나, 그림 파일을 넣거나, 지울 수 있습니다.</span></span>
    <span class="eh-drop">서명 · 통장 사본 그림은 그 강사의 칸에, 강사 카드(PDF)는 화면에 끌어다 놓으세요 · 줄 왼쪽을 체크하면 일괄 변경</span>
    ${bulkBar('ros')}</div>
    <div class="escroll"><table class="data m-edit${sec}"><thead><tr>
      <th class="bsel"><input type="checkbox" class="bsel-all" data-bs="ros" title="전체 선택" aria-label="강사 전체 선택"></th><th>번호</th><th>이름</th><th>개인식별번호</th><th>소속</th><th>연락처</th><th>은행명</th><th>계좌번호</th><th>주소</th><th>서명</th><th>통장 사본</th><th>${m}월 청구액(원)</th><th></th></tr></thead>
      <tbody>${rosRows}</tbody>
    </table><div class="eadd"><button type="button" data-act="addRos">강사 추가</button> <button type="button" class="ghost" data-act="rosPick">공용 강사 명단에서 가져오기</button> <button type="button" class="ghost" data-act="rosFill" title="이 기안 명부의 빈칸(개인식별번호·소속·연락처·은행·계좌·주소)을 수기 기안 명부·엑셀 기안 「강사 정보」·등록한 지급신청서에서 같은 이름으로 찾아 한 번에 채웁니다">빈칸 자동 채우기</button> <button type="button" class="ghost" data-act="cardPick" title="강사 카드 PDF(여러 장 가능)에서 개인식별번호·소속·연락처·계좌·주소·서명을 읽어 명부에 넣습니다. 화면에 PDF를 끌어다 놓아도 됩니다">강사 카드 넣기(PDF)</button></div></div></div></div>`;
  updateEditCalc();
  updBulk();
  if (editView !== 'ros') {
    if (HIST) drawTimeline();
    else
      histLoad()
        .then(() => {
          if (mode === 'edit') drawTimeline();
        })
        .catch(() => drawTimeline());
  }
}
/* ---------- 수기 입력: 선택 행 일괄 변경 · 일괄 삭제 ---------- */
const selLes = new Set(),
  selRos = new Set(); // 선택한 행(행 객체 그대로 기억)
const BULK_COLS = {
  les: (ml, subOn = true) => [
    ['name', ml || '주강사'],
    ['school', lesW().place],
    ['program', lesW().prog],
    ['dates', '일자'],
    ['time', '시간'],
    ['amt', '단가(원)'],
    ['per', '일일차수'],
    ...(subOn
      ? [
          ['sName', '보조강사'],
          ['sDates', '보조 일자'],
          ['sTime', '보조 시간'],
          ['sAmt', '보조 단가(원)']
        ]
      : [])
  ],
  ros: () => [
    ['org', '소속'],
    ['tel', '연락처'],
    ['bank', '은행명'],
    ['addr', '주소']
  ]
};
function bulkBar(t, ml, subOn) {
  return `<div class="bulkbar" data-bulk="${t}" role="group" aria-label="고른 줄 일괄 변경" hidden><b>선택 <span class="bcnt">0</span>건</b>
    <select class="bcol" aria-label="바꿀 열">${BULK_COLS[t](ml, subOn)
      .map(([f, l]) => `<option value="${f}">${esc(l)}</option>`)
      .join('')}</select>
    <input type="text" class="bval" aria-label="넣을 값" autocomplete="off">
    <button type="button" class="bapply" data-bulk-act="set" data-bs="${t}">일괄 변경</button>
    <button type="button" class="danger" data-bulk-act="del" data-bs="${t}">선택 삭제</button>
    <button type="button" class="bnone ghost" data-bulk-act="none" data-bs="${t}">선택 해제</button></div>`;
}
const bulkRows = t => (t === 'les' ? curLessons() : work.roster);
const bulkSel = t => (t === 'les' ? selLes : selRos);
function updBulk() {
  ['les', 'ros'].forEach(t => {
    const rows = bulkRows(t),
      S = bulkSel(t),
      n = rows.filter(r => S.has(r)).length;
    const bar = document.querySelector(`.bulkbar[data-bulk="${t}"]`);
    if (!bar) return;
    bar.querySelector('.bcnt').textContent = n;
    bar.hidden = !n; // 줄을 고른 때만 보임(제목 줄 오른쪽 — 표가 밀리지 않음)
    const hint = bar.parentNode.querySelector('.eh-drop');
    if (hint) hint.hidden = n > 0;
    const all = document.querySelector(`.bsel-all[data-bs="${t}"]`);
    if (all) {
      all.checked = n > 0 && n === rows.length;
      all.indeterminate = n > 0 && n < rows.length;
    }
  });
}
let bulkLast = { les: -1, ros: -1 };
onPaper('click', 'input.bsel', 'edit', (c, e) => {
  // Shift 누르고 클릭하면 범위 선택
  const t = c.dataset.bs,
    i = +c.dataset.i,
    rows = bulkRows(t),
    S = bulkSel(t);
  const on = c.checked,
    from = e.shiftKey && bulkLast[t] >= 0 ? Math.min(bulkLast[t], i) : i,
    to = e.shiftKey && bulkLast[t] >= 0 ? Math.max(bulkLast[t], i) : i;
  for (let k = from; k <= to; k++) {
    const r = rows[k];
    if (!r) continue;
    on ? S.add(r) : S.delete(r);
    const cb = document.querySelector(`input.bsel[data-bs="${t}"][data-i="${k}"]`);
    if (cb) {
      cb.checked = on;
      cb.closest('tr').classList.toggle('bon', on);
    }
  }
  bulkLast[t] = i;
  updBulk();
});
onPaper('change', 'input.bsel-all', a => {
  const t = a.dataset.bs,
    rows = bulkRows(t),
    S = bulkSel(t);
  rows.forEach(r => (a.checked ? S.add(r) : S.delete(r)));
  document.querySelectorAll(`input.bsel[data-bs="${t}"]`).forEach(cb => {
    cb.checked = a.checked;
    cb.closest('tr').classList.toggle('bon', a.checked);
  });
  updBulk();
});
onPaper('click', 'button[data-bulk-act]', b => {
  const t = b.dataset.bs,
    rows = bulkRows(t),
    S = bulkSel(t),
    picked = rows.filter(r => S.has(r));
  const bar = b.closest('.bulkbar'),
    what = t === 'les' ? '수업' : '강사';
  if (b.dataset.bulkAct === 'none') {
    picked.forEach(r => S.delete(r));
    render();
    return;
  }
  if (!picked.length) return;
  if (b.dataset.bulkAct === 'set') {
    const sel = bar.querySelector('.bcol'),
      f = sel.value,
      label = sel.selectedOptions[0].textContent;
    let v = bar.querySelector('.bval').value.trim();
    if (f === 'amt' || f === 'sAmt') v = v ? amtShow(v) : '';
    if (!confirm(`선택한 ${what} ${picked.length}건의 「${label}」을(를) ${v ? `「${v}」(으)로 바꿀까요?` : '모두 비울까요?'}`)) return;
    picked.forEach(r => {
      r[f] = v;
      if (f === 'dates' || f === 'sDates') r.stale = false;
    });
    saveWork();
    render();
    $('msg').textContent = `선택한 ${what} ${picked.length}건의 「${label}」을(를) ${v ? `「${v}」(으)로 바꿨습니다` : '비웠습니다'}.`;
    return;
  }
  if (b.dataset.bulkAct === 'del') {
    if (!confirm(`선택한 ${what} ${picked.length}건을 삭제할까요?${t === 'ros' ? '\n(수업 목록의 강사 이름은 그대로 남습니다)' : ''}`)) return;
    const keep = rows.filter(r => !S.has(r));
    rows.length = 0;
    rows.push(...keep);
    picked.forEach(r => S.delete(r));
    saveWork();
    render();
    $('msg').textContent = `선택한 ${what} ${picked.length}건을 삭제했습니다.`;
  }
});
function updateEditCalc() {
  const L = curLessons(),
    RK = rosterKeys(),
    claim = claimMap(RK),
    known = new Set(work.roster.map(r => exactName(r.name)));
  let cha = 0,
    tot = 0,
    sTot = 0,
    missing = new Set(),
    unpicked = new Set();
  const set = (id, v) => {
    const el = $(id);
    if (el) el.textContent = v;
  };
  const warn = (id, nm, i, f, jid) => {
    const el = $(id);
    if (!el) return;
    const n = exactName(nm);
    const arr = RK.dups.get(n);
    if (arr) {
      // 동명이인: 주민번호(생년월일)로 고르기
      const chosen = pickDup(arr, jid);
      if (!chosen) unpicked.add(n);
      if (el.contains(document.activeElement)) return; // 고르는 중에는 다시 그리지 않음
      el.innerHTML = `<select data-t="les" data-i="${i}" data-f="${f}"${chosen ? '' : ' class="bad"'} title="명부에 ${esc(n)}이(가) ${arr.length}명 있습니다. 개인식별번호로 고르세요">
        <option value="">동명이인 선택 ▾</option>${arr
          .map((x, k) => {
            const v = jkey(x.jumin) || `#${k}`;
            return `<option value="${v}"${chosen === x ? ' selected' : ''}>${esc(dupLabel(x, k))}</option>`;
          })
          .join('')}</select>`;
      return;
    }
    const bad = hasName(nm) && !known.has(n);
    if (bad) missing.add(n);
    el.innerHTML = bad ? `명부에 없음<button type="button" data-act="addMissing" data-n="${eAttr(n)}">추가</button>` : '';
  };
  L.forEach((r, i) => {
    const c = lesCalc(r);
    cha += c.cha;
    tot += c.tot;
    sTot += c.sTot;
    set(`c-cha-${i}`, c.cha || '');
    set(`c-tot-${i}`, c.tot ? fmtN(c.tot) : '');
    set(`c-stot-${i}`, c.hasSub ? fmtN(c.sTot) : '');
    const per = document.querySelector(`input[data-t="les"][data-i="${i}"][data-f="per"]`);
    if (per) per.placeholder = String(derivePer(r.time));
    warn(`c-warn-${i}`, r.name, i, 'nid', r.nid);
    warn(`c-swarn-${i}`, r.sName, i, 'sid', r.sid);
  });
  set('c-sumcha', cha || '');
  set('c-sum', fmtN(tot));
  set('c-ssum', sTot ? fmtN(sTot) : '');
  work.roster.forEach((r, j) => {
    const c = claim.get(RK.keyOf.get(r));
    const el = $(`r-claim-${j}`);
    if (el)
      el.innerHTML =
        (c ? fmtN(c.tot) : '') +
        (RK.dups.has(exactName(r.name))
          ? `<div class="warn" style="color:#89171A;font-weight:normal">동명이인${jkey(r.jumin).length === 13 ? '' : ' · 개인식별번호 필요'}</div>`
          : '');
  });
  const { y, m } = ymParts(),
    msg = $('msg');
  const stale = L.filter(r => r.stale).length;
  msg.style.color = '';
  msg.textContent =
    `${y}년 ${m}월 · 수업 ${L.filter(lesHas).length}건 · 강사 ${claim.size}명 · 총액 ${fmtN(tot + sTot)}원 · 명부 ${work.roster.length}명` +
    (wb && !srcInternal ? ' · 업로드한 엑셀 자료 적용 중 — 이 자료를 쓰려면 [입력 자료 적용]' : ' · 적용 중');
  // 확인할 것(23b): 이 함수는 칸을 고칠 때마다 다시 불리므로 여기서 목록을 새로 만듦
  CHK.items = [];
  if (stale) chkAdd('일자', `공휴일 · 휴강과 겹치는지 확인할 수업 ${stale}건 (노란 칸)`);
  missing.forEach(n => chkAdd(n, '강사 명부에 없습니다 — 수업 줄의 [추가]를 누르거나 명부에 넣으세요', { row: n }));
  unpicked.forEach(n => chkAdd(n, '동명이인 — 수업 줄의 강사 이름 아래 칸에서 누구인지 고르세요', { row: n }));
  [...RK.dups.values()]
    .flat()
    .filter(r => jkey(r.jumin).length !== 13)
    .forEach(r => chkAdd(exactName(r.name), '동명이인 — 명부에 개인식별번호를 넣어야 구분됩니다', { ros: exactName(r.name) }));
  chkDraw();
}
$('paper').addEventListener('input', e => {
  const t = e.target,
    d = t.dataset;
  if (!d.t) return;
  const row = d.t === 'les' ? curLessons()[+d.i] : work.roster[+d.i];
  if (!row) return;
  row[d.f] = t.value;
  saveWork();
  updateEditCalc();
});
$('paper').addEventListener('change', e => {
  // 명부 이름이 바뀌면 이름 목록(자동완성) 갱신
  const d = e.target.dataset;
  if (d.t === 'les' && (d.f === 'amt' || d.f === 'sAmt')) e.target.value = amtShow(e.target.value); // 40000 → 40,000
  if (d.t === 'ros' && d.f === 'name') {
    const dl = $('rosNames');
    if (dl) dl.innerHTML = [...new Set(work.roster.map(r => exactName(r.name)).filter(hasName))].map(n => `<option value="${eAttr(n)}">`).join('');
    updateEditCalc();
  }
});
$('paper').addEventListener('focusin', e => {
  // 노란 칸(복사한 일자)은 눌러서 확인하면 표시 해제
  const t = e.target,
    d = t.dataset;
  if (d.t !== 'les' || !t.classList.contains('stale')) return;
  const row = curLessons()[+d.i];
  t.classList.remove('stale');
  if (row && !document.querySelector(`input.stale[data-t="les"][data-i="${d.i}"]`)) {
    row.stale = false;
    saveWork();
    updateEditCalc();
  }
});
onPaper('click', 'button[data-act]', b => {
  const a = b.dataset.act,
    i = +b.dataset.i;
  if (a === 'addLes') {
    const L = curLessons(),
      last = L[L.length - 1];
    L.push({
      name: '',
      school: '',
      program: '',
      dates: '',
      time: last ? last.time : '',
      amt: '',
      per: '',
      sName: '',
      sDates: '',
      sTime: '',
      sAmt: ''
    });
  } else if (a === 'addRos') work.roster.push({ name: '', jumin: '', tel: '', bank: '', acct: '', addr: '' });
  else if (a === 'addMissing') work.roster.push({ name: b.dataset.n, jumin: '', tel: '', bank: '', acct: '', addr: '' });
  else if (a === 'delLes') {
    const r = curLessons()[i];
    if (lesHas(r) && !confirm(`${i + 1}번 수업(${hasName(r.name) ? r.name : '보조 ' + r.sName} · ${r.school || ''})을 삭제할까요?`)) return;
    curLessons().splice(i, 1);
  } else if (a === 'delRos') {
    const r = work.roster[i];
    if (hasName(r.name) && !confirm(`명부에서 ${r.name} 강사를 삭제할까요?`)) return;
    work.roster.splice(i, 1);
  } else return;
  saveWork();
  render();
  if (a === 'addLes' || a === 'addRos' || a === 'addMissing') {
    const sel =
      a === 'addLes'
        ? `input[data-t="les"][data-i="${curLessons().length - 1}"][data-f="name"]`
        : `input[data-t="ros"][data-i="${work.roster.length - 1}"][data-f="${a === 'addRos' ? 'name' : 'jumin'}"]`;
    const el = document.querySelector(sel);
    if (el) el.focus();
  }
});
$('eMain').addEventListener('change', () => {
  work.mainLabel = $('eMain').value;
  saveWork();
  render();
});
$('eProj').addEventListener('input', () => {
  work.proj = $('eProj').value;
  saveWork();
});
$('eSec').addEventListener('change', render);
$('eApply').addEventListener('click', () => {
  if (!hasLessons()) {
    alert('이번 달 수업을 먼저 입력하세요.');
    return;
  }
  applyInternal();
  render();
});
// 내부 자료로 만든 표를 쓰는 중이면 비움
function dropInternalWb() {
  if (!srcInternal) return;
  wb = null;
  srcInternal = false;
  lastSig = '';
  singleText = '';
  loadedFname = '';
  $('sheet').innerHTML = '';
  excluded = new Set();
  linkedOff = new Set();
  forcedOn = new Set();
}
// ① 이번 달 일자만 비우기 (강사·학교·프로그램·시간·단가는 그대로) — 그 달 작업 상자의 [일자 초기화](12)
function eClearDates() {
  const { y, m } = ymParts(),
    L = curLessons();
  const n = L.filter(r => exactName(r.dates) || exactName(r.sDates)).length;
  if (!n) {
    alert('비울 일자가 없습니다.');
    return;
  }
  if (!confirm(`${y}년 ${m}월 수업 ${n}건의 일자를 비울까요?\n(강사·학교·프로그램·시간·단가는 그대로 둡니다)`)) return;
  L.forEach(r => {
    r.dates = '';
    r.sDates = '';
    r.stale = false;
  });
  saveWork();
  render();
  $('msg').textContent = `${y}년 ${m}월 수업 ${n}건의 일자를 비웠습니다. 일자를 새로 입력하세요.`;
}
// ② 수업 목록 전체 삭제 (강사 명부는 그대로) — 그 달 작업 상자의 [이 달 수업 삭제](12)
function eWipeLessons() {
  const { y, m } = ymParts(),
    cur = curLessons().length;
  const others = Object.keys(work.lessons).filter(k => k !== work.ym && work.lessons[k].length);
  if (!cur && !others.length) {
    alert('삭제할 수업이 없습니다.');
    return;
  }
  let all = false;
  if (cur) {
    if (!confirm(`${y}년 ${m}월 수업 목록 ${cur}건을 전부 삭제할까요?\n(강사 명부는 그대로 둡니다. 되돌릴 수 없습니다)`)) return;
  }
  if (others.length)
    all = confirm(
      `다른 달 수업도 있습니다: ${others.sort().join(', ')}\n\n[확인] 모든 달의 수업을 삭제\n[취소] ${cur ? `${m}월만 삭제` : '삭제하지 않음'}`
    );
  if (!cur && !all) return;
  if (all) work.lessons = {};
  else work.lessons[work.ym] = [];
  dropInternalWb();
  saveWork();
  render();
  $('msg').textContent = all
    ? '모든 달의 수업 목록을 삭제했습니다. (강사 명부는 그대로)'
    : `${y}년 ${m}월 수업 목록을 삭제했습니다. (강사 명부는 그대로)`;
}
// ③ 강사 명단 전체 삭제 (수업 목록은 그대로)
$('eWipeRos').addEventListener('click', () => {
  if (!work.roster.length) {
    alert('삭제할 강사 명단이 없습니다.');
    return;
  }
  if (
    !confirm(
      `강사 명단 ${work.roster.length}명을 전부 삭제할까요?\n(개인식별번호·계좌번호 등이 모두 지워집니다. 수업 목록은 그대로 둡니다)\n\n되돌릴 수 없습니다. 필요하면 먼저 [백업 파일 저장]을 하세요.`
    )
  )
    return;
  if (!confirm('정말 강사 명단을 전부 삭제합니다. 계속할까요?')) return;
  work.roster = [];
  saveWork();
  render();
  $('msg').textContent = '강사 명단을 전부 삭제했습니다. (수업 목록은 그대로)';
});

/* --- 지난달 복사: 같은 요일로 일자를 바꿔서 가져옴 --- */
// 고른 달(타임라인)의 수업을 지금 입력 중인 달로 복사: 수기 입력 수업이면 같은 요일로 일자까지, 처리 현황 기록(사용 현황표 등)이면 강사·프로그램·단가만
function copyMonthTo(src) {
  const [sy, sm] = src.split('-').map(Number),
    { y, m } = ymParts();
  const les = (work.lessons[src] || []).filter(lesHas);
  if (!les.length) {
    copySpecTo(src);
    return;
  }
  if (
    !confirm(
      `${sy}년 ${sm}월 수업 ${les.length}건을 ${y}년 ${m}월로 복사할까요?` +
        (curLessons().length ? `\n※ ${m}월에 이미 있는 수업 ${curLessons().length}건은 복사한 내용으로 바뀝니다.` : '')
    )
  )
    return;
  const nDays = new Date(y, m, 0).getDate();
  const conv = ds => {
    const wd = new Set(dateList(ds).map(d => new Date(sy, sm - 1, d).getDay()));
    const out = [];
    for (let d = 1; d <= nDays; d++) if (wd.has(new Date(y, m - 1, d).getDay())) out.push(d);
    return out.join(',');
  };
  work.lessons[work.ym] = les.map(L => ({ ...L, dates: conv(L.dates), sDates: exactName(L.sDates) ? conv(L.sDates) : '', stale: true }));
  saveWork();
  render();
  $('msg').textContent =
    `${sy}년 ${sm}월 수업 ${work.lessons[work.ym].length}건을 복사했습니다. 일자는 같은 요일로 ${m}월 달력에 맞춰 바꿨습니다 — 노란 칸을 눌러 공휴일·휴강을 확인하세요.`;
}
function tlSpecLines(sp) {
  // 처리 현황 명세 → 수업별 줄
  if (!sp) return [];
  if (sp.src === 'ledger')
    return (sp.rows || []).flatMap(r =>
      (r.lines || []).map(l => ({ name: r.name, role: l.role, school: '', prog: l.prog, unit: l.unit, hrs: l.hrs, amt: l.amt }))
    );
  return (sp.lines || []).slice();
}
