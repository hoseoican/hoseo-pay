/* =====================================================================
   사용 현황표(ledger): 예전에 들어온 기록(src 'ledger')을 보여 주는 표 + [사용 현황표 엑셀 저장]의 워크북 만들기
   불러오기 · 내보내기는 2026-12-22에 없앰. 저장 단추(statXlsx · ledgerSave)는 21
   ===================================================================== */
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
  const mv = STAT.move && gk !== undefined && STAT.move.gk === gk ? STAT.move : null;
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
