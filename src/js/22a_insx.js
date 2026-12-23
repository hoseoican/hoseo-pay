/* =====================================================================
   다른 기안 강사료 합산(insX…): 같은 달 다른 기안 읽기(insGianNames · insGianLoad · insXLoad) → 「다른 기안 강사료 합산」 목록(insXDraw) → 고르기(insXSetSel)
   고른 결과를 인적사항 · 출강 내역 · 취득신고 · 지급에 쓰는 것은 22b(xg…), 개인별 현황표 묶음은 06c
   ===================================================================== */
/* --- 보험료: 다른 기안 강사료 합산 (취합 파일이 없을 때). 같은 달 다른 기안을 고르면, 이 기안 강사 중 그 기안에도 있는 사람은 강사료를 합해 보여 줌. 보험료 집계는 합산 후 원단위 절삭(insOf), 처리 현황 명세는 기안별(specView) ---
   다른 기안 금액: 수기 기안 그 달 수업 → 없으면 처리 현황 기록 → 없으면 그 달 엑셀 기안 파일(보험료 산출 양식·강사 정보 청구액) */
// 상태: sel 고른 기안(이 PC에 기억) · cache 읽어 둔 다른 기안 자료 · busy 읽는 중인 묶음 · lastMode 마지막으로 그린 화면 · open 목록 펼침
const INSX = { sel: lsJson('insXSel'), cache: {}, busy: '', lastMode: '', open: false };
function insXKey() {
  try {
    const { y, m } = curYM(),
      ym = rvRecOn() ? RV.rec.ym : `${y}-${pad2(m)}`;
    return `${biz}|${ym}|${gianCurName() || ''}`;
  } catch (e) {
    return '';
  }
}
// 같은 달 다른 기안을 볼 수 있는가(강사료 · 취합 파일 없음 · 지금 기안이 있음). 시작하는 중에는 false
function insXAvail() {
  try {
    return !isFee() && !insFiles.length && !!gianCurName();
  } catch (e) {
    return false;
  }
}
// 그 달 자료가 있는 기안 이름들(수기 수업·처리 현황 기록·엑셀 기안 파일). cur와 보험료 제외 기안은 뺌
async function insGianNames(b, ym, cur) {
  const names = new Set();
  try {
    const H = await histLoad();
    const g = H.groups[histKey(b, 'lec', ym)];
    Object.keys((g && g.specs) || {}).forEach(k => names.add(k));
  } catch (e) {}
  if (typeof wsReady !== 'undefined' && wsReady) {
    wsetSync();
    wsBizList().forEach(w => {
      if (((w.work || {}).lessons || {})[ym]) names.add(w.name);
    });
  }
  drafts.filter(d => d.biz === b && rvMonthOfDraft(d) === +ym.slice(5)).forEach(d => names.add(d.name));
  names.delete(cur);
  return [...names].filter(n => !insSkipOf(b, ym, n)).sort((x, y) => x.localeCompare(y, 'ko'));
}
// 그 달 기안 하나의 강사별 금액(amt)·번호·역할(extra, insBookExtra와 같은 모양)·수업 줄(les, 22b 출강 내역 덧붙임용): 수기 기안 그 달 수업 → 처리 현황 기록(수업 줄 없음) → 그 달 엑셀 기안 파일
async function insGianLoad(b, ym, nm) {
  const amt = new Map(),
    extra = { jumin: new Map(), main: new Set(), sub: new Set() };
  const add = (n, v, role) => {
    const k = exactName(n);
    if (!k || !v) return;
    amt.set(k, (amt.get(k) || 0) + v);
    if (role) extra[role].add(k);
  };
  const w = typeof wsReady !== 'undefined' && wsReady ? wsBizList().find(x => x.name === nm) : null,
    L = w ? ((w.work || {}).lessons || {})[ym] || [] : [];
  if (L.some(lesHas)) {
    L.filter(lesHas).forEach(x => {
      const c = lesCalc(x);
      if (hasName(x.name)) add(x.name, c.tot, 'main');
      if (c.hasSub) add(x.sName, c.sTot, 'sub');
    });
    ((w.work || {}).roster || []).forEach(r => {
      const k = exactName(r.name),
        j = jkey(r.jumin);
      if (j.length === 13) extra.jumin.set(k, extra.jumin.has(k) && extra.jumin.get(k) !== j ? '' : j); // 동명이인은 비움
    });
    return { name: nm, src: '수기', amt, extra, les: L.filter(lesHas).flatMap(lesLines) };
  }
  const g = HIST && HIST.groups[histKey(b, 'lec', ym)],
    sp = g && g.specs ? g.specs[nm] : null;
  if (sp && (sp.rows || []).length) {
    sp.rows.forEach(r => {
      const kind = r.kind || ''; // 기록의 역할: '주강사' · '보조강사' · '주강사·보조강사'
      add(r.name, +r.amt || 0, /보조/.test(kind) ? 'sub' : 'main');
      if (/보조/.test(kind) && /주강사/.test(kind)) extra.main.add(exactName(r.name));
    });
    return { name: nm, src: '처리 현황 기록', amt, extra, les: [] };
  }
  const d = drafts
    .filter(x => x.biz === b && x.name === nm && rvMonthOfDraft(x) === +ym.slice(5))
    .sort((p, q) => (q.at || '').localeCompare(p.at || ''))[0];
  try {
    const buf = d && (await idb.get('dbuf:' + d.id)),
      wbk = buf && XLSX.read(buf, { type: 'array' }),
      res = wbk && parseInsBook(wbk);
    (res ? res.people : []).forEach(p => add(p.name, p.amt));
    return { name: nm, src: '엑셀', amt, extra: wbk ? insBookExtra(wbk) : extra, les: wbk ? wbDaysLines(wbk) : [] };
  } catch (e) {
    return { name: nm, src: '', amt, extra, les: [] };
  }
}
// 같은 달 다른 기안들을 읽어 INSX.cache[key]에(「다른 기안 강사료 합산」 목록과 보험료 집계 묶음이 함께 씀)
async function insXLoad(key) {
  if (INSX.cache[key] || INSX.busy === key) return;
  INSX.busy = key;
  const [b, ym, cur] = key.split('|'),
    out = [];
  for (const nm of await insGianNames(b, ym, cur)) {
    const g = await insGianLoad(b, ym, nm);
    if (g.amt.size) out.push({ ...g, byKey: insByKey(g.amt) });
  }
  INSX.cache[key] = out;
  INSX.busy = '';
  render(); // 지급 청구 화면도 합산 금액으로 다시 그림
}
// 같은 사람 열쇠(sameName) → 금액(한 기안 안에서 겉보기 같은 이름은 더함)
function insByKey(amt) {
  const m = new Map();
  amt.forEach((v, n) => m.set(sameName(n), (m.get(sameName(n)) || 0) + v));
  return m;
}
// 보험료 집계(이 기안): 고른 다른 기안에 같은 강사가 있으면 금액을 더하고 기안별 세부내역(parts)을 남김
function insXApply(people, gname) {
  if (!insXAvail()) return;
  const key = insXKey(),
    sel = INSX.sel[key] || [],
    list = INSX.cache[key];
  if (!sel.length || !list) return;
  people.forEach(p => {
    const k = sameName(p.name);
    p.parts = [{ g: gname, amt: p.amt, self: true }];
    list
      .filter(o => sel.includes(o.name) && o.byKey.has(k) && xgPairOk(o.name, k))
      .forEach(o => {
        const v = o.byKey.get(k);
        p.amt += v;
        p.parts.push({ g: o.name, amt: v });
        if (!p.from.includes(o.name)) p.from.push(o.name);
      });
  });
}
const insXModes = ['info', 'days', 'ins', 'acq']; // 목록이 보이는 화면: 강사 인적사항·월별 출강 내역·보험료 집계·취득신고
// 목록 안내(ⓘ)
const insXTip = `<span class="hint tip" tabindex="0">고른 기안과 같은 강사는 한 달 합산 지급<i class="ti">i</i><span class="tipbody"><b>여기서 고른 기안만 합칩니다.</b> 고르지 않으면 모든 화면과 저장 파일에 이 기안 내용만 나옵니다.<br>기안을 고르면 그 기안에도 있는 같은 강사의 한 달 치를 합쳐 한 번에 지급합니다(보험료를 합산 금액으로 계산해야 10원 단위 차이가 나지 않음). 고르면 상대 기안에도 같이 골라지고, 풀면 같이 풀립니다. 각 기안의 수업·금액은 고치지 않습니다.<br><b>강사 인적사항</b>: 같은 강사의 청구액·취득신고 = 한 달 합산(줄 아래 기안별 금액). 대량청구·지급신청서·인력 등록도 합산 금액.<br><b>지급</b>: 먼저 지급 청구를 저장한 기안에서 합산 지급, 나중 기안의 지급 파일에서는 그 강사가 빠집니다(증빙은 합산 그대로). 처리 현황에는 기안별 몫으로 나눠 기록(공제 합 = 실제 공제). 상대 기안에 따로 지급한 기록이 있으면 합치지 않습니다.<br><b>월별 출강 내역·취득신고</b>: 고른 기안의 같은 강사 수업을 목록 안(그 강사 줄 아래)에 넣고 합계에 포함.<br><b>보험료 집계</b>: 합산 후 원단위 절삭 + 이름 아래 기안별 세부내역. <b>개인별 현황표</b>: 고른 기안 강사까지 모두.<br>이름은 띄어쓰기·보이지 않는 글자 차이를 무시하고 비교합니다. 「보험료 제외」로 표시한 기안은 목록에 나오지 않습니다.</span></span>`;
// 「다른 기안 강사료 합산」 목록(강사 인적사항·월별 출강 내역·보험료 집계): 같은 달 다른 기안을 고르면 인적사항·출강 내역은 같은 강사 덧붙임(22b), 보험료 집계는 겹치는 강사 합산(insXApply), 개인별 현황표는 기안별 묶음(insPsGroups). 모두 고르면 이 달 전체 기안
function insXDraw() {
  const el = $('insX');
  if (!el) return;
  if (!printing) {
    // 이 화면들에 들어올 때마다 다른 기안 자료를 새로 읽음(지급 청구 등이 안에서 인적사항을 그릴 때(printing)는 그대로)
    if (insXModes.includes(mode) && !insXModes.includes(INSX.lastMode)) INSX.cache = {};
    INSX.lastMode = mode;
  }
  const show = insXModes.includes(mode) && !printing && insXAvail();
  el.hidden = !show;
  if (!show) {
    el.innerHTML = '';
    return;
  }
  const key = insXKey(),
    list = INSX.cache[key],
    sel = INSX.sel[key] || [],
    [, ym] = key.split('|');
  // 한 줄 요약(제목 · 안내 · 고른 기안) + [고르기]를 누르면 목록이 펼쳐짐(INSX.open — 화면을 다시 열면 접힘)
  const head = (note, pick) =>
    `<div class="ix-h"><b>다른 기안 강사료 합산</b>${pick ? insXTip : ''}<span class="ix-sum" title="${eAttr(String(note).replace(/<[^>]+>/g, ''))}">${note}</span>${pick ? `<button type="button" class="ghost sm ix-tg" data-ixopen="1" aria-expanded="${INSX.open}" aria-controls="ixList">${INSX.open ? '접기' : '고르기'}</button>` : ''}</div>`;
  if (!list) {
    el.innerHTML = head('같은 달 다른 기안을 찾는 중…');
    insXLoad(key);
    return;
  }
  if (!list.length) {
    // 같은 달에 다른 기안이 없으면 줄을 보이지 않음(고를 것이 없음)
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  const mine = new Set();
  try {
    const res = rvRecOn() ? { people: (rvRecSpec() || {}).rows || [] } : wb && parseInsBook(wb);
    (res ? res.people : []).forEach(p => mine.add(sameName(p.name)));
  } catch (e) {}
  const on = list.filter(o => sel.includes(o.name)),
    state = !on.length
      ? `고른 기안 없음(이 기안 내용만 표시) · 같은 달 다른 기안 ${list.length}개`
      : on.length === list.length
        ? `<b class="ix-ov">모두 선택: 이 달 전체 기안</b> (${on.length}개)${on.length <= 3 ? ' ' + esc(on.map(o => o.name).join(', ')) : ''}`
        : `<b class="ix-ov">${on.length}개 선택</b> ${esc(on.map(o => o.name).join(', '))}`;
  el.innerHTML =
    head(`${ymText(ym)} · ${state}`, true) +
    `<div class="ix-l" id="ixList"${INSX.open ? '' : ' hidden'}>${list
      .map(o => {
        const ov = [...o.byKey.keys()].filter(k => mine.has(k)).length;
        return `<label><input type="checkbox" data-ix="${eAttr(o.name)}"${sel.includes(o.name) ? ' checked' : ''}>${esc(o.name)}<span class="ix-src">강사 ${o.amt.size}명</span>${ov ? `<span class="ix-ov">겹치는 강사 ${ov}명</span>` : ''}<span class="ix-src">${esc(o.src)}</span></label>`;
      })
      .join(
        ''
      )}<div class="ix-btns"><button type="button" class="ghost sm" data-ixall="1">모두 선택</button><button type="button" class="ghost sm" data-ixall="0">모두 해제</button></div></div>`;
}
// 고른 기안 바꾸기: 두 기안이 서로 고름(한쪽에서 고르거나 풀면 다른 기안의 선택도 같이)
function insXSetSel(names) {
  const key = insXKey(),
    [b, ym, cur] = key.split('|'),
    old = INSX.sel[key] || [];
  const mate = (g, on) => {
    const k = `${b}|${ym}|${g}`,
      s = new Set(INSX.sel[k] || []);
    on ? s.add(cur) : s.delete(cur);
    INSX.sel[k] = [...s];
  };
  names.filter(g => !old.includes(g)).forEach(g => mate(g, true));
  old.filter(g => !names.includes(g)).forEach(g => mate(g, false));
  INSX.sel[key] = names;
  lsSet('insXSel', JSON.stringify(INSX.sel));
  render();
  const n = insXPicked().length,
    merged = n ? (getInsGroups().groups || []).flatMap(g => g.people).filter(p => p.from.length > 1).length : 0;
  showMsg(
    !n
      ? '다른 기안과 함께 지급을 풀었습니다(상대 기안도 같이). 이미 지급 청구를 저장한 기록은 그대로입니다.'
      : `다른 기안 ${n}개${insAllOn() ? '(이 달 전체 기안)' : ''}와 함께 지급 · 같은 강사 ${merged}명은 청구액·취득신고·보험료를 한 달 합산으로(상대 기안에서 열어도 같음) · 고른 기안의 강사까지 모두는 「개인별 현황표 저장」에.`
  );
}
$('insX').addEventListener('change', e => {
  const x = e.target.closest('[data-ix]');
  if (!x) return;
  const cur = new Set(INSX.sel[insXKey()] || []);
  if (
    !x.checked &&
    !confirm(
      `「${x.dataset.ix}」와 함께 지급을 풀까요?\n상대 기안에서도 같이 풀리고, 같은 강사의 청구액이 기안별 금액으로 돌아갑니다.\n이미 지급 청구를 저장한 기록은 그대로입니다.`
    )
  ) {
    x.checked = true;
    return;
  }
  if (x.checked) cur.add(x.dataset.ix);
  else cur.delete(x.dataset.ix);
  insXSetSel([...cur]);
});
$('insX').addEventListener('click', e => {
  if (e.target.closest('[data-ixopen]')) {
    INSX.open = !INSX.open;
    insXDraw();
    const tg = $('insX').querySelector('[data-ixopen]');
    if (tg) tg.focus();
    return;
  }
  const btn = e.target.closest('[data-ixall]');
  if (!btn) return;
  const list = INSX.cache[insXKey()] || [];
  if (btn.dataset.ixall === '1') return insXSetSel(list.map(o => o.name));
  const n = insXPicked().length;
  if (!n) return;
  if (!confirm(`고른 기안 ${n}개를 모두 해제할까요?\n상대 기안에서도 같이 풀리고, 같은 강사의 청구액이 기안별 금액으로 돌아갑니다.`)) return;
  insXSetSel([]);
});
