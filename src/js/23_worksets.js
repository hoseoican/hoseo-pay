/* =====================================================================
   수기 입력 기안: 수기 입력 자료(work = 명단·달별 수업·사업명)를 기안마다 따로
   IndexedDB 'workSets' = { cur, list:[{id, name, work, state}] } — 지금 기안의 work는 'workData'와 같은 것
   ===================================================================== */
var wsets = { cur: '', list: [] },
  wsRaw,
  wsReady = false,
  wsTimer = null;
const wsetNow = () => wsets.list.find(x => x.id === wsets.cur) || null;
const wsNewWork = (proj, roster) => ({
  ym: (work && work.ym) || prevYM(),
  mainLabel: (work && work.mainLabel) || '주강사',
  proj: proj || '',
  roster: roster || [],
  lessons: {}
});
const wsBizList = () => wsets.list.filter(x => (x.biz || 'nb') === biz); // 지금 사업 구분의 수기 기안
function wsetsPersist() {
  clearTimeout(wsTimer);
  poolRefreshSoon(); // 공용 강사 명단(13d)
  if (wsets.cur) {
    wsets.curBy = wsets.curBy || {};
    const it = wsetNow();
    if (it) wsets.curBy[it.biz || 'nb'] = it.id;
  }
  wsTimer = setTimeout(
    () => idb.set('workSets', { cur: wsets.cur, curBy: wsets.curBy || {}, list: wsets.list.map(({ sig, ...x }) => x) }).catch(e => console.error(e)),
    500
  );
}
function wsetsInit() {
  if (wsReady || !workLoaded || wsRaw === undefined) return;
  if (wsRaw && Array.isArray(wsRaw.list) && wsRaw.list.length) {
    wsets = { cur: wsRaw.cur, curBy: wsRaw.curBy || {}, list: wsRaw.list };
  } else {
    const id = 'w' + Date.now().toString(36);
    wsets = { cur: id, curBy: {}, list: [{ id, biz: 'nb', name: exactName(work.proj) || '수기 입력', work, state: null }] };
  }
  wsets.list.forEach(x => {
    if (!x.biz) x.biz = 'nb';
  }); // 예전 수기 기안은 초등돌봄·교육 것으로
  const curIt = wsetNow();
  if (curIt) {
    curIt.work = work;
    if (!wsets.curBy[curIt.biz]) wsets.curBy[curIt.biz] = curIt.id;
  } // 지금 기안 = workData(가장 최근 내용)
  if (!curIt || curIt.biz !== biz) {
    wsReady = true;
    wsetBizSwitch(true);
    draftBar();
    return;
  } // 시작 사업이 다르면 그 사업의 기안으로
  wsReady = true;
  wsetsPersist();
  draftBar();
}
function wsetSync() {
  if (!wsReady) return;
  const it = wsetNow();
  if (it) {
    it.work = work;
    wsetsPersist();
  }
}
// 사업 구분을 바꾸면 그 사업의 수기 기안(마지막에 보던 것)으로 work를 바꿈 — 없으면 빈 기안을 만듦
function wsetBizSwitch(quiet) {
  if (!wsReady) return;
  const cur = wsetNow();
  if (cur && cur.biz === biz) return;
  if (cur) {
    cur.work = work;
    wsets.curBy[cur.biz || 'nb'] = cur.id;
  }
  let it = wsets.list.find(x => x.id === wsets.curBy[biz] && x.biz === biz) || wsBizList()[0];
  if (!it) {
    it = { id: 'w' + Date.now().toString(36), biz, name: '수기 입력', work: wsNewWork(''), state: null, at: new Date().toISOString() };
    it.work.roster = [];
    it.work.lessons = {};
    wsets.list.push(it);
  }
  wsets.cur = it.id;
  selLes.clear();
  selRos.clear();
  work = it.work;
  if (!/^\d{4}-\d{2}$/.test(work.ym || '')) work.ym = prevYM();
  work.roster = work.roster || [];
  work.lessons = work.lessons || {};
  idb.set('workData', work).catch(() => {});
  wsetsPersist();
  if (srcInternal) {
    if (hasLessons()) {
      lastSig = '';
      applyInternal();
    } else {
      wb = null;
      srcInternal = false;
      lastSig = '';
      loadedFname = '';
      singleText = '';
      $('sheet').innerHTML = '';
    }
  }
  if (!quiet) draftBar();
}
var wsetEmptyPick = ''; // 내역 검토에서 고른, 수업이 하나도 없는 수기 기안 id (자료는 없어도 기안 이름은 보이게)
function wsetOpen(id, apply) {
  const it = wsets.list.find(x => x.id === id);
  if (!it) return;
  if (id === wsets.cur && !(apply && !srcInternal)) {
    draftBar();
    return;
  } // 이미 열린 기안
  wsetSync();
  wsets.cur = id;
  selLes.clear();
  selRos.clear(); // 다른 기안의 선택 행이 남지 않게
  work = it.work || wsNewWork(it.name);
  if (!/^\d{4}-\d{2}$/.test(work.ym || '')) work.ym = prevYM();
  work.roster = work.roster || [];
  work.lessons = work.lessons || {};
  it.work = work;
  idb.set('workData', work).catch(() => {});
  wsetsPersist();
  const msg = $('msg');
  let jumped = '';
  wsetEmptyPick = '';
  if (apply && !hasLessons()) {
    // 내역 검토에서 고른 수기 기안: 지금 달에 수업이 없으면 수업이 있는 마지막 달로
    const yms = Object.keys(work.lessons || {})
      .filter(k => (work.lessons[k] || []).some(lesHas))
      .sort();
    if (yms.length) {
      work.ym = yms[yms.length - 1];
      saveWork();
      jumped = work.ym;
    }
  }
  if (apply || srcInternal) {
    if (hasLessons()) {
      lastSig = '';
      applyInternal();
      const st = it.state || {};
      excluded = new Set(st.ex || []);
      linkedOff = new Set(st.lo || []);
      forcedOn = new Set(st.fo || []);
      noteMemo = st.note || {};
      if (st.titleUser) titleUser = st.titleUser;
      if (wb && (mode === 'info' || mode === 'days')) {
        const pk = pickSheet(mode);
        if (pk) $('sheet').value = pk;
        loadNote();
      }
    } else {
      // 수업이 하나도 없는 기안: 앞서 보던 자료(다른 기안의 엑셀·수기)는 내리고, 이 기안을 고른 상태로 둠(기안 상자·월별 띠에 이름이 보이게)
      if (srcInternal || (apply && wb)) {
        wb = null;
        srcInternal = false;
        lastSig = '';
        loadedFname = '';
        singleText = '';
        $('sheet').innerHTML = '';
      }
      if (apply) wsetEmptyPick = id;
    }
  }
  updateDropText();
  render();
  msg.style.color = '';
  msg.textContent =
    `수기 입력 기안 「${it.name}」을(를) 열었습니다` +
    (jumped ? ` — 수업이 있는 마지막 달 ${ymText(jumped)}로 열었습니다` : '') +
    (hasLessons() ? '' : ' — 이 기안에는 입력한 수업이 없습니다(「자료 등록 › 수기 입력」에서 입력, 처리 현황 기록이 있는 달은 위 월별 칸에서 확인)');
}
function wsetAdd() {
  if (!wsReady) return;
  const v = prompt('새 기안 이름 (예: 천안월봉, 겨울방학)');
  if (!v || !v.trim()) return;
  const name = v.trim(),
    cur = wsetNow();
  const copy =
    cur &&
    (cur.work.roster || []).length &&
    confirm(`지금 기안 「${cur.name}」의 강사 명단 ${cur.work.roster.length}명을 새 기안에 복사할까요?\n(수업은 비어 있는 상태로 시작합니다)`);
  const id = 'w' + Date.now().toString(36);
  wsets.list.push({
    id,
    biz,
    name,
    work: wsNewWork(name, copy ? JSON.parse(JSON.stringify(cur.work.roster)) : []),
    state: null,
    at: new Date().toISOString()
  });
  wsetOpen(id, false);
}
function wsetDelete(id, skipAsk) {
  const it = wsets.list.find(x => x.id === id);
  if (!it) return;
  const nR = (it.work.roster || []).length,
    nL = Object.values(it.work.lessons || {}).reduce((a, L) => a + (L || []).filter(lesHas).length, 0);
  if (
    !skipAsk &&
    !confirm(`수기 입력 기안 「${it.name}」을(를) 지울까요?\n강사 명단 ${nR}명과 수업 ${nL}건이 함께 지워집니다. (처리 현황의 기록은 그대로)`)
  )
    return;
  wsets.list = wsets.list.filter(x => x !== it);
  if (!wsBizList().length) {
    const nid = 'w' + Date.now().toString(36);
    const nw = wsNewWork('');
    nw.roster = [];
    wsets.list.push({ id: nid, biz, name: '수기 입력', work: nw, state: null });
  }
  if (wsets.cur === id) {
    wsets.cur = '';
    wsetOpen(wsBizList()[0].id, srcInternal);
  }
  wsetsPersist();
  render();
}

// 처리 현황의 기안 이름 → 수기 입력 기안으로 한꺼번에 추가 (이름 + 마지막 달 강사 이름만, 수업은 비어 있음)
async function histToManual() {
  if (!wsReady) {
    alert('수기 입력 자료를 아직 불러오는 중입니다. 잠시 뒤 다시 누르세요.');
    return;
  }
  const H = await histLoad(),
    info = new Map();
  Object.values(H.groups)
    .filter(g => g.biz === biz && g.part === 'lec')
    .forEach(g =>
      specList(g).forEach(([k, sp]) => {
        if (!k || k === '기타') return;
        const o = info.get(k) || { last: '', names: [] };
        if (g.ym >= o.last) {
          o.last = g.ym;
          o.names = [...new Set((sp.rows || []).map(r => r.name))];
        }
        info.set(k, o);
      })
    );
  const have = new Set(wsBizList().map(x => x.name));
  const list = [...info.entries()].filter(([k]) => !have.has(k)).sort((a, b) => b[1].last.localeCompare(a[1].last) || a[0].localeCompare(b[0], 'ko'));
  if (!list.length) {
    alert('수기 입력에 추가할 새 기안이 없습니다. (처리 현황의 기안이 이미 모두 수기 입력 기안에 있습니다)');
    return;
  }
  const d = dlgGet('tmDlg');
  d.innerHTML = `<h3>기안을 수기 입력에 추가</h3>
    <div class="tm-list">${list.map(([k, o]) => `<label><input type="checkbox" value="${eAttr(k)}" checked>${esc(k)}<small>${ymText(o.last)} · 강사 ${o.names.length}명</small></label>`).join('')}</div>
    <div class="tm-act"><label><input type="checkbox" id="tmNames" checked> 마지막 달 강사 이름 넣기</label><span style="flex:1"></span><button type="button" class="ghost" id="tmNo">닫기</button><button type="button" id="tmOk">추가</button></div>`;
  d.showModal();
  d.querySelector('#tmNo').onclick = () => d.close();
  d.querySelector('#tmOk').onclick = () => {
    const pick = [...d.querySelectorAll('.tm-list input:checked')].map(x => x.value),
      withNames = d.querySelector('#tmNames').checked;
    pick.forEach(k => {
      const id = 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      const roster = withNames ? info.get(k).names.map(n => ({ name: n, jumin: '', tel: '', bank: '', acct: '', addr: '' })) : [];
      wsets.list.push({ id, biz, name: k, work: wsNewWork(k, roster), state: null });
    });
    wsetsPersist();
    d.close();
    draftBar();
    showMsg(
      pick.length
        ? `수기 입력 기안 ${pick.length}개를 추가했습니다 (${pick.join(', ')}) — 「자료 등록 › 수기 입력」에서 기안을 골라 수업을 입력하세요.${withNames ? ' 강사 명단은 이름만 들어 있으니 개인식별번호·계좌를 채워 주세요.' : ''}`
        : '추가하지 않았습니다.'
    );
  };
}
idb
  .get('workSets')
  .then(v => {
    wsRaw = v || null;
    wsetsInit();
  })
  .catch(() => {
    wsRaw = null;
    wsetsInit();
  });

/* --- 내역 검토: 왼쪽 메뉴 하나 + 위쪽 단계 막대(인적사항 · 출강 내역 · 보험료 · 취득신고) --- */
var REVIEW = [
  ['info', '내역', '강사 인적사항'],
  ['days', '내역', '월별 출강 내역'],
  ['ins', '보험', '보험료 집계'],
  ['acq', '보험', '피보험자격 취득신고']
];
var REVIEW_KINDS = {
  info: ['통합 저장', '강사 인적사항'],
  days: ['통합 저장', '월별 출강 내역'],
  ins: ['통합 저장', '보험료 집계'],
  acq: ['통합 저장', '피보험자격 취득신고']
};
function isReview(m) {
  return ['info', 'days', 'ins', 'acq'].includes(m);
}
// 이 사업에서 하는 내역 검토 단계인가: 연수 · 강의 모양(00b)은 보험 공제가 없어 보험료 집계 · 취득신고를 하지 않음
function revOk(m) {
  return !(isTrain() && (m === 'ins' || m === 'acq'));
}
// 보던 화면이 이 사업에서 하지 않는 단계면 강사 인적사항으로(사업을 바꾸거나 수업 자료 모양을 바꾼 뒤)
function revFix() {
  if (!isReview(mode) || revOk(mode)) return;
  const r = document.querySelector('#modes input[value="info"]');
  if (r) {
    r.checked = true;
    r.dispatchEvent(new Event('change'));
  }
}
var lastReview = isReview(lsGet('lastReview')) ? lsGet('lastReview') : 'info';
// 자료 등록: 왼쪽 메뉴 하나 + 위쪽 단계 막대(지급신청서 등록 · 수기 입력)
var REG = [
  ['edit', '입력', '수기 입력'],
  ['ros', '명부', '강사 명부'],
  ['hwp', '등록', '지급신청서 등록']
];
var editView = lsGet('editView') === 'ros' ? 'ros' : 'les'; // 수기 입력 화면: les = 수업, ros = 강사 명부
function isReg(m) {
  return m === 'hwp' || m === 'edit';
}
var lastReg = isReg(lsGet('lastReg')) ? lsGet('lastReg') : 'edit';
// 지급 청구: 왼쪽 메뉴 하나 + 위쪽 단계 막대(대량청구 일괄등록 · 지급신청서(증빙) · 인력 등록), 강사료·자문료 모두
var PAY_STEPS = [
  ['pay', '청구', '대량청구 일괄등록'],
  ['app', '증빙', '지급신청서(증빙)'],
  ['reg', '등록', '인력 등록']
];
var PAY_KINDS = { pay: ['대량청구 일괄등록'], app: ['지급신청서(증빙)', '개인별 지급신청서(한글)'], reg: ['인력 등록'] };
function isPay(m) {
  return ['pay', 'app', 'reg'].includes(m);
}
var lastPay = isPay(lsGet('lastPay')) ? lsGet('lastPay') : 'pay';
function revFlow() {
  revFlowDraw();
  $('revFlow')
    .querySelectorAll('button')
    .forEach(b => (b.classList.contains('on') ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
}
function revFlowDraw() {
  const el = $('revFlow');
  if (!el || typeof REVIEW === 'undefined' || !REVIEW || printing) return; // 강사정보 계산 중(captureInfoRows)에는 건드리지 않음
  if (isPay(mode)) {
    // 이 기안(자문료는 자문료 기록)·이 달에 그 단계 파일을 저장했으면 「저장 12. 4.」
    el.hidden = false;
    let g = null,
      gk = '';
    try {
      if (HIST) {
        const part = histPart();
        gk = histGian(part);
        g = HIST.groups[histKey(biz, part, histYM())];
      }
    } catch (e) {}
    el.innerHTML = PAY_STEPS.map(([m, grp, name], i) => {
      const f = g && (g.files || []).filter(x => (x.gian || '') === gk && PAY_KINDS[m].includes(x.kind)).sort((a, b) => (a.at < b.at ? 1 : -1))[0];
      return `<button type="button" data-rev="${m}" class="${m === mode ? 'on' : ''}${f ? ' done' : ''}" title="${f ? eAttr(f.name + ' · ' + atText(f.at)) : ''}"><span class="fg">${grp}</span><span class="ft"><span class="fd">${i + 1}</span>${esc(name)}</span><span class="fs">${f ? '저장 ' + esc(mdText(f.at)) : ''}</span></button>`;
    }).join('');
    return;
  }
  if (isReg(mode)) {
    // 자문료는 수기 입력이 없어 막대를 숨김
    el.hidden = isFee();
    if (isFee()) return;
    let nA = 0,
      nL = 0;
    try {
      nA = curApps().filter(a => !a.fee).length;
    } catch (e) {}
    try {
      nL = curLessons().filter(lesHas).length;
    } catch (e) {}
    let nR = 0;
    try {
      nR = (work.roster || []).filter(r => hasName(r.name)).length;
    } catch (e) {}
    const fs = { hwp: nA ? `${aiswYM().m}월 신청서 ${nA}건` : '', edit: nL ? `수업 ${nL}건` : '', ros: nR ? `강사 ${nR}명` : '' };
    const onOf = m => (m === 'hwp' ? mode === 'hwp' : mode === 'edit' && (m === 'ros') === (editView === 'ros'));
    el.innerHTML = REG.filter(([m]) => bizWayOk(m))
      .map(
        ([m, grp, name], i) =>
          `<button type="button" data-rev="${m}" class="${onOf(m) ? 'on' : ''}${fs[m] ? ' done' : ''}"><span class="fg">${grp}</span><span class="ft"><span class="fd">${i + 1}</span>${esc(name)}</span><span class="fs">${esc(fs[m])}</span></button>`
      )
      .join('');
    return;
  }
  const show = isReview(mode) && !isFee();
  el.hidden = !show;
  if (!show) return;
  // 이 기안·이 달에 그 단계 파일을 저장했으면 표시 (기록을 이미 읽어 둔 때만)
  let g = null,
    gk = '';
  // 불러온 자료가 없거나(엑셀·수기·취합 파일 모두 없음) 기안 이름이 비어 있으면 표시하지 않음 — 기안 없이 저장한 예전 기록이 아무 자료도 없을 때 떠 보이던 문제
  const hasData = !!(wb || (typeof insFiles !== 'undefined' && insFiles.length));
  try {
    if (HIST && hasData) {
      gk = histGian('lec');
      const { y, m } = curYM();
      if (gk || insFiles.length) g = HIST.groups[histKey(biz, 'lec', `${y}-${pad2(m)}`)];
    }
  } catch (e) {}
  const skip = insSkipNow();
  el.innerHTML = REVIEW.filter(([m]) => revOk(m))
    .map(([m, grp, name], i) => {
      const f = g && g.files.filter(x => (x.gian || '') === gk && REVIEW_KINDS[m].includes(x.kind)).sort((a, b) => (a.at < b.at ? 1 : -1))[0];
      const na = skip && (m === 'ins' || m === 'acq'); // 보험료 제외 기안은 하지 않는 단계
      return `<button type="button" data-rev="${m}" class="${m === mode ? 'on' : ''}${f ? ' done' : ''}${na ? ' skip' : ''}"${na ? ' title="보험료 제외 기안 — 이 단계는 하지 않습니다"' : ''}><span class="fg">${grp}</span><span class="ft"><span class="fd">${i + 1}</span>${esc(name)}</span><span class="fs">${na ? '제외' : f ? '저장 ' + esc(mdText(f.at)) : ''}</span></button>`;
    })
    .join('');
}
$('revFlow').addEventListener('click', e => {
  const b = e.target.closest('[data-rev]');
  if (!b) return;
  let v = b.dataset.rev;
  if (v === 'edit' || v === 'ros') {
    // 수기 입력 / 강사 명부 = 같은 화면의 두 보기
    editView = v === 'ros' ? 'ros' : 'les';
    lsSet('editView', editView);
    if (mode === 'edit') {
      modeChrome('edit');
      render();
      return;
    }
    v = 'edit';
  }
  const r = document.querySelector(`#modes input[value="${v}"]`);
  if (r) {
    r.checked = true;
    r.dispatchEvent(new Event('change'));
  }
});
histLoad()
  .then(() => (insSkipNow() ? render() : revFlow())) // 보험료 제외 기안이면 금액을 다시 그림
  .catch(() => {});
