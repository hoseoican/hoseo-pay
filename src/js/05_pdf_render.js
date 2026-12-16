/* ---------- 여러 항목을 PDF 한 파일로 (인쇄 창의 「PDF로 저장」 사용) ---------- */
let pdfMode = false,
  pdfTitleKeep = '';
function exportPdf() {
  const wantInfo = $('allInfo').checked,
    wantDays = $('allDays').checked,
    wantIns = $('allIns').checked;
  if (!wantInfo && !wantDays && !wantIns && !$('allAcq').checked) {
    alert('저장할 항목을 하나 이상 선택하세요.');
    return;
  }
  titles[mode] = $('title').value;
  curTitle();
  const keep = { mode, sheet: $('sheet').value, title: $('title').value, note: $('note').value, q: appliedQ };
  const miss = [],
    secs = [];
  const grab = (m, label) => {
    if (!wb) {
      miss.push(`${label}: 엑셀 파일을 먼저 불러오세요`);
      return;
    }
    const p = pickSheet(m);
    if (!p) {
      miss.push(`${label}: 해당 시트를 찾지 못했습니다`);
      return;
    }
    mode = m;
    $('sheet').value = p;
    $('title').value = titles[m] ?? '';
    appliedQ = '';
    loadNote();
    printing = true;
    render();
    printing = false;
    if (!(m === 'info' ? lastInfo : lastDays)) {
      miss.push(`${label}: 표를 만들지 못했습니다`);
      return;
    }
    secs.push({ cls: 'land', label, html: $('paper').innerHTML });
  };
  try {
    if (wantInfo) grab('info', '강사정보');
    if (wantDays) grab('days', '월별 수업일수');
    if (wantIns) {
      const { groups } = getInsGroups();
      if (groups) {
        renderIns(groups);
        secs.push({ cls: 'land', label: '보험료 산출 양식', html: $('paper').innerHTML });
      } else miss.push('보험료 산출: 취합할 파일이나 「보험료 산출 양식」 시트가 없습니다');
    }
    if ($('allAcq').checked) {
      const a = buildAcq();
      if (a && a.rows.length) secs.push({ cls: 'land', label: '취득신고 자료', html: acqHtml(a) });
      else miss.push('취득신고: 「월별 수업 일수」 시트가 없습니다');
    }
  } finally {
    printing = false;
    mode = keep.mode;
    appliedQ = keep.q;
    if (wb) $('sheet').value = keep.sheet;
    $('title').value = keep.title;
    $('note').value = keep.note;
  }
  if (!secs.length) {
    render();
    alert('저장할 내용이 없습니다.\n' + miss.join('\n'));
    return;
  }

  // 모든 페이지 가로 (강사정보·수업일수·보험료)
  const mg = Math.max(0, parseFloat($('margin').value) || 0);
  pgStyle.textContent = `@page { size: A4 landscape; margin: ${mg}mm; } @page land { size: A4 landscape; margin: ${mg}mm; } @page port { size: A4 portrait; margin: ${mg}mm; }`;
  const paper = $('paper');
  paper.style.width = '';
  paper.innerHTML = secs.map(s => `<section class="pdfsec ${s.cls}">${s.html}</section>`).join('');
  pdfMode = true;
  pdfTitleKeep = document.title;
  document.title = cleanFname($('fname').value) || '강사료 증빙 통합'; // PDF 기본 파일명
  const msg = $('msg');
  msg.style.color = miss.length ? '#dc2626' : '';
  msg.textContent =
    `인쇄 창에서 [대상]을 「PDF로 저장」으로 고르고 [저장]을 누르세요 (파일명: ${document.title}.pdf) · 포함: ${secs.map(s => s.label).join(', ')}` +
    (miss.length ? ' · ※ 제외됨: ' + miss.join(' / ') : '');
  setTimeout(() => window.print(), 100);
}

async function exportAll() {
  if (typeof ExcelJS === 'undefined') {
    alert('엑셀 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인하세요.');
    return;
  }
  const wantInfo = $('allInfo').checked,
    wantDays = $('allDays').checked,
    wantIns = $('allIns').checked;
  if (!wantInfo && !wantDays && !wantIns && !$('allAcq').checked) {
    alert('저장할 항목을 하나 이상 선택하세요.');
    return;
  }

  // 현재 화면 상태 저장 (끝나면 되돌림)
  titles[mode] = $('title').value;
  curTitle();
  const keep = { mode, sheet: $('sheet').value, title: $('title').value, note: $('note').value, q: appliedQ };
  const miss = [];
  let info = null,
    days = null;

  const capture = (m, label) => {
    if (!wb) {
      miss.push(`${label}: 엑셀 파일을 먼저 불러오세요`);
      return null;
    }
    const p = pickSheet(m);
    if (!p) {
      miss.push(`${label}: 해당 시트를 찾지 못했습니다`);
      return null;
    }
    mode = m;
    $('sheet').value = p;
    $('title').value = titles[m] ?? '';
    appliedQ = '';
    loadNote();
    render();
    const res = m === 'info' ? lastInfo : lastDays;
    if (!res) miss.push(`${label}: 표를 만들지 못했습니다`);
    return res;
  };

  try {
    if (wantInfo) info = capture('info', '강사정보');
    if (wantDays) days = capture('days', '월별 수업일수');
  } finally {
    mode = keep.mode;
    appliedQ = keep.q;
    if (wb) $('sheet').value = keep.sheet;
    $('title').value = keep.title;
    $('note').value = keep.note;
    render();
  }

  let groups = null,
    insSrc = '';
  if (wantIns) {
    ({ groups, src: insSrc } = getInsGroups());
    if (!groups) miss.push('보험료 산출: 취합할 파일이나 「보험료 산출 양식」 시트가 없습니다');
  }

  let acq = null;
  if ($('allAcq').checked) {
    acq = buildAcq();
    if (!acq || !acq.rows.length) {
      acq = null;
      miss.push('취득신고: 「월별 수업 일수」 시트가 없습니다');
    }
  }
  if (!info && !days && !groups && !acq) {
    alert('저장할 내용이 없습니다.\n' + miss.join('\n'));
    return;
  }

  const wbx = new ExcelJS.Workbook();
  wbx.calcProperties.fullCalcOnLoad = true;
  const names = [];
  let saved = null;
  if (info) {
    fillInfoSheet(wbx, info);
    names.push('강사정보');
  }
  if (days) {
    fillDaysSheet(wbx, days);
    names.push('월별 수업일수');
  }
  let wsIns = null;
  if (groups) {
    wsIns = fillInsSheet(wbx, groups);
    names.push('보험료 산출 양식');
  }
  if (acq) {
    fillAcqSheet(wbx, acq);
    names.push('취득신고 자료');
  }
  saved = wsIns ? await saveWithGuide(wbx, wsIns, '강사료 증빙 통합') : await saveWb(wbx, '강사료 증빙 통합');

  const msg = $('msg');
  if (!saved) {
    savedMsg(null);
    return;
  }
  msg.style.color = miss.length ? '#dc2626' : '';
  msg.textContent =
    `「${saved}」(으)로 저장했습니다 · 시트: ${names.join(', ')}` +
    (insSrc ? ` (보험료: ${insSrc})` : '') +
    (miss.length ? ' · ※ 제외됨: ' + miss.join(' / ') : '');
}

const pgStyle = document.createElement('style');
document.head.appendChild(pgStyle);

const DEF = {
  '연번': 10,
  '강사명': 16,
  '연락처': 26,
  '주민번호': 28,
  '은행명': 18,
  '계좌번호': 34,
  '청구액(원)': 20,
  '취득신고(원)': 20,
  '검증': 12,
  '수업일수': 14,
  '주강사': 18,
  '보조강사': 20,
  '학교명': 45,
  '프로그램': 62,
  '일자': 22,
  '시간': 26,
  '금액': 18,
  '차수': 12,
  '일일차시': 12,
  '총액': 22,
  '총액(원)': 22
};

function render() {
  const paper = $('paper'),
    msg = $('msg');
  if ((mode === 'info' || mode === 'days') && document.activeElement !== $('title')) $('title').value = curTitle();
  draftTrack();
  draftBar();
  insSkipSync();
  revFlow();
  rvMonths();
  insXDraw();
  updCloseBtn();
  msg.style.color = '';
  lastDays = null;
  lastInfo = null;
  const mg = Math.max(0, parseFloat($('margin').value) || 0);
  const fsz = parseFloat($('fs').value) || 11;
  pgStyle.textContent = `@page { size: A4 landscape; margin: ${mg}mm; }`;
  paper.style.setProperty('--m', mg + 'mm');
  paper.style.setProperty('--fs', fsz + 'px');
  paper.style.width = '';
  updKindCounts();
  $('drop').hidden = (isFee() && mode !== 'hwp') || mode === 'stat'; // 자문료는 지급신청서로만 등록
  if (!isReview(mode)) rvRec = null;
  else if (rvRecOn()) return rvRecRender(); // 처리 현황 기록만 있는 달
  if (mode === 'stat') {
    renderStat();
    return;
  }
  if (mode === 'ins') {
    renderIns();
    insSkipNote();
    return;
  }
  if (mode === 'pay') {
    renderPay();
    return;
  }
  if (mode === 'edit') {
    renderEdit();
    return;
  }
  if (mode === 'acq') {
    renderAcq();
    insSkipNote();
    return;
  }
  if (mode === 'reg') {
    renderReg();
    return;
  }
  if (mode === 'app') {
    renderApp();
    return;
  }
  if (mode === 'hwp') {
    renderHwp();
    return;
  }
  renderSheet(paper, msg, mg, fsz);
}
// 강사 인적사항·월별 출강 내역 표 (불러온 엑셀·수기·신청서 자료의 시트를 그림)
function renderSheet(paper, msg, mg, fsz) {
  if (!wb) {
    paper.innerHTML = '';
    return;
  }

  const rows = sheetRows($('sheet').value);
  const hi = findHeader(rows, mode);
  if (hi < 0) {
    msg.textContent =
      mode === 'days'
        ? '이 시트에서 "연번 / 프로그램 / 일자" 머리글을 찾지 못했습니다. 다른 시트를 선택해 보세요.'
        : '이 시트에서 "연번 / 강사명" 머리글을 찾지 못했습니다. 다른 시트를 선택해 보세요.';
    paper.innerHTML = '';
    return;
  }
  const head = T(rows[hi]);

  let cols = [],
    keep = [];
  const data = []; // 일반 행
  let xgInfo = null, // 다른 기안 같은 강사 합산 결과(22b)
    xgDays = null; // 출강 내역에 끼운 다른 기안 수업(22b)
  const sumsInfo = []; // 강사정보 시트의 합계 행
  const dedList = []; // 차감 내역 (안내 문구용)
  let warn = '';
  // 수업일수: 주강사 / 보조강사 묶음별 열 위치와 합계
  const parts = [];
  let hasSub = false,
    subStart = -1,
    colHead = [];
  const calcSums = () =>
    parts.forEach(p => {
      p.cha = p.iCha >= 0 ? data.reduce((a, r) => a + toNum(r[p.iCha]), 0) : 0;
      p.amt = p.iAmt >= 0 ? data.reduce((a, r) => a + toNum(r[p.iAmt]), 0) : 0;
      p.tot = data.reduce((a, r) => a + toNum(r[p.iTot]), 0);
    });
  const fmtW = v => Number(v || 0).toLocaleString('ko-KR');

  if (mode === 'info') {
    let end = head.indexOf('서류제출');
    end = end >= 0 ? end : 11;
    const EXCLUDE = ['수업일', '서류제출'];
    for (let k = 0; k <= end; k++) if (!EXCLUDE.includes(head[k])) keep.push(k);
    cols = keep.map(k => head[k]);
    for (let i = hi + 1; i < rows.length; i++) {
      const r = rows[i],
        first = String(r[0]).trim();
      if (/^\d+$/.test(first)) {
        const a = keep.map(k => r[k]);
        a._k = i;
        data.push(a);
      } else if (first === '합계') sumsInfo.push(keep.map(k => r[k]));
      else if (data.length) break;
    }
    // 월별 수업일수에서 해제한 수업 → 청구액·취득신고 차감
    const ded = computeDed();
    const iNmI = cols.indexOf('강사명');
    const dedCols = cols.map((c, k) => (/청구액|취득신고/.test(c) ? k : -1)).filter(k => k >= 0);
    const iClaim = dedCols.find(k => /청구액/.test(cols[k])) ?? dedCols[0];
    data.forEach(r => {
      const d = ded.get(exactName(r[iNmI]));
      if (!d || !dedCols.length) return;
      r._orig = {};
      r._ded = d;
      dedCols.forEach(k => {
        const o = toNum(r[k]);
        r._orig[k] = o;
        r[k] = fmtW(Math.max(0, o - d));
      });
      r._zero = toNum(r[iClaim]) <= 0;
      dedList.push(`${exactName(r[iNmI])} ${fmtW(r._orig[iClaim])}→${r[iClaim]}${r._zero ? '(0원)' : ''}`);
    });
    if (dedList.length) warn = ''; // 차감했으면 시트 합계와 비교하지 않음
    // 「수업차수」/「수업일수」 열 → 월별 수업 일수에서 계산한 수업일수(서로 다른 날짜 수, 해제한 수업 제외)
    const iDayC = cols.findIndex(c => /^수업\s*(차수|일수)$/.test(c));
    if (iDayC >= 0) {
      const dm = dayCountMap();
      if (dm) {
        cols[iDayC] = '수업일수';
        data.forEach(r => {
          const st = dm.get(exactName(r[iNmI]));
          r[iDayC] = st ? String(st.size) : '0';
        });
      }
    }
    xgInfo = xgInfoApply(data, cols); // 다른 기안 같은 강사: 청구액·취득신고를 한 달 합산으로(22b, 지급까지)
  } else {
    // 주강사 묶음: 처음 ~ 첫 번째 '총액'
    const iTot1 = head.findIndex(c => c.startsWith('총액'));
    const mainEnd = iTot1 >= 0 ? iTot1 : 8;
    // 보조강사 묶음: 그 뒤의 '보조강사' ~ 다음 '총액'
    const iSub = head.findIndex((c, k) => k > mainEnd && c === '보조강사');
    const subEnd = iSub > 0 ? head.findIndex((c, k) => k > iSub && c.startsWith('총액')) : -1;

    const raw = [];
    let sheetSum = null;
    for (let i = hi + 1; i < rows.length; i++) {
      const r = rows[i],
        first = String(r[0]).trim();
      if (/^\d+$/.test(first)) {
        r._k = i;
        raw.push(r);
      } else if (first === '합계') {
        sheetSum = r;
        break;
      } else if (raw.length) break;
    }
    // 보조강사 열이 있고, 실제로 한 행이라도 값이 있을 때만 보조강사 표시
    const filled = v => {
      const s = String(v ?? '').trim();
      return s !== '' && s !== '-';
    };
    hasSub = subEnd > iSub && raw.some(r => filled(r[iSub]) || toNum(r[subEnd]) > 0);
    const end = hasSub ? subEnd : mainEnd;
    for (let k = 0; k <= end; k++) keep.push(k);
    // 일일차시(계산 열): 묶음마다 「시간」 뒤(없으면 「일자」 뒤)에 차수 ÷ 수업일수
    const hIn = (name, a, b) => {
      for (let k = a; k <= b; k++) if (head[k] === name) return k;
      return -1;
    };
    const virt = []; // { after: head 위치, iD: 일자, iC: 차수 }
    const addVirt = (a, b) => {
      const iD = hIn('일자', a, b),
        iC = hIn('차수', a, b),
        iTm = hIn('시간', a, b);
      const after = iTm >= 0 ? iTm : iD;
      if (iD >= 0 && iC >= 0 && after >= 0) virt.push({ after, iD, iC });
    };
    addVirt(0, mainEnd);
    if (hasSub) addVirt(iSub, subEnd);
    const dailyOf = (r, v) => {
      const n = dateList(r[v.iD]).length,
        c = toNum(r[v.iC]);
      if (!n || !c) return '';
      const d = c / n;
      return Number.isInteger(d) ? String(d) : String(Math.round(d * 10) / 10);
    };
    const pos = []; // head 위치 → 표 열 위치
    colHead = []; // 표 열 위치 → head 위치 (일일차시는 -1)
    cols = [];
    keep.forEach(k => {
      pos[k] = cols.length;
      colHead.push(k);
      cols.push(head[k] === '총액' ? '총액(원)' : head[k]); // 머리글 표시: 총액 → 총액(원)
      if (virt.some(v => v.after === k)) {
        cols.push('일일차시');
        colHead.push(-1);
      }
    });
    raw.forEach(r => {
      const a = [];
      keep.forEach(k => {
        a.push(r[k]);
        const v = virt.find(x => x.after === k);
        if (v) a.push(dailyOf(r, v));
      });
      a._k = r._k;
      data.push(a);
    });

    const findIn = (name, from, to) => {
      for (let k = from; k <= to; k++) if (cols[k] === name) return k;
      return -1;
    };
    const mainEndC = pos[mainEnd];
    parts.push({ label: '주강사', iName: mainNameIdx(cols), iAmt: findIn('금액', 0, mainEndC), iCha: findIn('차수', 0, mainEndC), iTot: mainEndC });
    if (hasSub) {
      subStart = pos[iSub];
      parts.push({
        label: '보조강사',
        iName: pos[iSub],
        iAmt: findIn('금액', pos[iSub], pos[subEnd]),
        iCha: findIn('차수', pos[iSub], pos[subEnd]),
        iTot: pos[subEnd]
      });
    }
    xgDays = xgDaysMerge(cols, parts, data); // 고른 다른 기안의 같은 강사 수업을 목록 안에(22b, 합계에 포함)
    // 합계는 표에 나오는 행을 직접 더해서 계산 (표와 항상 일치)
    calcSums();

    if (!hasSub) {
      // 기존 방식: 시트 합계 행의 마지막 두 값(차수 / 총액)과 비교
      const p0 = parts[0];
      if (sheetSum) {
        const vals = T(sheetSum).filter((c, k) => k > 0 && c !== '');
        if (vals.length >= 2) {
          const shCha = toNum(vals[vals.length - 2]),
            shTot = toNum(vals[vals.length - 1]);
          if ((p0.iCha >= 0 && shCha !== p0.cha) || shTot !== p0.tot)
            warn = ` ※ 시트의 합계(차수 ${shCha} / 총액 ${fmtW(shTot)})와 계산 값이 다릅니다. 확인하세요.`;
        }
      }
    } else {
      // 보조강사 포함: 합계 행의 같은 열 값 + 시트 오른쪽 요약(주강사/보조강사/합계)과 비교
      const bad = [];
      if (sheetSum)
        parts.forEach(p =>
          [
            ['차수', p.iCha, p.cha],
            ['총액', p.iTot, p.tot]
          ].forEach(([nm, c, v]) => {
            const k = c >= 0 ? colHead[c] : -1; // 표 열 → 시트 열
            if (k >= 0 && String(sheetSum[k] ?? '').trim() !== '' && toNum(sheetSum[k]) !== v)
              bad.push(`${p.label} ${nm} ${fmtW(toNum(sheetSum[k]))}`);
          })
        );
      const grand = parts[0].tot + parts[1].tot;
      [
        ['주강사', parts[0].tot],
        ['보조강사', parts[1].tot],
        ['합계', grand]
      ].forEach(([nm, v]) => {
        const k = head.findIndex((c, j) => j > subEnd && c === nm);
        if (k < 0) return;
        const r = raw.find(x => String(x[k] ?? '').trim() !== '');
        if (r && toNum(r[k]) !== v) bad.push(`오른쪽 ${nm} 합계 ${fmtW(toNum(r[k]))}`);
      });
      if (bad.length) warn = ` ※ 시트에 적힌 값(${bad.join(', ')})이 계산 값과 다릅니다. 확인하세요.`;
    }
    if (xgDays) warn = ''; // 다른 기안 수업을 넣었으면 시트 합계와 비교하지 않음
  }

  /* ---------- 이름 검색 필터 ---------- */
  const totalBefore = data.length;
  const keywords = (appliedQ || '')
    .split(/[,，、]/)
    .map(s => s.replace(/\s/g, ''))
    .filter(Boolean);
  const filtering = keywords.length > 0;
  if (filtering) {
    const nameIdx = cols.map((c, i) => (/^(강사명|주강사|보조강사)$/.test(c) ? i : -1)).filter(i => i >= 0);
    for (let i = data.length - 1; i >= 0; i--) {
      const hit = nameIdx.some(k => {
        const nm = String(data[i][k]).replace(/\s/g, '');
        return keywords.some(kw => nm.includes(kw));
      });
      if (!hit) data.splice(i, 1);
    }
    if (mode === 'info') {
      // 강사정보 합계는 아래에서 검색된 행만으로 다시 계산
    } else {
      calcSums(); // 검색된 행만으로 주강사·보조강사 합계 다시 계산
      warn = ''; // 검색 중에는 시트 합계 비교 경고 생략
    }
  }

  /* ---------- 체크박스 선택: 해제한 행은 인쇄·합계·저장에서 제외 ---------- */
  const isOn = r => (mode === 'info' ? infoOn($('sheet').value, r._k, r._zero) : !excluded.has(selKey() + r._k));
  const viewRows = data.slice(); // 화면에 보이는 행 (해제한 행 포함)
  const offCnt = viewRows.filter(r => !isOn(r)).length;
  if (offCnt) {
    for (let i = data.length - 1; i >= 0; i--) if (!isOn(data[i])) data.splice(i, 1);
    if (mode === 'days') calcSums(); // 선택한 행만으로 합계 다시 계산
    warn = ''; // 일부만 선택하면 시트 합계 비교 생략
  }

  /* ---------- 연번 다시 매기기: 인쇄·저장에 들어가는 행(선택·검색 후)만 1부터 차례로. 해제한 행은 빈칸 ---------- */
  {
    const iNo = cols.indexOf('연번');
    if (iNo >= 0) {
      const cp = (r, v) => {
        const c = r.slice();
        Object.keys(r).forEach(k => {
          if (!/^\d+$/.test(k)) c[k] = r[k];
        });
        c[iNo] = v;
        return c;
      };
      let n = 0;
      const map = new Map();
      data.forEach(r => {
        const o = String(r[iNo] ?? '').trim();
        map.set(r, o === '' ? r : cp(r, String(++n)));
      });
      viewRows.forEach((r, i) => {
        viewRows[i] = map.get(r) || (String(r[iNo] ?? '').trim() === '' ? r : cp(r, ''));
      });
      data.forEach((r, i) => {
        data[i] = map.get(r);
      });
    }
  }

  /* ---------- 강사정보 합계: 표에 나오는 행의 금액(원) 열을 직접 더함 ---------- */
  let infoTot = [];
  if (mode === 'info') {
    infoTot = cols.map((c, k) => (isAmtCol(c) ? { k, v: data.reduce((a, r) => a + toNum(r[k]), 0) } : null)).filter(Boolean);
    const sh = sumsInfo[0];
    if (!filtering && !offCnt && !dedList.length && !(xgInfo && xgInfo.n) && sh) {
      // 차감·다른 기안 합산이 있으면 시트 합계와 비교하지 않음
      const bad = infoTot.filter(t => String(sh[t.k] ?? '').trim() !== '' && toNum(sh[t.k]) !== t.v).map(t => `${cols[t.k]} ${fmtW(toNum(sh[t.k]))}`);
      if (bad.length) warn = ` ※ 시트의 합계(${bad.join(', ')})와 계산 값이 다릅니다. 확인하세요.`;
    }
  }
  const xgExtra = data.reduce((a, r) => a + (r._xg ? r._xg.tot - r._xg.own : 0), 0),
    infoLabel = `합계 (${data.length}명)${xgExtra ? ` · 다른 기안 ${fmtW(xgExtra)} 포함` : ''}`;

  const iJ = cols.indexOf('주민번호'),
    iA = cols.indexOf('계좌번호'),
    iT = cols.indexOf('연락처');
  const rawCell = (v, idx) => {
    v = String(v ?? '').trim();
    if (mode === 'info') {
      if (idx === iJ && $('mask').checked && v.length >= 7 && /^\d+$/.test(v)) return v.slice(0, 6) + '-' + v.slice(6, 7) + '******';
      if (idx === iJ && /^\d{13}$/.test(v)) return v.slice(0, 6) + '-' + v.slice(6);
      if (idx === iA && $('maskAcc').checked && v.length > 4) return v.slice(0, -4).replace(/\d/g, '*') + v.slice(-4);
      if (idx === iT && $('maskTel').checked && v.length > 4) return v.slice(0, -4).replace(/\d/g, '*') + v.slice(-4);
    }
    return v;
  };
  // 월별 수업일수: 칸이 좁으면 쉼표·물결(~) 뒤에서 줄바꿈 (잘리지 않게)
  const cell = (v, idx) => (mode === 'days' ? esc(rawCell(v, idx)).replace(/,/g, ',<wbr>').replace(/~/g, '~<wbr>') : esc(rawCell(v, idx)));

  const stampName = $('stampOn').checked ? $('stamps').value.trim() : '';
  const sw = parseFloat($('stampW').value) || 22;
  const tH = parseFloat($('titleH').value) || 12;
  const hH = parseFloat($('headH').value) || 8;
  const sH = parseFloat($('sumH').value) || 8;
  const NH = 7;
  const title = $('title').value.trim();
  const note = mode === 'days' ? $('note').value.trim() : '';
  const nSum = mode === 'days' ? (hasSub ? 2 : 1) : 1;
  // 고른 다른 기안에 같은 강사(22b, 지출증빙용): 인적사항은 그 줄 아래 합산 문구, 출강 내역은 합계 아래 덧붙임
  const xgNotes = mode === 'info' ? xgInfoNotes(data) : null,
    xgN = (xgNotes ? xgNotes.size : 0) + (xgDays ? 1 : 0);
  let rh = parseFloat($('rowH').value) || 10,
    rhView = rh;
  if ($('fitH').checked && (data.length || viewRows.length)) {
    const avail = 210 - 2 * mg - (title ? tH : 0) - (note ? NH : 0) - hH - nSum * sH - 1;
    const fitRh = cnt => Math.min(15, Math.max(4, Math.floor((avail / cnt) * 10) / 10));
    if (data.length) rh = fitRh(data.length + xgN); // 인쇄·저장: 선택한 행(+ 다른 기안 덧붙임)으로 한 페이지에 맞춤
    // 화면: 해제한 행도 함께 보이므로 보이는 행 수로 맞춤 (일부·전체 해제해도 칸 높이가 그대로) — 강사정보·월별 수업일수 공통
    rhView = printing ? rh : fitRh(Math.max(viewRows.length, data.length, 1) + xgN);
  }
  const isNum = i => mode === 'info' && isAmtCol(cols[i]);
  const n = cols.length + (stampName ? 1 : 0);

  // 열 너비 입력칸 (열 구성이 바뀔 때만 다시 만듦)
  const wbox = $('widths');
  const sig = mode + '|' + cols.join('|');
  if (wbox.dataset.sig !== sig) {
    wbox.dataset.sig = sig;
    wbox.innerHTML =
      '<b>열 너비(mm)</b>' +
      cols
        .map(
          (c, i) =>
            `<label>${subStart >= 0 && i > subStart ? '보조·' : ''}${esc(c)} <input type="text" data-col="${i}" class="small" value="${DEF[c] ?? 20}"></label>`
        )
        .join('') +
      '<label><input type="checkbox" id="fit" checked> 용지 너비에 맞춰 늘리기</label>';
    wbox.querySelectorAll('input').forEach(el => {
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });
  }
  const cw = cols.map((c, i) => {
    const el = wbox.querySelector(`input[data-col="${i}"]`);
    return Math.max(3, parseFloat(el.value) || DEF[c] || 20);
  });
  const total = cw.reduce((a, b) => a + b, 0) + (stampName ? sw : 0);
  const fit = $('fit').checked;
  // 열이 많아 용지 너비를 넘으면 비율대로 줄여서 한 장 너비에 맞춤
  // 화면에서는 왼쪽 체크박스 칸(7mm)과 굵은 테두리만큼 빼고 맞춤 (미리보기 칸 밖으로 나가지 않게)
  const availW = 297 - 2 * mg - (!printing ? 7 : 0) - 1;
  const shrink = fit && total > availW ? availW / total : 1;
  const cwS = cw.map(w => w * shrink),
    swS = sw * shrink;

  const stampTd = stampName ? '<td></td>' : '';
  const showChk = !printing;
  const chkBlank = showChk ? '<td class="chk"></td>' : '';
  const iNm = mode === 'info' ? cols.indexOf('강사명') : -1;
  const nmAttr = r => (iNm >= 0 ? ` data-n="${esc(r[iNm]).replace(/"/g, '&quot;')}"` : '');
  const chkTd = r =>
    r._xg
      ? chkBlank // 다른 기안 수업(늘 포함, 체크 없음)
      : showChk
        ? `<td class="chk"><input type="checkbox" class="rowchk" data-k="${r._k}"${nmAttr(r)}${r._zero ? ' data-z="1"' : ''}${isOn(r) ? ' checked' : ''} title="${r._zero ? '월별 출강 내역에서 모두 해제되어 0원 → 자동 제외. 직접 체크하면 0원으로 남깁니다' : '체크 해제하면 인쇄·저장에서 빠집니다'}"></td>`
        : '';
  const dedTd = (r, i) => (r._orig && i in r._orig ? ` ded" title="원래 ${fmtW(r._orig[i])}원 − 월별 출강 내역 해제분 ${fmtW(r._ded)}원` : '');
  const tdCls = i => [isNum(i) ? 'num' : '', i === subStart ? 'sub-start' : ''].filter(Boolean).join(' ');
  const dataHtml = (printing ? data : viewRows)
    .map(
      r =>
        `<tr${r._xg ? ` class="xg-in" title="${eAttr(`「${r._xg}」 수업 — 같은 강사 한 달 합산(합계에 포함)`)}"` : isOn(r) ? '' : ' class="off"'} style="height:${printing ? rh : rhView}mm">${chkTd(r)}${r.map((v, i) => `<td class="${tdCls(i)}${dedTd(r, i)}">${cell(v, i)}</td>`).join('')}${stampTd}</tr>` +
        (xgNotes && isOn(r) && xgNotes.has(r._k) ? xgInfoNoteHtml(xgNotes.get(r._k), n, chkBlank, printing ? rh : rhView) : '')
    )
    .join('');

  let sumHtml = '';
  if (mode === 'info') {
    const segs = sumSegments(
      infoTot.map(t => ({ k: t.k, text: fmtW(t.v) })),
      cols.length,
      infoLabel
    );
    sumHtml =
      `<tr class="sum" style="height:${sH}mm">${chkBlank}` +
      segs
        .map(
          s =>
            `<td${s.to > s.from ? ` colspan="${s.to - s.from + 1}"` : ''}${s.mark ? ' class="num"' : ''}>${esc(s.mark ? s.mark.text : s.text)}</td>`
        )
        .join('') +
      `${stampTd}</tr>`;
  } else {
    const marks = [];
    parts.forEach(p => {
      if (p.iCha > 0 && p.iCha < p.iTot) marks.push({ k: p.iCha, text: String(p.cha) });
      marks.push({ k: p.iTot, text: fmtW(p.tot) });
    });
    const segHtml = segs =>
      segs
        .map(
          s =>
            `<td${s.to > s.from ? ` colspan="${s.to - s.from + 1}"` : ''}${s.from === subStart ? ' class="sub-start"' : ''}>${esc(s.mark ? s.mark.text : s.text)}</td>`
        )
        .join('');
    sumHtml = `<tr class="sum" style="height:${sH}mm">${chkBlank}${segHtml(sumSegments(marks, cols.length, '합계'))}${stampTd}</tr>`;
    if (hasSub) {
      const last = cols.length - 1;
      sumHtml += `<tr class="sum grand" style="height:${sH}mm">${chkBlank}${segHtml([
        { from: 0, to: last - 1, text: '총 합계 (주강사 + 보조강사)' },
        { from: last, to: last, mark: { text: fmtW(parts[0].tot + parts[1].tot) } }
      ])}${stampTd}</tr>`;
    }
  }

  const thHtml = cols
    .map((c, i) => {
      const cls = [subStart >= 0 && i >= subStart ? 'sub' : '', i === subStart ? 'sub-start' : ''].filter(Boolean).join(' ');
      return `<th${cls ? ` class="${cls}"` : ''}>${c === '일일차시' ? '일일<br>차시' : esc(c)}</th>`;
    })
    .join('');

  paper.innerHTML = `
    <table class="data m-${mode}" style="width:${fit ? '100%' : total + 'mm'}">
      <colgroup>${showChk ? '<col style="width:7mm">' : ''}${cwS.map(w => `<col style="width:${w}mm">`).join('')}${stampName ? `<col style="width:${swS}mm">` : ''}</colgroup>
      <thead>
        ${title ? `<tr style="height:${tH}mm">${chkBlank}<td class="title" colspan="${n}">${esc(title)}</td></tr>` : ''}
        ${note ? `<tr style="height:${NH}mm">${chkBlank}<td class="note" colspan="${n}">${esc(note)}</td></tr>` : ''}
        <tr style="height:${hH}mm">${showChk ? `<th class="chk"><input type="checkbox" class="allchk"${offCnt ? '' : ' checked'} title="전체 선택 / 전체 해제"></th>` : ''}${thHtml}${stampName ? `<th>${esc(stampName)}</th>` : ''}</tr>
      </thead>
      <tbody>${dataHtml}${sumHtml}${xgDays ? xgDaysFootHtml(xgDays.foot, n, chkBlank, printing ? rh : rhView) : ''}</tbody>
    </table>`;
  const ac = paper.querySelector('input.allchk');
  if (ac) ac.indeterminate = offCnt > 0 && offCnt < viewRows.length;

  const filterMsg = filtering
    ? ` · "${keywords.join(', ')}" 검색: 전체 ${totalBefore}행 중 ${data.length}행` + (data.length === 0 ? ' (검색 결과 없음)' : '')
    : '';
  const dedMsg = dedList.length ? ` · 월별 출강 내역 해제분 차감: ${dedList.join(', ')}` : '';
  const selMsg = offCnt ? ` · ☑ 선택 ${data.length} / ${viewRows.length}행 (해제 ${offCnt}행은 인쇄·저장 제외)` : '';

  if (mode === 'days') {
    lastDays = {
      title,
      note,
      cols,
      data,
      cw,
      stampName,
      sw,
      rh,
      tH,
      hH,
      sH,
      NH,
      mg,
      fsz,
      parts: parts.map(p => ({ ...p })),
      hasSub,
      subStart,
      xg: xgDays
    };
    const p0 = parts[0];
    const sumMsg = hasSub
      ? `주강사 차수 ${p0.cha} / 총액 ${fmtW(p0.tot)}원 · 보조강사 차수 ${parts[1].cha} / 총액 ${fmtW(parts[1].tot)}원 · 총 합계 ${fmtW(p0.tot + parts[1].tot)}원`
      : `합계 차수 ${p0.cha} / 총액 ${fmtW(p0.tot)}원`;
    msg.textContent =
      `"${$('sheet').value}" 시트 · ${data.length}행 · ${sumMsg} · 데이터 행 높이 ${rh}mm${rh !== rhView ? `(인쇄 기준, 화면은 해제한 행 포함 ${rhView}mm)` : ''}` +
      filterMsg +
      selMsg +
      (xgDays ? ` · 다른 기안 같은 강사 수업 ${xgDays.n}건 포함` : '') +
      warn;
    if (warn) msg.style.color = '#dc2626';
  } else {
    lastInfo = {
      title,
      cols,
      cw,
      stampName,
      sw,
      rh,
      tH,
      hH,
      sH,
      mg,
      fsz,
      data: data.map(r => r.map((v, i) => rawCell(v, i))),
      tot: infoTot.map(t => ({ ...t })),
      sumLabel: infoLabel,
      raw: data.map(r => r.map(v => String(v ?? '').trim())), // 가리지 않은 원본 (대량청구 양식용)
      xg: xgNotes ? [...xgNotes.values()] : [],
      xgRows: data.map(r => r._xg || null) // 함께 지급(지급 파일·처리 현황 기록용)
    };
    const totMsg = infoTot.map(t => `${cols[t.k]} ${fmtW(t.v)}`).join(' / ');
    msg.textContent =
      `"${$('sheet').value}" 시트 · ${data.length}명 + 합계 행 (수업일·서류제출 열 제외)` +
      (totMsg ? ` · 합계 ${totMsg}` : '') +
      ` · 데이터 행 높이 ${rh}mm${rh !== rhView ? `(인쇄 기준, 화면은 해제한 행 포함 ${rhView}mm)` : ''}` +
      filterMsg +
      selMsg +
      dedMsg +
      linkMsg +
      (xgNotes ? ` · 다른 기안 같은 강사 ${xgNotes.size}명 한 달 합산` : '') +
      (xgInfo && xgInfo.blocked.length ? ` · ※ 합치지 않음: ${xgInfo.blocked.join(', ')}` : '') +
      warn +
      (stampName && rh < 8 ? ' · ※ 날인하기에 행이 좁습니다(8mm 이상 권장)' : '');
    if (warn) msg.style.color = '#dc2626';
  }
}
