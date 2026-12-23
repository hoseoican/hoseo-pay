/* --- 처리 현황 동작(누르기 · 바꾸기). 사용 현황표 불러오기 · 내보내기는 2026-12-22에 없앰 — 예전에 들어온 기록(src 'ledger')을 보여 주는 표만 남김 --- */
// 사용 현황표 기록: 장소(기안)별로 나눔 / 표
function ledSplit(sp) {
  const by = new Map();
  (sp.rows || []).forEach(r => {
    const k = r.place || '기타';
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(r);
  });
  return [...by.entries()].map(([k, rows]) => [k, { ...sp, rows }]);
}
function ledgerTable(sp, KN, ga, gk) {
  const r = sp.rows,
    ins = r.some(y => y.ins1 || y.ins2),
    s = (A, f) => A.reduce((a, y) => a + (f(y) || 0), 0);
  const groups = [];
  r.forEach(y => {
    const ok = rowPaid(sp, y),
      pd = rowPd(sp, y),
      k = (ok ? '1' : '0') + '|' + pd;
    let g = groups.find(x => x.k === k);
    if (!g) groups.push((g = { k, paid: ok, pd, rows: [] }));
    g.rows.push(y);
  });
  const cols = 9 + (ins ? 2 : 0);
  const mv = statMove && gk !== undefined && statMove.gk === gk ? statMove : null;
  const line = (y, i) =>
    `<tr${mv && mv.sel.has(r.indexOf(y)) ? ' class="st-mvon"' : ''}><td>${mv ? `<input type="checkbox" data-mvr="${r.indexOf(y)}"${mv.sel.has(r.indexOf(y)) ? ' checked' : ''}> ` : ''}${i + 1}</td><td>${esc(y.name)}${jointHtml(y)}</td><td>${esc(String(y.jumin).slice(0, 6))}</td><td>${esc(y.kind)}</td><td title="${eAttr(y.detail)}">${esc(y.prog)}</td><td class="num">${fmtN(y.amt)}</td><td class="num">${fmtN(y.it)}</td><td class="num">${fmtN(y.lt)}</td>${ins ? `<td class="num">${fmtN(y.ins1)}${mixHtml(y)}</td><td class="num">${fmtN(y.ins2)}</td>` : ''}<td class="num">${fmtN(y.net)}</td>${payBox(ga, sp, y, r.indexOf(y))}</tr>`;
  const sumRow = (A, label) =>
    `<tr class="sum"><td colspan="5">${label}</td><td class="num">${fmtN(s(A, y => y.amt))}</td><td class="num">${fmtN(s(A, y => y.it))}</td><td class="num">${fmtN(s(A, y => y.lt))}</td>${ins ? `<td class="num">${fmtN(s(A, y => y.ins1))}</td><td class="num">${fmtN(s(A, y => y.ins2))}</td>` : ''}<td class="num">${fmtN(s(A, y => y.net))}</td><td class="c">${A.filter(y => rowPaid(sp, y)).length}/${A.length}</td></tr>`;
  return (
    `<div class="st-scroll"><table class="st"><thead><tr><th>순번</th><th>성명</th><th>생년월일</th><th>역할</th><th>프로그램</th><th class="num">청구액</th><th class="num">소득세</th><th class="num">지방소득세</th>${ins ? '<th class="num">산재</th><th class="num">고용</th>' : ''}<th class="num">실지급액</th><th class="c">지출</th></tr></thead><tbody>` +
    groups
      .map(
        g =>
          `<tr class="st-sub"><td colspan="${cols + 1}">${g.paid ? '지출일자 ' + esc(g.pd ? dText(g.pd) : '미기재') : '<span class="st-unpaid">미지출</span>'} · ${g.rows.length}명 · ${fmtN(s(g.rows, y => y.amt))}원<button type="button" class="st-lnk st-mvg" data-mvg="${ga}" data-mvi="${g.rows.map(y => r.indexOf(y)).join(',')}">다른 기안으로 옮기기</button></td></tr>` +
          g.rows.map(line).join('')
      )
      .join('') +
    sumRow(r, `합계 ${r.length}줄 · ${new Set(r.map(y => y.name)).size}명`) +
    `</tbody></table></div>`
  );
}
/* --- [사용 현황표 엑셀 저장](강사료): 센터 사용 현황표 양식으로 그 달 명세 + 공제 내역 시트 --- */
const ledNo = ym => ((+ym.slice(5) - 3 + 12) % 12) + 1;
function ledgerRowsOf(gs) {
  const L = [],
    I = [];
  gs.forEach(g => {
    const no = ledNo(g.ym),
      use = `${+g.ym.slice(5)}월`;
    specList(g).forEach(([gk, sp]) => {
      (sp.rows || []).forEach(r => {
        const pd = rowPd(sp, r),
          paid = rowPaid(sp, r),
          note = sp.src === 'ledger' ? r.place || '' : gk || '';
        const ipd = r.insPd !== undefined ? r.insPd : pd,
          ipaid = r.insPaid !== undefined ? r.insPaid : paid; // 보험료는 사용 현황표의 보험료 지출일자·지출여부가 있으면 그것
        const lines = sp.src === 'ledger' ? r.lines || [] : (sp.lines || []).filter(l => l.name === r.name);
        const kindOf = l => l.kind || (/초등학교$/.test(l.school || '') ? '초등학교' : l.school ? '센터' : '');
        if (lines.length)
          lines.forEach(l =>
            L.push({
              ym: g.ym,
              no,
              use,
              pd,
              kind: kindOf(l),
              role: l.role || r.kind || '',
              name: r.name,
              prog: l.prog || '',
              unit: l.unit || 0,
              hrs: l.hrs || 0,
              amt: l.amt || 0,
              paid,
              note
            })
          );
        else
          L.push({ ym: g.ym, no, use, pd, kind: '', role: r.kind || '', name: r.name, prog: r.prog || '', unit: 0, hrs: 0, amt: r.amt, paid, note });
        const role = lines[0] ? lines[0].role || r.kind || '' : r.kind || '',
          kd = lines[0] ? kindOf(lines[0]) : '';
        if (r.ins1)
          I.push({
            ym: g.ym,
            no,
            use,
            pd: ipd,
            kind: kd,
            role,
            type: insLbl(g.ym).i,
            name: r.name,
            id: String(r.jumin || '').slice(0, 6),
            amt: r.ins1,
            paid: ipaid,
            note: r.insNote !== undefined ? r.insNote : note
          });
        if (r.ins2)
          I.push({
            ym: g.ym,
            no,
            use,
            pd: ipd,
            kind: kd,
            role,
            type: insLbl(g.ym).g,
            name: r.name,
            id: String(r.jumin || '').slice(0, 6),
            amt: r.ins2,
            paid: ipaid,
            note: r.insNote !== undefined ? r.insNote : note
          });
      });
    });
  });
  const ord = (a, b) =>
    a.ym.localeCompare(b.ym) || (a.pd || '9').localeCompare(b.pd || '9') || a.note.localeCompare(b.note, 'ko') || a.name.localeCompare(b.name, 'ko');
  L.sort(ord);
  I.sort(ord);
  return { L, I };
}
async function ledgerBook(gs, dedG) {
  const { L, I } = ledgerRowsOf(gs);
  const wbx = new ExcelJS.Workbook();
  const AR = { name: 'Arial', size: 11 },
    MG = { name: '맑은 고딕', size: 11 },
    thin = { style: 'thin', color: { argb: 'FF000000' } },
    box = { top: thin, left: thin, bottom: thin, right: thin };
  const WON = '[$₩-412]#,##0',
    C = { horizontal: 'center', vertical: 'middle' };
  const fill = c => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: c } });
  const isNb = biz === 'nb';
  const setCell = (ws, ref, v, st = {}) => {
    const c = ws.getCell(ref);
    c.value = v;
    Object.assign(c, st);
    return c;
  };
  const head = (ws, cols, from = 2) =>
    cols.forEach((t, i) => {
      const c = ws.getRow(4).getCell(from + i);
      c.value = t;
      c.font = { ...AR, bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = fill('FF134F5C');
      c.alignment = C;
      c.border = box;
    });
  const title = (ws, text, to) => {
    ws.mergeCells(`B2:${to}2`);
    setCell(ws, 'B2', text, { font: { name: 'Arial', size: 18, bold: true, color: { argb: 'FF0C343D' } }, alignment: C });
  };
  const dv = (ws, col, from, to, list) => {
    for (let r = from; r <= to; r++)
      ws.getCell(`${col}${r}`).dataValidation = { type: 'list', allowBlank: true, formulae: [`"${list}"`], showErrorMessage: true };
  };
  const dText2 = d => (d ? `${+d.slice(0, 4)}. ${+d.slice(5, 7)}. ${+d.slice(8)}.` : '');

  // 강사료_지차체
  const ws = wbx.addWorksheet('강사료_지차체', { views: [{ state: 'frozen', ySplit: 5, showGridLines: true }] });
  [4.3, 6, 15.9, 16.1, 14.3, 12.7, 10.3, 32.6, 11.7, 8.8, 15.4, 13.9, 16.6].forEach((w, i) => {
    ws.getColumn(i + 1).width = w;
  });
  ws.getRow(1).height = 12.75;
  ws.getRow(2).height = 51;
  ws.getRow(3).height = 15;
  ws.getRow(4).height = 15;
  ws.getRow(5).height = 19.5;
  title(ws, isNb ? '호서대 강사료_지차체 사용 현황표 (교육ㆍ연구 프로그램 개발ㆍ운영비)' : `호서대 강사료 사용 현황표 (${bizName()})`, 'M');
  head(ws, ['연번', '사용일자', '지출일자', '구분', '역할', '세부내용', '프로그램', '단가', '시간', '총합', '지출여부', '비고']);
  const last = 5 + Math.max(L.length, 1);
  const tot = L.reduce((a, x) => a + x.amt, 0),
    spent = L.reduce((a, x) => a + (x.paid ? x.amt : 0), 0);
  setCell(
    ws,
    'K5',
    { formula: `SUM(K6:K${last})`, result: tot },
    {
      font: { ...AR, size: 13, bold: true },
      fill: fill('FFCFE2F3'),
      border: box,
      numFmt: WON,
      alignment: { horizontal: 'right', vertical: 'middle' }
    }
  );
  setCell(
    ws,
    'L5',
    { formula: `SUMIF(L6:L${last},TRUE,K6:K${last})`, result: spent },
    { font: { ...AR, size: 13, bold: true }, fill: fill('FFCFE2F3'), border: box, numFmt: WON, alignment: { vertical: 'middle' } }
  );
  L.forEach((x, k) => {
    const r = 6 + k,
      row = ws.getRow(r);
    row.height = 19.5;
    const put = (col, v, st = {}) => {
      const c = row.getCell(col);
      c.value = v === '' ? null : v;
      c.font = st.font || AR;
      c.border = box;
      c.alignment = st.alignment || C;
      if (st.numFmt) c.numFmt = st.numFmt;
      if (st.fill) c.fill = st.fill;
    };
    put(2, x.no, { font: { ...AR, bold: true, color: { argb: 'FFFFFFFF' } }, fill: fill('FF45818E') });
    put(3, x.use);
    put(4, dText2(x.pd));
    put(5, x.kind);
    put(6, x.role);
    put(7, x.name, { font: MG });
    put(8, x.prog, { font: MG });
    put(9, x.unit || '', { numFmt: WON });
    put(10, x.hrs || '', { numFmt: '#,##0' });
    put(11, x.unit && x.hrs && x.unit * x.hrs === x.amt ? { formula: `PRODUCT(I${r}:J${r})`, result: x.amt } : x.amt, {
      font: { ...AR, bold: true },
      numFmt: WON,
      alignment: { horizontal: 'right', vertical: 'middle' }
    });
    put(12, !!x.paid);
    put(13, x.note);
  });
  dv(ws, 'E', 6, last, '초등학교,집합교육,센터');
  dv(ws, 'F', 6, last, '주강사,보조강사');
  ws.autoFilter = `B4:M${last}`;

  // 강사보험료
  const wi = wbx.addWorksheet('강사보험료', { views: [{ state: 'frozen', ySplit: 4 }] });
  [4.3, 6, 15.9, 16.1, 14.4, 12.7, 20.9, 10.3, 14.3, 15.4, 10.3, 26, 32.3].forEach((w, i) => {
    wi.getColumn(i + 1).width = w;
  });
  for (let r = 1; r <= 5; r++) wi.getRow(r).height = r === 1 ? 12.75 : 15.75;
  title(wi, isNb ? '호서대 강사보험료 사용 현황표 (교육ㆍ연구 프로그램 개발ㆍ운영비)' : `호서대 강사보험료 사용 현황표 (${bizName()})`, 'L');
  head(wi, ['연번', '사용일자', '지출일자', '구분', '역할', '구분', '이름', '식별번호', '총합', '지출여부', '비고', '개인 합계']);
  const lastI = 5 + Math.max(I.length, 1);
  const itot = I.reduce((a, x) => a + x.amt, 0),
    ispent = I.reduce((a, x) => a + (x.paid ? x.amt : 0), 0);
  setCell(
    wi,
    'J5',
    { formula: `SUM(J6:J${lastI})`, result: itot },
    { font: { ...AR, size: 13, bold: true }, fill: fill('FFCFE2F3'), border: box, numFmt: WON }
  );
  setCell(
    wi,
    'K5',
    { formula: `SUMIF(K6:K${lastI},TRUE,J6:J${lastI})`, result: ispent },
    { font: { ...AR, size: 13, bold: true }, fill: fill('FFCFE2F3'), border: box, numFmt: WON }
  );
  setCell(wi, 'L5', null, { font: { ...AR, size: 13, bold: true }, fill: fill('FFCFE2F3'), border: box });
  // 개인 합계: 달마다 첫 줄에 그 달 보험료 합계, 둘째 줄에 「○월」(센터 양식과 같은 모양)
  const firstOf = {},
    lastOf = {};
  I.forEach((x, k) => {
    if (firstOf[x.ym] === undefined) firstOf[x.ym] = k;
    lastOf[x.ym] = k;
  });
  I.forEach((x, k) => {
    const r = 6 + k,
      row = wi.getRow(r);
    row.height = 15.75;
    const put = (col, v, st = {}) => {
      const c = row.getCell(col);
      c.value = v === '' ? null : v;
      c.font = st.font || AR;
      c.border = st.border === false ? undefined : box;
      c.alignment = st.alignment || C;
      if (st.numFmt) c.numFmt = st.numFmt;
      if (st.fill) c.fill = st.fill;
    };
    put(2, x.no, { font: { ...AR, bold: true, color: { argb: 'FFFFFFFF' } }, fill: fill('FF45818E') });
    put(3, x.use);
    put(4, dText2(x.pd));
    put(5, x.kind);
    put(6, x.role);
    put(7, x.type, { fill: fill('FFFFFFFF') });
    put(8, x.name, { fill: fill('FFFFFFFF') });
    put(9, x.id, { fill: fill('FFFFFFFF') });
    put(10, x.amt, { font: MG, numFmt: WON, alignment: { horizontal: 'right', vertical: 'middle' } });
    put(11, !!x.paid);
    put(12, x.note);
    if (k === firstOf[x.ym]) {
      const c = row.getCell(13);
      c.value = { formula: `SUM(J${r}:J${6 + lastOf[x.ym]})`, result: I.slice(k, lastOf[x.ym] + 1).reduce((a, y) => a + y.amt, 0) };
      c.font = { name: 'Arial', size: 10 };
      c.fill = fill('FFFFFF00');
      c.numFmt = WON;
    } else if (k === firstOf[x.ym] + 1) {
      const c = row.getCell(13);
      c.value = x.use;
      c.font = { name: 'Arial', size: 10 };
    }
  });
  dv(wi, 'E', 6, lastI, '초등학교,월봉센터,센터,입찰수수료');
  dv(wi, 'F', 6, lastI, '주강사,보조강사');
  dv(wi, 'G', 6, lastI, `${insLbl().g},${insLbl().i}`);
  wi.autoFilter = `B4:L${lastI}`;
  if (dedG) {
    // 이 달 명세 저장: 「공제 내역」 시트 추가 (센터 양식 시트 2개는 그대로)
    const A = dedAoa(dedG, true),
      wd = wbx.addWorksheet('공제 내역');
    wd.getCell('A1').value = `${ymText(dedG.ym)} ${bizName()} 강사료 공제 내역`;
    wd.getCell('A1').font = { ...MG, bold: true, size: 13 };
    A.forEach((r, i) => {
      const row = wd.getRow(i + 3);
      r.forEach((v, j) => {
        const c = row.getCell(j + 1);
        c.value = v;
        c.font = { ...MG, bold: i === 0 || i === A.length - 1 };
        c.border = box;
        if (j > 0 && i > 0) c.numFmt = '#,##0';
        if (i === 0) {
          c.fill = fill('FFF2E8E8');
          c.alignment = C;
        }
      });
    });
    wd.columns = A[0].map((h, j) => ({ width: j === 0 ? 24 : 13 }));
    wd.getCell(`A${A.length + 4}`).value =
      '공제 합계 = 소득세 + 지방세 + 산재 + 고용 · 실지급액 = 청구액 − 공제 합계 (사용 현황표 기록의 소득세·지방세는 프로그램 계산값)';
    wd.getCell(`A${A.length + 4}`).font = { ...MG, size: 9, color: { argb: 'FF666666' } };
  }
  return { buf: await wbx.xlsx.writeBuffer(), nL: L.length, nI: I.length };
}
/* --- 처리 현황: 바꾸기(달 · 지출 표시 · 재지급 구분 · 줄 옮기기) --- */
$('paper').addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'stYm') {
    statYm = t.value;
    statOpen = '';
    render();
    return;
  }
  if (mode !== 'stat') return;
  if (t.dataset.mvr !== undefined && statMove) {
    const i = +t.dataset.mvr;
    if (t.checked) statMove.sel.add(i);
    else statMove.sel.delete(i);
    render();
    return;
  }
  if (t.dataset.mvt && statMove) {
    statMove.to = t.value;
    render();
    if (t.value === '__new__') {
      const x = document.querySelector('[data-mvnew]');
      if (x) x.focus();
    }
    return;
  }
  if (t.dataset.mvnew && statMove) {
    statMove.nw = t.value;
    return;
  }
  if (t.dataset.bdate !== undefined) {
    statPayDate[t.dataset.bdate] = t.value;
    return;
  }
  if (t.dataset.rowkind !== undefined) {
    // 대표 지출일과 다른 날 지출한 사람: 재지급 / 정상(추가 지급)
    const H = await histLoad(),
      og = H.groups[histKey(biz, isFee() ? 'fee' : 'lec', statOpen || statYm)];
    const sp = og && og.specs[t.dataset.rowkind],
      r = sp && sp.rows[+t.dataset.ri];
    if (!r) return;
    const to = t.value === 'normal' ? '정상(추가 지급)' : '재지급';
    if (!confirm(`${dn(r.name)} (${dText(rowPd(sp, r))} 지출)을 「${to}」(으)로 바꿀까요?`)) {
      render();
      return;
    }
    r.payKind = t.value === 'normal' ? 'normal' : 'repay';
    await histSave();
    render();
    showMsg(`${dn(r.name)} 지출 구분을 「${to}」(으)로 바꿨습니다`);
    return;
  }
  if (t.dataset.rowpay !== undefined) {
    const H = await histLoad(),
      og = H.groups[histKey(biz, isFee() ? 'fee' : 'lec', statOpen || statYm)];
    const gk = t.dataset.rowpay,
      sp = og && og.specs[gk],
      r = sp && sp.rows[+t.dataset.ri];
    if (!r) return;
    specPaySync(sp);
    const pl0 = rowPlan(sp, r);
    r.paid = t.checked;
    r.payDate = t.checked ? pl0 || statPayDate[gk] || bkDay() : '';
    specPaySync(sp);
    await histSave();
    render();
  }
});
onPaper('click', 'button,[data-open],[data-sm],[data-kpi]', 'stat', async t => {
  if (t.dataset.kpi !== undefined) {
    statKpiOpen = !t.dataset.kpi || statKpiOpen === t.dataset.kpi ? '' : t.dataset.kpi;
    render();
    return;
  }
  if (t.dataset.mvg !== undefined) {
    statMove = { gk: t.dataset.mvg, sel: new Set(t.dataset.mvi.split(',').filter(Boolean).map(Number)), to: (statMove && statMove.to) || '' };
    statOpenG.add(t.dataset.mvg);
    render();
    return;
  }
  if (t.dataset.mvstart !== undefined) {
    statMove = { gk: t.dataset.mvstart, sel: new Set(), to: '' };
    render();
    return;
  }
  if (t.dataset.mvcancel) {
    statMove = null;
    render();
    return;
  }
  if (t.dataset.mvgo !== undefined) {
    statMoveGo(t);
    return;
  }
  if (t.dataset.tab) {
    statTab = t.dataset.tab;
    render();
    return;
  }
  if (t.dataset.dedv) {
    statDedView = t.dataset.dedv;
    lsSet('statDedView', statDedView);
    render();
    return;
  }
  if (t.dataset.sm) {
    statYm = t.dataset.sm;
    render();
    return;
  }
  if (t.dataset.smy) {
    const y = +statYm.slice(0, 4) + +t.dataset.smy;
    statYm = `${y}-${statYm.slice(5)}`;
    render();
    return;
  }
  if (t.dataset.tomanual) {
    histToManual();
    return;
  }
  const H = await histLoad(),
    part = isFee() ? 'fee' : 'lec',
    openYm = statOpen || statYm,
    og = H.groups[histKey(biz, part, openYm)];
  if (t.dataset.do) {
    statDo(t.dataset.dg || '', t.dataset.do);
    return;
  }
  if (t.dataset.ds) {
    // 진행 표 단계 칸: 직접 완료 표시 / 지우기
    const gk = t.dataset.dg || '',
      st = t.dataset.ds,
      nm = (statSteps().find(x => x[0] === t.dataset.ds) || [])[1] || '',
      g0 = H.groups[histKey(biz, part, statYm)];
    if (!g0) return;
    const lab = `${ymText(statYm)} 「${gianLabel(gk)}」 · ${nm}`,
      off = !!t.dataset.dv;
    if (
      !confirm(
        off ? `${lab}\n직접 넣은 완료 표시를 지울까요?` : `${lab}\n이 단계를 완료로 표시할까요? (이 프로그램에서 파일을 저장하지 않고 처리한 경우)`
      )
    )
      return;
    busyBtn(t);
    g0.done = g0.done || {};
    const D = (g0.done[gk] = g0.done[gk] || {});
    if (off) {
      delete D[st];
      if (!Object.keys(D).length) delete g0.done[gk];
    } else D[st] = new Date().toISOString();
    await histSave();
    render();
    showMsg(`${lab} ${off ? '완료 표시를 지웠습니다' : '완료로 표시했습니다'}`);
    return;
  }
  if (t.dataset.go) {
    const m = t.dataset.go;
    if (m !== 'hwp' && m !== 'edit') {
      if (bizApp() || srcHwp || (!wb && aiswLoaded && hwpUsable())) maybeApplyAisw();
      else maybeApplyInternalJump();
    }
    setMode(m);
    render();
    showJumpNote();
    return;
  }
  if (t.dataset.open) {
    statYm = t.dataset.open;
    statOpen = '';
    statTab = 'month';
    render();
    return;
  }
  if (!og) return;
  if (t.dataset.planall !== undefined || t.dataset.unplan !== undefined) {
    // 지출 예정일 지정 / 지우기 (미지출 줄만)
    const gk = t.dataset.planall ?? t.dataset.unplan,
      sp = og.specs[gk];
    if (!sp) return;
    specPaySync(sp);
    const un = sp.rows.filter(r => !rowPaid(sp, r));
    if (t.dataset.planall !== undefined) {
      const pl = specPlan(sp),
        d = statPayDate[gk] || (pl && pl.d) || bkDay();
      if (!confirm(`${gianLabel(gk)}: 미지출 ${un.length}명의 지출 예정일을 ${dText(d)}(으)로 지정할까요?\n(지출 처리는 하지 않습니다)`)) return;
      busyBtn(t);
      un.forEach(r => {
        r.payDate = d;
      });
      await histSave();
      render();
      showMsg(`${ymText(openYm)} 「${gianLabel(gk)}」 미지출 ${un.length}명 지출 예정일 ${dText(d)}`);
    } else {
      const has = un.filter(r => r.payDate);
      if (!confirm(`${gianLabel(gk)}: 미지출 ${has.length}명의 지출 예정일을 지울까요?`)) return;
      busyBtn(t);
      has.forEach(r => {
        r.payDate = '';
      });
      await histSave();
      render();
    }
    return;
  }
  if (t.dataset.payplan !== undefined) {
    // 예정일대로 지출 처리: 예정일이 된 미지출 줄을 각자 적어 둔 예정일에 지출한 것으로
    const gk = t.dataset.payplan,
      sp = og.specs[gk];
    if (!sp) return;
    specPaySync(sp);
    const due = planDue(sp),
      days = [...new Set(due.map(r => r.payDate))].sort(),
      rest = sp.rows.filter(r => !rowPaid(sp, r)).length - due.length;
    if (!due.length) return;
    if (
      !confirm(
        `${ymText(openYm)} 「${gianLabel(gk)}」\n예정일이 된 미지출 ${due.length}명을 예정일(${days.map(dText).join(', ')})에 지출한 것으로 표시할까요?\n\n실제 지출일이 다르면 [취소]를 누르고 명세에서 날짜를 고쳐 주세요.` +
          (rest ? `\n예정일이 없거나 아직 안 된 ${rest}명은 미지출로 남습니다.` : '')
      )
    )
      return;
    busyBtn(t);
    due.forEach(r => {
      r.paid = true;
    });
    specPaySync(sp);
    await histSave();
    render();
    showMsg(`${ymText(openYm)} 「${gianLabel(gk)}」 ${due.length}명을 예정일대로 지출 처리했습니다.`);
    return;
  }
  if (t.dataset.payall !== undefined || t.dataset.unpayall !== undefined) {
    const gk = t.dataset.payall ?? t.dataset.unpayall,
      sp = og.specs[gk];
    if (!sp) return;
    specPaySync(sp);
    if (t.dataset.payall !== undefined) {
      const pl = specPlan(sp),
        d = statPayDate[gk] || (pl && pl.d) || bkDay(),
        n = sp.rows.filter(r => !r.paid).length;
      if (!confirm(`${gianLabel(gk)}: 미지출 ${n}명을 ${dText(d)} 지출로 표시할까요?`)) return;
      busyBtn(t);
      sp.rows.forEach(r => {
        if (!r.paid) {
          r.paid = true;
          r.payDate = d;
        }
      });
    } else {
      const n = sp.rows.filter(r => r.paid).length;
      if (!confirm(`${gianLabel(gk)}: 지출로 표시한 ${n}명을 모두 미지출로 되돌릴까요?`)) return;
      busyBtn(t);
      sp.rows.forEach(r => {
        r.paid = false;
        r.payDate = '';
      });
    }
    specPaySync(sp);
    await histSave();
    render();
    return;
  }
  if (t.dataset.delspec !== undefined) {
    const gk = t.dataset.delspec;
    if (!og.specs[gk] || !confirm(`${ymText(openYm)} 「${gianLabel(gk)}」 지급 명세를 삭제할까요? (저장한 파일 기록은 그대로)`)) return;
    busyBtn(t, '삭제 중…');
    delete og.specs[gk];
    await histSave();
    render();
    return;
  }
  if (t.dataset.dl) {
    const f = og.files.find(x => x.id === t.dataset.dl),
      b = f && (await idb.get('hf:' + f.id).catch(() => null));
    if (!b) {
      alert('파일 내용을 찾지 못했습니다. 저장 파일 내용은 그 파일을 저장한 PC에만 남습니다(다른 PC에는 파일 이름 기록만 동기화됩니다).');
      return;
    }
    startDownload(b, f.name);
    $('msg').textContent = `「${f.name}」을(를) [다운로드] 폴더로 보냈습니다.`;
    return;
  }
  if (t.dataset.del) {
    const f = og.files.find(x => x.id === t.dataset.del);
    if (!f || !confirm(`「${f.name}」 기록을 삭제할까요?`)) return;
    og.files = og.files.filter(x => x !== f);
    await idb.del('hf:' + f.id).catch(() => {});
    await histSave();
    render();
    return;
  }
  if (t.dataset.delg) {
    if (
      !confirm(
        `${ymText(openYm)} ${isFee() ? '자문료' : '강사료'} 지급 명세(기안 ${Object.keys(og.specs).length}개)와 저장한 파일 ${og.files.length}개 기록을 모두 삭제할까요?`
      )
    )
      return;
    for (const f of og.files) await idb.del('hf:' + f.id).catch(() => {});
    delete H.groups[histKey(biz, part, openYm)];
    statOpen = '';
    await histSave();
    render();
    return;
  }
  if (t.dataset.specx) await statXlsx(t, og);
});

/* --- 그 달 엑셀 저장 단추: 강사료 = [사용 현황표 엑셀 저장](센터 양식), 자문료 = [이 달 명세 엑셀 저장](화면 명세와 같은 표) --- */
const statXlsxName = () => (isFee() ? '이 달 명세 엑셀 저장' : '사용 현황표 엑셀 저장');
async function statXlsx(btn, g) {
  if (typeof (isFee() ? XLSX : ExcelJS) === 'undefined') {
    alert('엑셀 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인하세요.');
    return;
  }
  const label = btn.textContent;
  busyBtn(btn);
  try {
    await new Promise(r => setTimeout(r, 400)); // 「저장 중…」이 눈에 보이게(파일이 작으면 바로 끝남)
    await (isFee() ? feeSpecSave(g) : ledgerSave(g));
  } catch (e) {
    alert(`저장하지 못했습니다. 다시 눌러 주세요.\n(${e.message || e})`);
  } finally {
    btn.textContent = label; // 화면을 다시 그리지 않으므로 단추를 되돌림
    btn.disabled = false;
  }
}
const statXlsxYm = g => `${g.ym.replace('-', '년')}월`;
async function ledgerSave(g) {
  const { buf, nL, nI } = await ledgerBook([g], g);
  const nm = `강사료_사용현황표_${bizName()}_${statXlsxYm(g)}.xlsx`;
  startDownload(new Blob([buf], { type: XLSX_MIME }), nm);
  showMsg(`「${nm}」(으)로 저장했습니다 · 강사료 ${nL}줄 · 보험료 ${nI}줄 · 공제 내역 시트 — [다운로드] 폴더(Ctrl+J)`);
}
async function feeSpecSave(g) {
  const all = specList(g).flatMap(([gk, sp]) => (specView(g, gk, sp).rows || []).map(y => ({ ...y, gk, xPd: rowPd(sp, y), xPaid: rowPaid(sp, y) }))); // 화면 명세와 같은 값(기안별)
  const ins = all.some(y => y.ins1 || y.ins2);
  const head = [
    '순번',
    '기안',
    '지출일자',
    '지출여부',
    '성명',
    '생년월일',
    '역할·구분',
    '프로그램',
    '청구액',
    '소득세',
    '지방소득세',
    ...(ins ? ['산재', '고용'] : []),
    '실지급액',
    '은행',
    '계좌번호',
    '산출 내역'
  ];
  const aoa = [
    [`${ymText(g.ym)} ${bizName()} 자문료 지급 명세`],
    [],
    head,
    ...all.map((y, i) => {
      const pd = y.xPd,
        paid = y.xPaid;
      return [
        i + 1,
        gianLabel(y.gk),
        pd ? dText(pd) : '',
        paid ? '지출' : '미지출',
        y.name,
        String(y.jumin).slice(0, 6),
        y.kind,
        y.prog || '',
        y.amt,
        y.it,
        y.lt,
        ...(ins ? [y.ins1, y.ins2] : []),
        y.net,
        y.bank,
        y.acct,
        y.detail
      ];
    })
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = head.map(h => ({ wch: h === '산출 내역' ? 60 : h === '프로그램' ? 30 : h === '기안' ? 18 : 11 }));
  const w = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(w, ws, '지급 명세');
  const wsD = XLSX.utils.aoa_to_sheet([[`${ymText(g.ym)} ${bizName()} 자문료 공제 내역`], [], ...dedAoa(g, ins)]);
  wsD['!cols'] = [{ wch: 24 }, ...DED_HEAD(ins).map(() => ({ wch: 13 }))];
  XLSX.utils.book_append_sheet(w, wsD, '공제 내역');
  const nm = `지급명세_${bizName()}_자문료_${statXlsxYm(g)}.xlsx`;
  startDownload(new Blob([XLSX.write(w, { type: 'array', bookType: 'xlsx' })], { type: XLSX_MIME }), nm);
  showMsg(`「${nm}」(으)로 저장했습니다 · ${all.length}명 — [다운로드] 폴더(Ctrl+J)`);
}

// 「진행」 표의 [하기] · [이어서 하기]: 그 기안 · 그 달 자료를 열고 그 단계 화면으로. 자료가 이 PC에 없으면(기록만 있는 달) 왜 못 여는지 알림
async function statDo(gk, step) {
  const ym = statYm,
    name = (statSteps().find(x => x[0] === step) || [])[1] || '',
    go = () => {
      rvRec = null;
      rvMode(step);
      showMsg(`「${gianLabel(gk)}」 ${ymText(ym)} · ${name} 화면입니다.`);
    };
  if (isFee() || gk === '지급신청서') {
    // 지급신청서 자료(자문료 · 신청서로 받는 강사료): 귀속 연월을 그 달로
    if (!bizApps().some(a => a.ym === ym && !!a.fee === isFee()))
      return showMsg(`${ymText(ym)}에 등록한 지급신청서가 이 PC에 없습니다 — 「자료 등록」에서 신청서를 올리면 이어서 할 수 있습니다.`, '#B42318');
    if (aisw.ym !== ym) {
      aisw.ym = ym;
      saveAisw();
      refreshAisw();
      updateDropText();
    }
    if (!isFee()) applyAisw();
    return go();
  }
  const { les, ex } = rvData(gk, ym);
  if (les.length) {
    gianOpenEntry(gk, 'man');
    work.ym = ym;
    selLes.clear();
    saveWork();
    maybeApplyInternal();
    return go();
  }
  if (ex) {
    await draftOpen(ex.id);
    return go();
  }
  showMsg(
    `「${gianLabel(gk)}」 ${ymText(ym)} 자료가 이 PC에 없습니다(처리 현황 기록만 있는 달). 수기 입력에서 그 달 수업을 넣거나 엑셀을 불러오면 이어서 할 수 있습니다.`,
    '#B42318'
  );
}
