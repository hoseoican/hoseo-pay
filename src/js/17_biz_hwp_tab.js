/* --- 사업 전환 --- */
// 자료 등록 화면이 이 사업에서 쓰지 않는 처리 방식이면(사업 관리 00b · 19f) 쓰는 방식으로
function bizWayFix() {
  if (!isReg(mode) || bizWayOk(mode)) return;
  const m = ['edit', 'hwp'].find(bizWayOk);
  const r = m && document.querySelector(`#modes input[value="${m}"]`);
  if (r) {
    r.checked = true;
    r.dispatchEvent(new Event('change'));
  }
}
function syncBizUI() {
  document.querySelectorAll('#bizSel label').forEach(l => {
    const r = l.querySelector('input');
    r.checked = r.value === biz;
    l.classList.toggle('on', r.checked);
  });
  showBizLogo();
}
function loadBizFields() {
  if (payInit) {
    $('payFmt').value = lsGet(bk('payFmt'), payFmtDef()) || payFmtDef();
    $('payFeeFmt').value = lsGet(bk('payFeeFmt'), payFeeFmtDef()) || payFeeFmtDef();
  }
  if (appInit) loadAppFields();
  $('allIns').checked = $('allAcq').checked = bizCfg().ins; // 보험료 공제를 안 하는 사업은 보험료·취득신고를 기본으로 빼 둠(다시 체크 가능)
}
function setBiz(b) {
  if (b === biz) return;
  const wasHwp = srcHwp;
  const wasDraft = draftOn();
  draftLastBy[biz] = wasDraft ? draftCur : ''; // 사업마다 마지막에 열던 엑셀 기안
  biz = b;
  lsSet('biz', biz);
  syncBizUI();
  loadBizFields();
  fixYm();
  dropAiswWb(); // 신청서 자료는 사업마다 따로이므로 다른 사업의 표는 비움
  if (wasDraft) {
    wb = null;
    lastSig = '';
    singleText = '';
    loadedFname = '';
    noteMemo = {};
    excluded = new Set();
    linkedOff = new Set();
    forcedOn = new Set();
    $('sheet').innerHTML = '';
    clearAutoFname();
  } // 기안(엑셀)은 사업 구분별
  wsetBizSwitch(true);
  gbOpen = false;
  const back = draftLastBy[b] && drafts.find(x => x.id === draftLastBy[b] && x.biz === b);
  if (back && !srcHwp) {
    draftCur = '';
    draftOpen(back.id);
    return;
  } // 돌아오면 그 사업에서 열던 엑셀 기안을 다시
  if (bizApp()) {
    if (curApps().length && (wasHwp || srcInternal || !wb)) applyAisw();
  } else {
    if (!wb && hwpUsable()) applyAisw();
    else maybeApplyInternal();
  }
  // 사업을 바꿔도 보던 화면은 그대로
  if (wb && (mode === 'info' || mode === 'days')) {
    const p = pickSheet(mode);
    if (p) $('sheet').value = p;
    loadNote();
  }
  bizWayFix();
  updateDropText();
  render();
  if (!wb && (mode === 'info' || mode === 'days')) {
    showMsg(bizApp() ? '「지급신청서 등록」 메뉴에 인건비 지급 신청서(.hwpx·.hwp)를 넣으세요.' : '강사료 엑셀 파일을 업로드하세요.');
  }
}
$('bizSel').addEventListener('change', e => {
  if (e.target.name === 'biz') setBiz(e.target.value);
}); // 사업 목록은 사업 설정표로 다시 그리므로(00b bizSelDraw) 한곳에서 받음

/* --- 「지급신청서 등록」 탭 화면 --- */
let hwList = [];
function aiswYearHtml() {
  const mine = bizApps().filter(a => !!a.fee === isFee());
  const years = [...new Set(mine.map(a => a.ym.slice(0, 4)))].sort().reverse();
  return years
    .map(y => {
      const apps = mine.filter(a => a.ym.startsWith(y + '-'));
      const months = [...new Set(apps.map(a => +a.ym.slice(5)))].sort((a, b) => a - b);
      const people = aiswPersons(apps);
      const sumM = (list, m) => list.filter(a => +a.ym.slice(5) === m).reduce((s, a) => s + a.amt, 0);
      const cell = v => `<td class="num">${v ? fmtN(v) : ''}</td>`;
      return `<h3 class="payh">${y}년 ${bizName()} 연간 ${isFee() ? '자문료' : '강사료'} 지급 내역 (저장된 신청서 기준 · ${people.length}명 · 신청서 ${apps.length}건)</h3>
      <div class="payscroll"><table class="data m-payres"><thead><tr><th>번호</th><th>성명</th><th>생년월일</th>${months.map(m => `<th>${m}월</th>`).join('')}<th>합계</th><th>신청서</th></tr></thead>
      <tbody>${people.map((p, i) => `<tr><td class="c">${i + 1}</td><td>${esc(p.name)}</td><td class="c">${esc(p.jumin.slice(0, 6))}</td>${months.map(m => cell(sumM(p.apps, m))).join('')}<td class="num"><b>${fmtN(p.tot)}</b></td><td class="c">${p.apps.length}건</td></tr>`).join('')}
      <tr class="sum"><td class="c" colspan="3">합계</td>${months.map(m => `<td class="num">${fmtN(sumM(apps, m))}</td>`).join('')}<td class="num">${fmtN(apps.reduce((s, a) => s + a.amt, 0))}</td><td class="c">${apps.length}건</td></tr></tbody></table></div>`;
    })
    .join('');
}
function renderHwp() {
  const paper = $('paper'),
    msg = $('msg');
  paper.style.width = 'calc(100% - 32px)';
  const months = [...new Set(bizApps().map(a => a.ym))].sort().reverse();
  $('hwYm').innerHTML = months.length
    ? months
        .map(
          k =>
            `<option value="${k}"${k === aisw.ym ? ' selected' : ''}>${+k.slice(0, 4)}년 ${+k.slice(5)}월 (${bizApps().filter(a => a.ym === k).length}건)</option>`
        )
        .join('')
    : '<option value="">(저장된 신청서 없음)</option>';
  const apps = kindApps(),
    fee = isFee(),
    KN = fee ? '자문료' : '강사료';
  $('hwApply').style.display = !fee && wb && !srcHwp && apps.length ? '' : 'none';
  const flash = hwpFlash;
  hwpFlash = '';
  msg.style.color = /※/.test(flash) ? '#dc2626' : '';
  if (!apps.length) {
    paper.innerHTML = aiswYearHtml() + cvTableHtml();
    msg.textContent = flash || (aiswLoaded ? `[${bizName()}] 이 달에 등록된 ${KN} 지급신청서가 없습니다.` : '저장된 자료를 불러오는 중…');
    return;
  }
  const people = aiswPersons(apps),
    mask = $('hwMask').checked;
  const mj = j => showJumin(j, mask);
  const ma = v => (mask && v.length > 4 ? v.slice(0, -4).replace(/\d/g, '*') + v.slice(-4) : v);
  hwList = [];
  let nBad = 0;
  const body = people
    .map(p =>
      p.apps
        .map((a, k) => {
          const notes = [...a.notes, ...(k === 0 ? p.notes : [])];
          if (notes.length) nBad++;
          hwList.push(a);
          return `<tr><td class="c">${hwList.length}</td><td>${esc(p.name)}${p.key !== p.name ? ' <span class="fix">(동명이인)</span>' : ''}</td><td class="c${p.jumin.length !== 13 ? ' bad' : ''}">${esc(mj(a.jumin))}</td>
      <td class="c">${a.fee ? `<b style="color:#89171A">${esc(a.role)}</b>` : a.role}</td><td>${esc(a.org)}</td><td>${esc(a.place)}</td><td>${esc(a.program)}</td><td>${esc(a.when)}</td><td>${esc(a.basisText)}</td>
      <td class="num"><b>${fmtN(a.amt)}</b></td><td>${esc(a.bank)} ${esc(ma(a.acct))}</td><td${notes.length ? ' class="bad"' : ''}>${notes.length ? '※ ' + esc(notes.join(', ')) : '정상'}</td>
      <td class="l" title="${qattr(a.fname)}" style="font-size:11px;color:#64748b">${esc(a.fname)}</td>
      <td class="c"><button type="button" data-hw="del" data-i="${hwList.length - 1}" style="padding:2px 7px;font-size:12px;background:#dc2626">삭제</button></td></tr>`;
        })
        .join('')
    )
    .join('');
  const tot = apps.reduce((s, a) => s + a.amt, 0),
    nM = apps.filter(a => !a.fee && a.role !== '보조강사').length,
    nS = apps.filter(a => !a.fee && /보조/.test(a.role)).length;
  const { y, m } = aiswYM();
  paper.innerHTML =
    `<h3 class="eh">${bizName()} · ${y}년 ${m}월 ${KN} 지급 신청서 (${apps.length}건 · ${people.length}명)</h3>
    <div class="payscroll"><table class="data m-pay" style="min-width:1500px">
    <colgroup><col style="width:3%"><col style="width:6%"><col style="width:8%"><col style="width:5%"><col style="width:8%"><col style="width:8%"><col style="width:13%"><col style="width:11%"><col style="width:13%"><col style="width:6%"><col style="width:11%"><col style="width:10%"><col style="width:8%"><col style="width:4%"></colgroup>
    <thead><tr><th>번호</th><th>성명</th><th>주민등록번호</th><th>구분</th><th>소속</th><th>장소</th><th>프로그램</th><th>일시</th><th>산출근거</th><th>금액(원)</th><th>은행 · 계좌번호</th><th>확인</th><th>파일</th><th></th></tr></thead>
    <tbody>${body}<tr class="sum"><td class="c" colspan="9">합계 (${apps.length}건 · ${people.length}명)</td><td class="num">${fmtN(tot)}</td><td colspan="4"></td></tr></tbody></table></div>` +
    aiswYearHtml() +
    cvTableHtml();
  if (!flash && nBad) msg.style.color = '#dc2626';
  msg.textContent =
    (flash ? flash + ' · ' : '') +
    `${y}년 ${m}월 · ${KN} 신청서 ${apps.length}건${fee ? '' : `(주강사 ${nM} · 보조강사 ${nS})`} · ${people.length}명 · 합계 ${fmtN(tot)}원` +
    (nBad ? ` · ※ 확인 필요 ${nBad}건 (표의 「확인」 칸 — 신청서를 고쳐 다시 넣으면 바뀝니다)` : '') +
    (!fee && wb && !srcHwp ? ' · ※ 업로드한 엑셀 자료 적용 중 — 이 자료를 쓰려면 [신청서 자료 적용]' : '');
}
$('hwAdd').addEventListener('click', () => $('file').click());
$('hwApply').addEventListener('click', () => {
  if (curApps().length) {
    applyAisw();
    render();
  }
});
$('hwMask').addEventListener('change', render);
$('hwYm').addEventListener('change', () => {
  if (!$('hwYm').value) return;
  aisw.ym = $('hwYm').value;
  saveAisw();
  refreshAisw();
  updateDropText();
  render();
});
$('hwWipeM').addEventListener('click', () => {
  const { y, m } = aiswYM(),
    n = kindApps().length,
    fee = isFee();
  if (!n) {
    alert('삭제할 신청서가 없습니다.');
    return;
  }
  if (
    !confirm(
      `${y}년 ${m}월 ${fee ? '자문료' : '강사료'} 신청서 ${n}건을 전부 삭제할까요?\n(이 브라우저에 저장된 자료만 지워집니다. 한글 파일은 그대로입니다)`
    )
  )
    return;
  aisw.apps = aisw.apps.filter(a => !(appBiz(a) === biz && a.ym === aisw.ym && !!a.fee === fee));
  fixYm();
  saveAisw();
  refreshAisw();
  updateDropText();
  render();
});
$('hwWipeAll').addEventListener('click', () => {
  const fee = isFee(),
    n = bizApps().filter(a => !!a.fee === fee).length,
    nm = bizName() + (fee ? ' 자문료' : ' 강사료');
  if (!n) {
    alert('삭제할 신청서가 없습니다.');
    return;
  }
  if (
    !confirm(
      `${nm}의 모든 달 신청서 ${n}건을 전부 삭제할까요?\n(다른 사업의 신청서는 그대로입니다) 연간 지급 내역도 함께 사라집니다. 되돌릴 수 없습니다.`
    )
  )
    return;
  aisw.apps = aisw.apps.filter(a => !(appBiz(a) === biz && !!a.fee === fee));
  fixYm();
  saveAisw();
  refreshAisw();
  updateDropText();
  render();
});
onPaper('click', 'button[data-hw="del"]', 'hwp', b => {
  const a = hwList[+b.dataset.i];
  if (!a || !confirm(`${a.name} 강사의 신청서(${a.program} · ${a.role} · ${fmtN(a.amt)}원)를 삭제할까요?`)) return;
  aisw.apps = aisw.apps.filter(x => x !== a);
  saveAisw();
  refreshAisw();
  updateDropText();
  render();
});
// 시작할 때: 지난번에 쓰던 사업과 저장해 둔 신청서 자료
biz = bizOk(lsGet('biz', 'nb')) ? lsGet('biz', 'nb') : 'nb';
bizSelDraw();
syncBizUI();
if (!bizCfg().ins) {
  $('allIns').checked = false;
  $('allAcq').checked = false;
}
if (LK.wrapped && !LK.key) setTimeout(dbStart); // 잠긴 PC(07a), 모든 파일을 읽은 뒤: 저장 자료가 로그인 뒤에 열리므로 로그인 화면부터
idb
  .get('aiswData')
  .then(v => {
    if (v && Array.isArray(v.apps)) aisw = { ym: '', cv: {}, ...v };
    fixYm();
    aiswLoaded = true;
    const dActive = draftsLoaded && draftNow() && draftNow().biz === biz;
    if (hwpUsable() && !wb && !dActive) {
      hwpAutoStart = true;
      applyAisw();
      updateDropText();
      const p = pickSheet(mode);
      if (p && (mode === 'info' || mode === 'days')) $('sheet').value = p;
      loadNote();
      render();
    } else if (mode === 'hwp') render();
    dbStart();
  })
  .catch(() => {
    aiswLoaded = true;
    dbStart();
  });

/* ---------- 강사 이력 정보: 처음 낸 신청서의 이력서 쪽을 읽어 주민번호별로 기억 → 한글 신청서 만들 때 채움 ---------- */
const CV_LABELS = {
  '성별': 'sex',
  '생년월일': 'birth',
  '소속기관': 'org2',
  '직위/직책': 'position',
  '직위직책': 'position',
  '직위': 'position',
  '전공(세부전공)': 'major',
  '전공': 'major',
  '직장전화': 'wtel',
  '휴대폰': 'mobile',
  '핸드폰': 'mobile'
};
const CV_STOP = /^(통장사본|신분증사본|개인정보|일반경력|근무기간|학력사항|\*)/;
// 칸 목록 → { position, major, wtel, edu: [[기간, 학교명, 전공, 세부전공, 학위]…], career: [[근무기간, 기관명, 직위(주요업무)]…] }
function hwParseCv(cells) {
  const N = cells.map(hwNorm),
    cv = { edu: [], career: [] };
  const iCv = N.findIndex((t, i) => t === '성별' || t === '생년월일'); // 이력서 표가 시작되는 곳 근처부터
  if (iCv < 0) return null;
  for (let i = Math.max(0, iCv - 3); i < cells.length - 1; i++) {
    const k = CV_LABELS[N[i]];
    if (k && !(k in cv) && !CV_LABELS[N[i + 1]] && !CV_STOP.test(N[i + 1])) {
      cv[k] = hwOne(cells[i + 1]);
      i++;
    }
    if (N[i] === '학력사항' || N[i] === '일반경력') break;
  }
  const grid = (head, cols, dst) => {
    const h = N.indexOf(head);
    if (h < 0) return;
    for (let r = h + cols; r + cols <= cells.length; r += cols) {
      const row = cells.slice(r, r + cols).map(hwOne);
      if (row.some((c, q) => CV_STOP.test(N[r + q]) || c.length > 60)) break;
      if (row.some(Boolean)) dst.push(row);
    }
  };
  grid('기간(년,월)', 5, cv.edu);
  grid('근무기간', 3, cv.career);
  return cv;
}
const cvHasData = cv => !!cv && !!(cv.position || cv.major || cv.wtel || (cv.edu && cv.edu.length) || (cv.career && cv.career.length));
let cvEditKey = null; // 고치는 중인 사람(주민번호) / '' = 새로 추가
function cvTableHtml() {
  const cvs = aisw.cv || {},
    keys = Object.keys(cvs).sort((a, b) => String(cvs[a].name).localeCompare(String(cvs[b].name), 'ko'));
  const mask = $('hwMask').checked;
  const mj = j => showJumin(j, mask);
  const lines = rows => (rows || []).map(r => r.join(' | ')).join('\n');
  const editor = (k, c) => `<tr><td colspan="9" style="background:#FFFBEB">
    <div class="row" style="gap:8px;flex-wrap:wrap">
      ${k === '' ? `<label>성명 <input id="cvName" style="width:90px"></label><label>개인식별번호 <input id="cvJumin" style="width:140px" placeholder="000000-0000000"></label>` : `<b>${esc(c.name)}</b>`}
      <label>직위/직책 <input id="cvPos" value="${qattr(c.position || '')}" style="width:140px"></label>
      <label>전공(세부전공) <input id="cvMajor" value="${qattr(c.major || '')}" style="width:160px"></label>
      <label>직장전화 <input id="cvWtel" value="${qattr(c.wtel || '')}" style="width:120px"></label>
    </div>
    <div class="row" style="gap:12px;align-items:flex-start;margin-top:6px">
      <label style="flex:1">학력 (줄마다: 기간 | 학교명 | 전공 | 세부전공 | 학위)<br><textarea id="cvEdu" rows="3" style="width:100%">${esc(lines(c.edu))}</textarea></label>
      <label style="flex:1">경력 (줄마다: 근무기간 | 기관명 | 직위(주요업무))<br><textarea id="cvCar" rows="6" style="width:100%">${esc(lines(c.career))}</textarea></label>
    </div>
    <div class="row" style="margin-top:6px"><button type="button" data-cv="save">저장</button><button type="button" class="ghost" data-cv="cancel">취소</button></div></td></tr>`;
  const body = keys
    .map(k => {
      const c = cvs[k];
      const row = `<tr><td>${esc(c.name)}</td><td class="c">${esc(mj(k))}</td><td>${esc(c.position || '')}</td><td>${esc(c.major || '')}</td>
      <td style="font-size:12px">${(c.edu || []).map(r => esc(r.filter(Boolean).join(' · '))).join('<br>')}</td>
      <td style="font-size:12px">${(c.career || []).map(r => esc(r.filter(Boolean).join(' · '))).join('<br>')}</td>
      <td style="font-size:11px;color:#64748b">${esc(c.from || '직접 입력')}${c.at ? '<br>' + esc(c.at) : ''}</td>
      <td class="c"><button type="button" data-cv="edit" data-k="${qattr(k)}" style="padding:2px 7px;font-size:12px">고치기</button></td>
      <td class="c"><button type="button" data-cv="del" data-k="${qattr(k)}" style="padding:2px 7px;font-size:12px;background:#dc2626">삭제</button></td></tr>`;
      return row + (cvEditKey === k ? editor(k, c) : '');
    })
    .join('');
  return `<h3 class="payh">강사 이력 관리 (${keys.length}명)</h3>
    <div style="margin:0 0 6px"><span class="hint tip" tabindex="0"><i class="ti">i</i><span class="tipbody">강사가 이력서까지 작성해 낸 신청서(.hwp·.hwpx)를 넣으면 자동으로 읽어 개인식별번호별로 기억합니다(새로 낸 이력서가 있으면 바뀜). 여기서 고치거나 직접 추가할 수 있습니다.</span></span>
      <button type="button" class="ghost" data-cv="add" style="padding:2px 8px;font-size:12px">이력 추가</button>
      ${keys.length ? '<button type="button" data-cv="wipe" style="padding:2px 8px;font-size:12px;background:#dc2626">이력 전체 삭제</button>' : ''}</div>
    <div class="payscroll"><table class="data m-pay" style="min-width:1100px"><colgroup><col style="width:7%"><col style="width:10%"><col style="width:8%"><col style="width:9%"><col style="width:19%"><col style="width:31%"><col style="width:8%"><col style="width:4%"><col style="width:4%"></colgroup><thead><tr><th>성명</th><th>개인식별번호</th><th>직위/직책</th><th>전공</th><th>학력</th><th>경력</th><th>받은 파일</th><th></th><th></th></tr></thead>
    <tbody>${cvEditKey === '' ? editor('', {}) : ''}${body || (cvEditKey === '' ? '' : '<tr><td colspan="9" class="c" style="color:#64748b">아직 저장된 이력 정보가 없습니다</td></tr>')}</tbody></table></div>`;
}
onPaper('click', 'button[data-cv]', 'hwp', b => {
  const act = b.dataset.cv,
    k = b.dataset.k;
  aisw.cv = aisw.cv || {};
  if (act === 'edit') cvEditKey = k;
  else if (act === 'add') cvEditKey = '';
  else if (act === 'cancel') cvEditKey = null;
  else if (act === 'del') {
    if (!confirm(`${aisw.cv[k].name} 강사의 이력 정보를 삭제할까요?`)) return;
    delete aisw.cv[k];
    saveAisw();
  } else if (act === 'wipe') {
    if (!confirm('저장된 강사 이력 정보를 모두 삭제할까요? 되돌릴 수 없습니다.')) return;
    aisw.cv = {};
    saveAisw();
  } else if (act === 'save') {
    const rows = (id, n) =>
      $(id)
        .value.split('\n')
        .map(l => l.split('|').map(x => x.trim()))
        .filter(r => r.some(Boolean))
        .map(r => [...r, ...Array(n).fill('')].slice(0, n));
    let key = cvEditKey,
      name;
    if (key === '') {
      name = exactName($('cvName').value);
      key = jkey($('cvJumin').value);
      if (!name || key.length !== 13) {
        alert('성명과 개인식별번호(13자리)를 넣어 주세요.');
        return;
      }
    } else name = aisw.cv[key].name;
    const old = aisw.cv[key] || {};
    aisw.cv[key] = {
      ...old,
      name,
      position: $('cvPos').value.trim(),
      major: $('cvMajor').value.trim(),
      wtel: $('cvWtel').value.trim(),
      edu: rows('cvEdu', 5),
      career: rows('cvCar', 3),
      from: old.from || '직접 입력',
      at: new Date().toLocaleDateString('ko-KR')
    };
    cvEditKey = null;
    saveAisw();
  }
  render();
});
