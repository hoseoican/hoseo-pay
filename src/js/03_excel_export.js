/* ---------- 출력 ---------- */
function esc(s) {
  return String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
}
// 금액 열 판별: (원)이 붙었거나 이름이 금액류인 열
const isAmtCol = c => /\(원\)|청구액|취득신고|금액|지급액|강사료|총액|보수/.test(String(c));
const toNum = v => parseFloat(String(v).replace(/,/g, '')) || 0;
let lastDays = null;
let lastInfo = null;

/* 합계 행 칸 나누기: marks = [{k: 열번호(0부터), ...}] → 칸 묶음 목록 */
function sumSegments(marks, nCols, label) {
  const seg = [];
  let pos = 0;
  [...marks]
    .sort((a, b) => a.k - b.k)
    .forEach(m => {
      if (m.k < pos || m.k >= nCols) return;
      if (m.k > pos) seg.push({ from: pos, to: m.k - 1, text: pos === 0 ? label : '' });
      seg.push({ from: m.k, to: m.k, mark: m });
      pos = m.k + 1;
    });
  if (pos < nCols) seg.push({ from: pos, to: nCols - 1, text: pos === 0 ? label : '' });
  return seg;
}

async function exportExcel() {
  const d = lastDays;
  if (!d) {
    alert('월별 수업일수 시트를 먼저 불러오세요.');
    return;
  }
  if (typeof ExcelJS === 'undefined') {
    alert('엑셀 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인하세요.');
    return;
  }

  const mm = v => v / 25.4;
  const wbx = new ExcelJS.Workbook();
  fillDaysSheet(wbx, d);
  savedMsg(await saveWb(wbx, d.title || '월별 수업일수'));
}

function fillDaysSheet(wbx, d) {
  const mm = v => v / 25.4;
  const ws = wbx.addWorksheet('월별 수업일수', {
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: mm(d.mg), right: mm(d.mg), top: mm(d.mg), bottom: mm(d.mg), header: 0, footer: 0 }
    }
  });
  const nC = d.cols.length + (d.stampName ? 1 : 0);
  const fsz = Math.max(9, Math.round(d.fsz * 0.75 * 10) / 10);
  const baseFont = { name: '맑은 고딕', size: fsz };
  const thin = { style: 'thin', color: { argb: 'FF000000' } };
  const med = { style: 'medium', color: { argb: 'FF000000' } };
  const box = { top: thin, left: thin, bottom: thin, right: thin };
  const center = { horizontal: 'center', vertical: 'middle', wrapText: true }; // 좁은 칸은 줄바꿈
  const subStart = d.hasSub ? d.subStart : -1; // 보조강사 시작 열(0부터)
  const leftB = i => (i === subStart ? med : thin);
  const cellBox = i => ({ top: thin, left: leftB(i), bottom: thin, right: thin });

  d.cw.forEach((w, i) => {
    ws.getColumn(i + 1).width = Math.max(3, w / 1.9);
  });
  if (d.stampName) ws.getColumn(nC).width = Math.max(3, d.sw / 1.9);

  let r = 1;
  if (d.title) {
    ws.mergeCells(r, 1, r, nC);
    const c = ws.getCell(r, 1);
    c.value = d.title;
    c.font = { name: '맑은 고딕', size: 16, bold: true };
    c.alignment = center;
    ws.getRow(r).height = d.tH * 2.835;
    r++;
  }
  if (d.note) {
    ws.mergeCells(r, 1, r, nC);
    const c = ws.getCell(r, 1);
    c.value = d.note;
    c.font = { ...baseFont, bold: true };
    c.alignment = center;
    ws.getRow(r).height = d.NH * 2.835;
    r++;
  }

  // 머리글 (보조강사 묶음은 다른 색)
  const headR = r;
  const headers = d.stampName ? [...d.cols, d.stampName] : d.cols;
  headers.forEach((h, i) => {
    const c = ws.getCell(r, i + 1);
    const isSub = subStart >= 0 && i >= subStart && i < d.cols.length;
    c.value = h === '일일차시' ? '일일\n차시' : h;
    c.font = { ...baseFont, bold: true };
    c.alignment = h === '일일차시' ? { ...center, wrapText: true } : center;
    c.border = cellBox(i);
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isSub ? 'FFFDE9D9' : 'FFDBE8F4' } };
  });
  ws.getRow(r).height = d.hH * 2.835;
  r++;

  // 데이터 (연번·금액·차수·총액은 숫자로 저장)
  const colName = i => d.cols[i];
  const isNumCol = i => ['연번', '금액', '차수', '일일차시'].includes(colName(i)) || String(colName(i)).startsWith('총액');
  const firstData = r;
  const colL = i => ws.getColumn(i).letter;
  d.data.forEach(row => {
    row.forEach((v, i) => {
      const c = ws.getCell(r, i + 1);
      const s = String(v ?? '').trim();
      if (isNumCol(i) && /^[\d,]+(\.\d+)?$/.test(s)) {
        c.value = Number(s.replace(/,/g, ''));
        c.numFmt = colName(i) === '일일차시' ? 'General' : colName(i) === '연번' || colName(i) === '차수' ? '0' : '#,##0';
      } else c.value = s;
      c.font = baseFont;
      c.alignment = center;
      c.border = cellBox(i);
    });
    // 각 행 총액: 금액 × 차수 (주강사·보조강사 각각, 보조강사가 없는 행은 비워 둠)
    d.parts.forEach((p, pi) => {
      if (p.iAmt < 0 || p.iCha < 0 || row._xgNoLes) return; // 수업 내역 없는 다른 기안 줄은 금액 그대로
      const amt = toNum(row[p.iAmt]),
        cha = toNum(row[p.iCha]);
      if (!amt && !cha && (pi > 0 || !hasName(row[p.iName]))) return;
      const tc = ws.getCell(r, p.iTot + 1);
      tc.value = { formula: `PRODUCT(${colL(p.iAmt + 1)}${r},${colL(p.iCha + 1)}${r})`, result: amt * cha };
      tc.numFmt = '#,##0';
    });
    if (d.stampName) ws.getCell(r, nC).border = box;
    ws.getRow(r).height = d.rh * 2.835;
    r++;
  });
  const lastData = r - 1;
  const hasData = lastData >= firstData;
  const L = i => ws.getColumn(i).letter;

  // 합계 수식의 캐시 값도 각 행 총액(금액×차수)의 합과 맞춘다
  const xs = d.parts.map(p => ({
    ...p,
    tot:
      p.iAmt >= 0 && p.iCha >= 0
        ? d.data.reduce((a, row) => a + (row._xgNoLes ? toNum(row[p.iTot]) : toNum(row[p.iAmt]) * toNum(row[p.iCha])), 0)
        : p.tot
  }));

  const writeSumRow = (rr, segs) => {
    for (let i = 1; i <= nC; i++) {
      const c = ws.getCell(rr, i);
      c.font = { ...baseFont, bold: true };
      c.alignment = center;
      c.border = { top: med, left: leftB(i - 1), bottom: med, right: thin };
    }
    segs.forEach(s => {
      if (s.to > s.from) ws.mergeCells(rr, s.from + 1, rr, s.to + 1);
      const c = ws.getCell(rr, s.from + 1);
      if (s.mark) {
        c.value = hasData ? { formula: s.mark.formula, result: s.mark.result } : 0;
        c.numFmt = s.mark.fmt;
      } else c.value = s.text;
    });
    ws.getRow(rr).height = d.sH * 2.835;
  };

  // 합계 행: 주강사(차수·총액) + 보조강사(차수·총액) 모두 엑셀 수식
  const sumR = r;
  const marks = [];
  const sumF = k => `SUM(${L(k + 1)}${firstData}:${L(k + 1)}${lastData})`;
  xs.forEach(p => {
    if (p.iCha > 0 && p.iCha < p.iTot) marks.push({ k: p.iCha, fmt: '0', result: p.cha, formula: sumF(p.iCha) });
    marks.push({ k: p.iTot, fmt: '#,##0', result: p.tot, formula: sumF(p.iTot) });
  });
  writeSumRow(sumR, sumSegments(marks, d.cols.length, '합계'));
  r++;

  // 총 합계 행 (보조강사가 있을 때만)
  if (d.hasSub) {
    const last = d.cols.length - 1;
    writeSumRow(r, [
      { from: 0, to: last - 1, text: '총 합계 (주강사 + 보조강사)' },
      {
        from: last,
        to: last,
        mark: {
          fmt: '#,##0',
          result: xs[0].tot + xs[1].tot,
          formula: `${L(xs[0].iTot + 1)}${sumR}+${L(xs[1].iTot + 1)}${sumR}`
        }
      }
    ]);
    r++;
  }
  if (d.xg) r = xgXlsxText(ws, r, nC, d.xg.foot, baseFont); // 다른 기안 같은 강사 수업 포함 안내(22b)

  ws.pageSetup.printTitlesRow = `1:${headR}`;

  return ws;
}

async function saveWb(wbx, name, buf0) {
  if (!buf0) stripMarks(wbx);
  const buf = buf0 || (await wbx.xlsx.writeBuffer());
  return downloadXlsx(buf, name);
}
