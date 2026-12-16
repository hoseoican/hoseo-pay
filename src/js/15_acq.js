/* =====================================================================
   취득신고 자료: 수업별 한 줄 + 날짜별 ○
   ===================================================================== */
function curYM() {
  if (srcHwp) return aiswYM();
  if (srcInternal) return ymParts();
  if (typeof wsetEmptyPick !== 'undefined' && wsetEmptyPick && !wb) return ymParts();
  const t = (titles.info || '') + ' ' + loadedFname + ' ' + (wb ? wb.SheetNames.join(' ') : '');
  const mm = t.match(/(\d{1,2})\s*월/),
    yy = t.match(/(20\d\d)/),
    d = new Date();
  return { y: yy ? +yy[1] : d.getFullYear(), m: mm && +mm[1] >= 1 && +mm[1] <= 12 ? +mm[1] : d.getMonth() || 12 };
}
let acqSig = null,
  acqTitleDirty = false;
function acqDefaults() {
  const sig = [srcInternal, srcHwp, loadedFname, srcInternal ? work.ym : '', srcHwp ? aisw.ym : ''].join('|');
  if (sig !== acqSig) {
    acqSig = sig;
    const { y, m } = curYM();
    $('acqY').value = y;
    $('acqM').value = m;
    acqTitleDirty = false;
  }
  if (!acqTitleDirty)
    $('acqTitle').value = `${biz === 'aisw' ? '디지털새싹' : '초등돌봄·교육 방과후학교'} 강사료 집행현황(${parseInt($('acqM').value, 10) || ''}월)`;
}
$('acqTitle').addEventListener('input', () => {
  acqTitleDirty = true;
  render();
});
['acqY', 'acqM'].forEach(id => $(id).addEventListener('input', render));
$('acqMask').checked = false; // 취득신고도 주민번호 가리기 기본 해제
$('acqMask').addEventListener('change', render);

function buildAcq() {
  if (!wb) return null;
  const sn = pickSheet('days');
  if (!sn) return null;
  acqDefaults();
  const rows = sheetRows(sn),
    hi = findDaysHeader(rows),
    head = T(rows[hi]);
  const iTot1 = head.findIndex(c => c.startsWith('총액')),
    mainEnd = iTot1 >= 0 ? iTot1 : 8;
  const iSub = head.findIndex((c, k) => k > mainEnd && c === '보조강사');
  const subEnd = iSub > 0 ? head.findIndex((c, k) => k > iSub && c.startsWith('총액')) : -1;
  const fin = (nm, a, b) => {
    for (let k = a; k <= b; k++) if (head[k] === nm) return k;
    return -1;
  };
  const g = (r, k) => (k >= 0 ? exactName(r[k]) : '');
  const M = {
    n: mainNameIdx(head),
    school: fin('학교명', 0, mainEnd),
    program: fin('프로그램', 0, mainEnd),
    dates: fin('일자', 0, mainEnd),
    time: fin('시간', 0, mainEnd),
    amt: fin('금액', 0, mainEnd),
    cha: fin('차수', 0, mainEnd)
  };
  const S =
    subEnd > iSub
      ? { n: iSub, dates: fin('일자', iSub, subEnd), time: fin('시간', iSub, subEnd), amt: fin('금액', iSub, subEnd), cha: fin('차수', iSub, subEnd) }
      : null;
  // 강사 정보: 주민번호·연락처
  const who = new Map(),
    isn = pickSheet('info');
  if (isn) {
    const ir = sheetRows(isn),
      ih = findInfoHeader(ir),
      t = T(ir[ih]);
    const iN = t.indexOf('강사명'),
      iJ = t.findIndex(c => /주민/.test(c)),
      iT = t.findIndex(c => /연락처|전화|핸드폰|휴대/.test(c));
    for (let i = ih + 1; i < ir.length; i++) {
      if (!/^\d+$/.test(String(ir[i][0]).trim())) continue;
      who.set(exactName(ir[i][iN]), { jumin: iJ >= 0 ? String(ir[i][iJ]).replace(/[^\d]/g, '') : '', tel: iT >= 0 ? exactName(ir[i][iT]) : '' });
    }
  }
  const adj = insAdjust(),
    off = adj ? adj.off : new Set();
  const y = parseInt($('acqY').value, 10) || curYM().y,
    m = parseInt($('acqM').value, 10) || curYM().m;
  const nDays = m >= 1 && m <= 12 ? new Date(y, m, 0).getDate() : 31;
  const out = [];
  const push = (name, school, program, dates, time, amt, cha) => {
    name = exactName(name);
    if (!hasName(name) || off.has(name)) return;
    const ds = dateList(dates).filter(d => d <= nDays),
      set = new Set(ds);
    const per = set.size && cha && Number.isInteger(cha / ds.length) ? cha / ds.length : derivePer(time);
    const w = who.get(name) || {};
    out.push({
      name,
      school,
      program,
      jumin: w.jumin || '',
      tel: w.tel || '',
      dates,
      time,
      set,
      unit: toNum(amt),
      per,
      cha: set.size * per,
      tot: toNum(amt) * set.size * per
    });
  };
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i],
      first = String(r[0]).trim();
    if (!/^\d+$/.test(first)) {
      if (first === '합계' || out.length) break;
      continue;
    }
    if (excluded.has('days|' + sn + '|' + i)) continue;
    push(r[M.n], g(r, M.school), g(r, M.program), g(r, M.dates), g(r, M.time), g(r, M.amt), toNum(g(r, M.cha)));
    if (S && hasName(r[S.n]))
      push(r[S.n], g(r, M.school), g(r, M.program), g(r, S.dates) || g(r, M.dates), g(r, S.time) || g(r, M.time), g(r, S.amt), toNum(g(r, S.cha)));
  }
  const xg = xgAcqMerge(out, nDays); // 고른 다른 기안의 같은 강사 수업(22b, 합계에 포함)
  out.forEach((o, i) => {
    o.no = i + 1;
  });
  return {
    title: $('acqTitle').value.trim(),
    y,
    m,
    nDays,
    rows: out,
    mask: $('acqMask').checked,
    total: out.reduce((a, o) => a + o.tot, 0),
    xgFoot: xg ? xg.foot : ''
  };
}
const acqJumin = (j, mask) => showJumin(j, mask);
function acqHtml(a) {
  const dn = [...Array(a.nDays)].map((_, i) => i + 1);
  const W = [2.3, 4.3, 8, 11.6, 7.2, 7, 6.2, 6.2]; // 앞 8칸(%)
  const tail = [4.3, 2.5, 5.3],
    dW = (100 - W.reduce((x, v) => x + v, 0) - tail.reduce((x, v) => x + v, 0)) / a.nDays;
  const cols = [...W, ...dn.map(() => dW), ...tail].map(w => `<col style="width:${w}%">`).join('');
  const nC = 8 + a.nDays + 3;
  // 좁은 칸은 쉼표·물결 뒤에서만 줄바꿈 (낱말·번호 중간에서 끊기지 않게)
  const brk = v => esc(v).replace(/,/g, ',<wbr>').replace(/~/g, '~<wbr>');
  const body = a.rows
    .map(
      o =>
        `<tr${o._xg ? ` class="xg-in" title="${eAttr(`「${o._xg}」 수업 — 같은 강사 한 달 합산(합계에 포함)`)}"` : ''}><td>${o.no}</td><td>${esc(o.name)}</td><td>${esc(o.school)}</td><td class="tx">${esc(o.program)}</td><td>${esc(acqJumin(o.jumin, a.mask))}</td><td>${esc(o.tel)}</td><td>${brk(o.dates)}</td><td>${brk(o.time)}</td>` +
        dn.map(d => `<td class="d">${o.set.has(d) ? '○' : ''}</td>`).join('') +
        `<td class="num">${o.noLes ? '' : fmtN(o.unit)}</td><td>${o.cha}</td><td class="num">${fmtN(o.tot)}</td></tr>`
    )
    .join('');
  return `<table class="data m-acq"><colgroup>${cols}</colgroup><thead>
    ${a.title ? `<tr><td class="title" colspan="${nC}">${esc(a.title)}</td></tr>` : ''}
    <tr><th rowspan="2">연번</th><th rowspan="2">성명</th><th rowspan="2">수업장소</th><th rowspan="2">프로그램</th><th rowspan="2">개인식별번호</th><th rowspan="2">핸드폰번호</th><th rowspan="2">수업일</th><th rowspan="2">수업시간</th>
      <th colspan="${a.nDays}">${a.m}월 근무내역</th><th rowspan="2">단가</th><th rowspan="2">차수</th><th rowspan="2">총 지급액</th></tr>
    <tr>${dn.map(d => `<th class="d">${d}</th>`).join('')}</tr></thead>
    <tbody>${body}<tr class="sum"><td colspan="${nC - 1}">합계</td><td class="num">${fmtN(a.total)}</td></tr>${a.xgFoot ? `<tr class="xg-foot"><td colspan="${nC}">${esc(a.xgFoot)}</td></tr>` : ''}</tbody></table>`;
}
let lastAcq = null;
function renderAcq() {
  const paper = $('paper'),
    msg = $('msg');
  paper.style.width = '';
  lastAcq = buildAcq();
  msg.style.color = '';
  if (!lastAcq) {
    paper.innerHTML = '';
    msg.textContent = wb
      ? '「월별 수업 일수」 시트(연번·프로그램·일자)를 찾지 못했습니다.'
      : '엑셀 파일을 불러오거나 「수기 입력」 메뉴에서 수업을 입력하세요.';
    return;
  }
  paper.innerHTML = acqHtml(lastAcq);
  const noJ = [...new Set(lastAcq.rows.filter(o => o.jumin.length !== 13).map(o => o.name))];
  if (noJ.length) msg.style.color = '#dc2626';
  msg.textContent =
    `취득신고 자료 · ${lastAcq.y}년 ${lastAcq.m}월 · ${lastAcq.rows.length}건 · 총 지급액 ${fmtN(lastAcq.total)}원` +
    (lastAcq.xgFoot ? ` · ${lastAcq.xgFoot}` : '') +
    (noJ.length ? ` · ※ 개인식별번호 확인 필요: ${noJ.join(', ')}` : '');
}
function fillAcqSheet(wbx, a) {
  const ws = wbx.addWorksheet('취득신고 자료', {
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: 0.2, right: 0.2, top: 0.3, bottom: 0.3, header: 0, footer: 0 }
    }
  });
  const nC = 8 + a.nDays + 3,
    font = { name: '맑은 고딕', size: 9 },
    bold = { ...font, bold: true };
  const thin = { style: 'thin', color: { argb: 'FF000000' } },
    box = { top: thin, left: thin, bottom: thin, right: thin };
  const center = { horizontal: 'center', vertical: 'middle', wrapText: true },
    right = { horizontal: 'right', vertical: 'middle' };
  const gray = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5E7EB' } };
  const Lc = i => ws.getColumn(i).letter;
  [5, 9, 18, 28, 16, 15, 12, 13].forEach((w, i) => {
    ws.getColumn(i + 1).width = w;
  });
  for (let d = 1; d <= a.nDays; d++) ws.getColumn(8 + d).width = 3;
  ws.getColumn(nC - 2).width = 9;
  ws.getColumn(nC - 1).width = 6;
  ws.getColumn(nC).width = 12;
  ws.mergeCells(1, 1, 1, nC);
  const t = ws.getCell(1, 1);
  t.value = a.title;
  t.font = { name: '맑은 고딕', size: 16, bold: true };
  t.alignment = center;
  ws.getRow(1).height = 32;
  const heads = ['연번', '성명', '수업장소', '프로그램', '개인식별번호', '핸드폰번호', '수업일', '수업시간'];
  heads.forEach((h, i) => {
    ws.mergeCells(2, i + 1, 3, i + 1);
    ws.getCell(2, i + 1).value = h;
  });
  ws.mergeCells(2, 9, 2, 8 + a.nDays);
  ws.getCell(2, 9).value = `${a.m}월 근무내역`;
  for (let d = 1; d <= a.nDays; d++) ws.getCell(3, 8 + d).value = d;
  ['단가', '차수', '총 지급액'].forEach((h, i) => {
    ws.mergeCells(2, nC - 2 + i, 3, nC - 2 + i);
    ws.getCell(2, nC - 2 + i).value = h;
  });
  for (let r = 2; r <= 3; r++)
    for (let c = 1; c <= nC; c++) {
      const x = ws.getCell(r, c);
      x.font = bold;
      x.alignment = center;
      x.border = box;
      x.fill = gray;
    }
  let r = 4;
  a.rows.forEach(o => {
    [o.no, o.name, o.school, o.program, acqJumin(o.jumin, a.mask), o.tel, o.dates, o.time].forEach((v, i) => {
      ws.getCell(r, i + 1).value = v;
    });
    for (let d = 1; d <= a.nDays; d++) if (o.set.has(d)) ws.getCell(r, 8 + d).value = '○';
    ws.getCell(r, nC - 2).value = o.noLes ? '' : o.unit;
    ws.getCell(r, nC - 1).value = o.noLes ? '' : { formula: `COUNTIF(${Lc(9)}${r}:${Lc(8 + a.nDays)}${r},"○")*${o.per}`, result: o.cha };
    ws.getCell(r, nC).value = o.noLes ? o.tot : { formula: `${Lc(nC - 2)}${r}*${Lc(nC - 1)}${r}`, result: o.tot }; // 수업 내역 없는 다른 기안 줄은 금액 그대로
    for (let c = 1; c <= nC; c++) {
      const x = ws.getCell(r, c);
      x.font = font;
      x.border = box;
      x.alignment = center;
    }
    [nC - 2, nC].forEach(c => {
      ws.getCell(r, c).numFmt = '#,##0';
      ws.getCell(r, c).alignment = right;
    });
    ws.getRow(r).height = 24;
    r++;
  });
  ws.mergeCells(r, 1, r, nC - 1);
  ws.getCell(r, 1).value = '합계';
  ws.getCell(r, nC).value = a.rows.length ? { formula: `SUM(${Lc(nC)}4:${Lc(nC)}${r - 1})`, result: a.total } : 0;
  for (let c = 1; c <= nC; c++) {
    const x = ws.getCell(r, c);
    x.font = bold;
    x.border = box;
    x.alignment = center;
    x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
  }
  ws.getCell(r, nC).numFmt = '#,##0';
  ws.getCell(r, nC).alignment = right;
  ws.getRow(r).height = 20;
  if (a.xgFoot) xgXlsxText(ws, r + 1, nC, a.xgFoot, font); // 다른 기안 같은 강사 수업 포함 안내(22b)
  ws.pageSetup.printTitlesRow = '1:3';
  return ws;
}
async function exportAcq() {
  const a = buildAcq();
  if (!a || !a.rows.length) {
    alert('취득신고 자료로 만들 수업이 없습니다.');
    return;
  }
  if (typeof ExcelJS === 'undefined') {
    alert('엑셀 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인하세요.');
    return;
  }
  const wbx = new ExcelJS.Workbook();
  wbx.calcProperties.fullCalcOnLoad = true;
  fillAcqSheet(wbx, a);
  savedMsg(await saveWb(wbx, `취득신고 자료_${a.y}년${a.m}월`));
}

async function saveWithGuide(wbx, ws, name, fixed = false) {
  stripMarks(wbx);
  let buf = await wbx.xlsx.writeBuffer();
  try {
    buf = await addGuideBox(buf, ws.id);
  } catch (err) {
    // 도형을 넣지 못하면(인터넷 끊김 등) 같은 안내 문구를 B1:I7 셀에 넣어서 다시 저장
    console.error(err);
    guideToCells(ws);
    buf = await wbx.xlsx.writeBuffer();
  }
  return downloadXlsx(buf, name, '.xlsx', '_전체', fixed);
}

// 저장된 엑셀 파일 안에 양식의 안내 상자(도형)를 그대로 넣는다
async function addGuideBox(buf, no = 1) {
  if (typeof JSZip === 'undefined') throw new Error('JSZip 없음');
  const zip = await JSZip.loadAsync(buf);
  const sheetPath = `xl/worksheets/sheet${no}.xml`;
  const relsPath = `xl/worksheets/_rels/sheet${no}.xml.rels`;
  const drawPath = 'xl/drawings/guideBox1.xml';
  zip.file(drawPath, GUIDE_DRAWING_XML);

  const relType = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing';
  let rels = zip.file(relsPath)
    ? await zip.file(relsPath).async('string')
    : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
  rels = rels.replace('</Relationships>', `<Relationship Id="rIdGuideBox1" Type="${relType}" Target="../drawings/guideBox1.xml"/></Relationships>`);
  zip.file(relsPath, rels);

  let sx = await zip.file(sheetPath).async('string');
  if (!/xmlns:r=/.test(sx.slice(0, 1000)))
    sx = sx.replace('<worksheet ', '<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ');
  const tag = '<drawing r:id="rIdGuideBox1"/>';
  const before = [
    '<legacyDrawing',
    '<legacyDrawingHF',
    '<picture',
    '<oleObjects',
    '<controls',
    '<webPublishItems',
    '<tableParts',
    '<extLst',
    '</worksheet>'
  ];
  const at = before
    .map(t => sx.indexOf(t))
    .filter(i => i >= 0)
    .sort((a, b) => a - b)[0];
  sx = sx.slice(0, at) + tag + sx.slice(at);
  zip.file(sheetPath, sx);

  let ct = await zip.file('[Content_Types].xml').async('string');
  ct = ct.replace('</Types>', `<Override PartName="/${drawPath}" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>`);
  zip.file('[Content_Types].xml', ct);
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
}

// 예비: 도형 대신 셀(B1:I7)에 같은 안내 문구
const GUIDE_LINES = [
  '1. 월 보수 80만원 미만은 고용보험 해당없음(산재보험만 해당)',
  '2. 월 보수 80~133만원 이하는 133만원을 기준으로 고용보험료 부과(10,640원)',
  '3. 산재보험은 기준보수가 없으므로 실제 월보수액으로 보험료 계산',
  '4. 보험료는 사업주와 노무제공자가 1/2씩 부담(고용보험 1.6%, 산재보험 0.66%)'
];
function guideToCells(ws) {
  if (!ws.getCell('B1').isMerged) ws.mergeCells('B1:I7');
  const c = ws.getCell('B1');
  const f = { name: '맑은 고딕', size: 11 };
  c.value = {
    richText: GUIDE_LINES.map((t, i) => ({
      text: t + (i < 3 ? '\n' : ''),
      font: i === 1 ? { ...f, bold: true, underline: true, color: { argb: 'FFFF0000' } } : f
    }))
  };
  c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } };
  const g = { style: 'thin', color: { argb: 'FF808080' } };
  c.border = { top: g, left: g, bottom: g, right: g };
}
