/* =====================================================================
   내역 검토 월별 띠(rv…): 지금 기안의 학년도 12달 · 달을 누르면 그 달 내역으로(rvGo) · 처리 현황 기록만 있는 달(rvRec…)
   ===================================================================== */
/* --- 내역 검토 월별: 지금 기안의 학년도 12달 띠. 달을 누르면 아래 4개 탭이 그 달 내역으로 ---
   수기 기안 = 그 달 수업(work.ym), 엑셀 기안 = 같은 이름으로 불러온 그 달 파일(파일 이름의 ○월), 기록만 있는 달 = 처리 현황 그 달 */
// 화면 상태: yearOff 보는 학년도(0 = 지금 달의 학년도, ±1씩 옮김) · rec 처리 현황 기록만 있는 달을 보는 중이면 그 기록(아래 설명)
const RV = { yearOff: 0, rec: null };
function rvMonthOfDraft(d) {
  const m = /(\d{1,2})\s*월/.exec(d.fname || '');
  return m ? +m[1] : 0;
}
function rvData(name, k) {
  const w = typeof wsReady !== 'undefined' && wsReady ? wsBizList().find(x => x.name === name) : null;
  const W = w ? (w.id === wsets.cur ? work : w.work) : null;
  const les = W ? (W.lessons[k] || []).filter(lesHas) : [];
  const M = +k.slice(5),
    ex =
      drafts.filter(d => d.biz === biz && d.name === name && rvMonthOfDraft(d) === M).sort((a, b) => (b.at || '').localeCompare(a.at || ''))[0] ||
      null;
  let sp = null;
  try {
    const g = HIST && HIST.groups[histKey(biz, 'lec', k)];
    sp = g && g.specs ? g.specs[name] || null : null;
  } catch (e) {}
  return { w, les, ex, sp };
}
function rvMonths() {
  try {
    rvDraw();
  } catch (e) {
    const el = $('rvMonths');
    if (el) el.hidden = true;
  }
} // 처음 불러오는 중(아직 정의 전)에는 숨김
function rvDraw() {
  const el = $('rvMonths');
  if (!el) return;
  const name = typeof gianCurName === 'function' ? gianCurName() : '';
  const show = isReview(mode) && !isFee() && !printing && !!name && (draftOn() || srcInternal || (!!wsetEmptyPick && !wb));
  el.hidden = !show;
  if (!show) {
    el.innerHTML = '';
    return;
  }
  const { y, m } = curYM(),
    cur = rvRecOn() ? RV.rec.ym : `${y}-${pad2(m)}`,
    today = todayYm();
  const base = syOf(cur) + (RV.yearOff || 0),
    months = syMonths(base);
  const cellOf = k => {
    const { les, ex, sp } = rvData(name, k),
      kind = tlKind(k, today),
      has = !!(les.length || ex || sp);
    const big = les.length ? `수업 ${les.length}건` : ex ? '엑셀 파일' : sp ? `${fmtN(sumOf(sp.rows || [], r => r.amt))}원` : '',
      sub = sp ? specPayTxt(sp) : les.length ? `<span>${fmtN(lesTot(les))}원</span>` : ex ? `<span>${esc(ex.fname)}</span>` : '';
    return {
      k,
      kind,
      cur: k === cur,
      has,
      mini: les.length ? `${les.length}건` : ex ? '엑셀' : '기록',
      big,
      sub,
      cls: !les.length && ex ? ' rv-file' : '',
      title: `${ymText(k)} · ${k === cur ? '검토 중' : tlKindTxt[kind]}${has ? ` · ${big} — 누르면 이 달 내역` : ' · 자료 없음 — 누르면 수기 입력에서 그 달 수업을 넣습니다'}`
    };
  };
  const per = gianPeriod(name),
    vis = months.filter(k => {
      if (k === cur || perIn(per, k)) return true;
      const r = rvData(name, k);
      return r.les.length || r.ex || r.sp;
    });
  el.innerHTML = tlStrip({
    name,
    base,
    cells: vis.map(cellOf),
    none: `${base}학년도는 운영 기간(${perTxt(per)}) 밖입니다`,
    attrs: { m: 'data-rvm', y: 'data-rvy', per: 'data-rvper' }
  });
  tlCenter(el);
}
/* --- 처리 현황 기록만 있는 달: 내역 검토에 머물며 보여 줌 ---
   RV.rec = { key(사업|기안), name, ym }. 보험료 집계는 기록의 청구액으로 계산(getInsGroups가 이 자료를 씀 → 화면·엑셀 저장 같음),
   다른 탭은 「수업 목록이 없습니다」 안내. 내역 검토가 아닌 화면으로 가면 풀림(render) */
const rvRecOn = () => !!(RV.rec && RV.rec.key === `${biz}|${gianCurName()}`);
function rvRecSpec() {
  const g = HIST && HIST.groups[histKey(biz, 'lec', RV.rec.ym)];
  return (g && g.specs && g.specs[RV.rec.name]) || null;
}
// 보험료 집계용 묶음(다른 기안 합산 전): 기록의 청구액(같은 이름은 합침), 기록에 보험료가 있으면 rec로 비교
function rvRecGroup() {
  const sp = rvRecSpec(),
    rows = (sp && sp.rows) || [],
    hasIns = rows.some(r => +r.ins1 || +r.ins2),
    m = new Map();
  rows.forEach(r => {
    const k = exactName(r.name);
    if (!k || !+r.amt) return;
    const o = m.get(k) || { name: r.name, amt: 0, from: [RV.rec.name], rec: hasIns ? { i: 0, g: 0 } : null };
    o.amt += +r.amt || 0;
    if (o.rec) {
      o.rec.i += +r.ins1 || 0;
      o.rec.g += +r.ins2 || 0;
    }
    m.set(k, o);
  });
  return { name: RV.rec.name, src: '처리 현황 기록', people: [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'ko')) };
}
const RV_TAB = { info: '강사 정보', days: '월별 수업 일수', ins: '보험료 집계', acq: '취득신고' };
function rvRecRender() {
  const where = `「${esc(RV.rec.name)}」 ${ymText(RV.rec.ym)}`;
  const btns = (ins = false) =>
    `${ins ? '<button type="button" data-rvact="ins">보험료 집계 보기</button>' : ''}<button type="button" class="ghost" data-rvact="les">수업 입력하기</button><button type="button" class="ghost" data-rvact="stat">처리 현황에서 보기</button>`;
  if (mode === 'ins') {
    const groups = insGroupsNow(),
      people = groups.flatMap(g => g.people),
      nDiff = people.filter(p => insRecHtml(p, insOf(p))).length;
    if (groups.length) renderIns(groups, '처리 현황 기록');
    else $('paper').innerHTML = '';
    if (!printing)
      $('paper').insertAdjacentHTML(
        'afterbegin',
        `<div class="rv-rec"><b>수업 목록이 없습니다</b><span>${where}은 수업 입력·엑셀 파일 없이 처리 현황 기록만 있어, 기록의 청구액으로 보험료를 계산했습니다.${nDiff ? ` <em>기록 보험료와 계산이 다른 강사 ${nDiff}명</em>` : ''}</span>${btns()}</div>`
      );
    showMsg(
      `${ymText(RV.rec.ym)} 수업 목록이 없어 처리 현황 기록으로 계산했습니다${nDiff ? ` · 기록 보험료와 다른 강사 ${nDiff}명` : ''}`,
      '#B54708'
    );
    return;
  }
  $('paper').innerHTML =
    `<div class="rv-rec rv-rec-big"><b>수업 목록이 없습니다</b><span>${where}은 처리 현황 기록만 있어 「${RV_TAB[mode] || '이 탭'}」에서 보여 줄 수업·파일이 없습니다.</span>${btns(true)}</div>`;
  showMsg(`${ymText(RV.rec.ym)} 수업 목록이 없습니다 — 보험료 집계는 처리 현황 기록으로 볼 수 있습니다`, '#B54708');
}
// 화면 이동 도움: 메뉴 바꾸기 · 처리 현황 · 수기 입력 그 달
function rvMode(m) {
  const r = document.querySelector(`#modes input[value="${m}"]`);
  if (r) {
    r.checked = true;
    r.dispatchEvent(new Event('change'));
  }
}
function rvToStat(name, k) {
  RV.rec = null;
  STAT.ym = k;
  STAT.openG.add(name);
  rvMode('stat');
  render();
  showMsg(`「${name}」 ${ymText(k)} 처리 현황 기록을 펼쳤습니다.`);
}
function rvToLessons(name, k) {
  RV.rec = null;
  editView = 'les';
  lsSet('editView', editView);
  rvMode('edit');
  gianOpenEntry(name, 'man');
  work.ym = k;
  selLes.clear();
  saveWork();
  RV.yearOff = 0;
  render();
  showMsg(`「${name}」 ${ymText(k)} 수기 입력 화면을 열었습니다. 수업을 넣은 뒤 「내역 검토」로 돌아오면 그 달 내역이 나옵니다.`);
}
onPaper('click', '[data-rvact]', b => {
  if (!rvRecOn()) return;
  const { name, ym } = RV.rec,
    a = b.dataset.rvact;
  if (a === 'stat') rvToStat(name, ym);
  else if (a === 'les') rvToLessons(name, ym);
  else if (a === 'ins') {
    rvMode('ins');
    render();
  }
});
async function rvGo(k) {
  const name = gianCurName(),
    { y, m } = curYM(),
    real = `${y}-${pad2(m)}`;
  if (!name) return;
  if (rvRecOn()) {
    if (k === RV.rec.ym) return;
    RV.rec = null;
    if (k === real) return render(); // 기록 달 → 원래 검토하던 달로
  } else if (k === real) return;
  const { w, les, ex, sp } = rvData(name, k);
  const toMan = () => {
    // 수기 기안의 그 달 수업으로
    if (!srcInternal || !wsetNow() || wsetNow().id !== w.id) gianOpenEntry(name, 'man');
    work.ym = k;
    selLes.clear();
    saveWork();
    maybeApplyInternal();
    RV.yearOff = 0;
    render();
    showMsg(`「${name}」 ${ymText(k)} 수업으로 검토합니다.`);
  };
  if (srcInternal && les.length) return toMan();
  if (ex) {
    RV.yearOff = 0;
    await draftOpen(ex.id);
    render();
    showMsg(`「${name}」 ${ymText(k)} 엑셀 파일(${ex.fname})로 검토합니다.`);
    return;
  }
  if (les.length) return toMan();
  if (sp) {
    // 처리 현황 기록만 있는 달: 넘어가지 않고 이 자리에서
    RV.rec = { key: `${biz}|${name}`, name, ym: k };
    render();
    return;
  }
  // 자료가 없는 달: 그 기안의 수기 입력 화면을 그 달로 열어 바로 입력하게 함
  if (!w && !gianEntries().find(x => x.name === name)) return showMsg(`${ymText(k)}에는 「${name}」 자료가 없습니다.`);
  rvToLessons(name, k);
}
$('rvMonths').addEventListener('click', e => {
  const b = e.target.closest('[data-rvm],[data-rvy],[data-rvper]');
  if (!b) return;
  if (b.dataset.rvper) {
    gianPeriodOpen(gianCurName());
    return;
  }
  if (b.dataset.rvy) {
    RV.yearOff += +b.dataset.rvy;
    rvMonths();
    return;
  }
  rvGo(b.dataset.rvm);
});
