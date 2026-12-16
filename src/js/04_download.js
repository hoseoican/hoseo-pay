/* ---------- 파일명 정하기 + 저장 ---------- */
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const cleanFname = v =>
  String(v ?? '')
    .trim()
    .replace(/\.xls[xm]$/i, '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+$/, '');
// 반환값: 저장한 파일 이름 / 취소하면 null
const XLSM_MIME = 'application/vnd.ms-excel.sheet.macroEnabled.12';
// suffix: 저장 파일명 뒤에 붙는 구분 글자 (강사정보·월별 수업일수·보험료·취득신고·한 파일로 저장 = 「_전체」)
async function downloadXlsx(buf, defName, ext = '.xlsx', suffix = '_전체', fixed = false) {
  const mime = ext === '.xlsm' ? XLSM_MIME : ext === '.hwpx' ? 'application/hwp+zip' : ext === '.zip' ? 'application/zip' : XLSX_MIME;
  const desc = ext === '.hwpx' ? '한글 문서' : ext === '.zip' ? '압축 파일(묶음)' : '엑셀 파일';
  const base = cleanFname($('fname').value);
  const name = (base && !fixed ? base + suffix : cleanFname(defName) || '강사료 증빙') + ext; // fixed: 파일 이름 칸 대신 defName
  const blob = new Blob([buf], { type: mime });
  let pickErr = '';
  if (canPick && $('pick').checked) {
    try {
      const h = await window.showSaveFilePicker({
        suggestedName: name,
        types: [{ description: desc, accept: { [mime]: [ext] } }]
      });
      const w = await h.createWritable();
      await w.write(blob);
      await w.close();
      rememberSave(h.name, blob, 'pick');
      histAdd(blob, h.name, defName, ext);
      return h.name;
    } catch (err) {
      if (err && err.name === 'AbortError') return null; // 사용자가 [취소]
      console.error(err); // 그 밖의 오류는 일반 다운로드로
      pickErr = saveErrText(err);
    }
  }
  startDownload(blob, name);
  rememberSave(name, blob, 'dl', pickErr);
  histAdd(blob, name, defName, ext);
  return name;
}
/* --- 저장 확인: 탭마다 마지막으로 저장한 파일이 어디로 갔는지 보여 주고, 다운로드 폴더로 다시 받을 수 있게 --- */
const lastSaves = {}; // 탭(mode) → { name, blob, how, at, html }
function startDownload(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function saveErrText(err) {
  const n = err && err.name;
  if (n === 'SecurityError' || n === 'NotAllowedError') return '파일 준비가 오래 걸려 폴더 고르기 창을 열 수 없었습니다';
  if (n === 'NoModificationAllowedError' || n === 'InvalidStateError') return '고른 파일이 엑셀에서 열려 있거나 쓸 수 없는 위치였습니다';
  return '폴더 고르기 창에서 오류가 났습니다' + (n ? ` (${n})` : '');
}
function showSaveInfo() {
  if (libMissing) return; // 엑셀 라이브러리를 못 불러온 경고는 모든 탭에 그대로
  const e = lastSaves[mode],
    row = $('saveInfoRow');
  row.classList.remove('bad');
  if (!e) {
    row.style.display = 'none';
    return;
  }
  row.style.display = 'flex';
  $('reDl').style.display = '';
  $('saveInfo').innerHTML = e.html;
}
function rememberSave(name, blob, how, pickErr) {
  const at = new Date();
  const t = at.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
  const html =
    how === 'pick'
      ? `<b>${esc(name)}</b> (${t}) — 저장 창에서 <b>고르신 폴더</b>에 저장했습니다. 이 방식은 브라우저 다운로드 기록(Ctrl+J)에는 <b>나오지 않습니다</b>. 어느 폴더였는지 모르겠으면 오른쪽 버튼을 누르세요.`
      : `<b>${esc(name)}</b> (${t}) — <b>[다운로드] 폴더</b>로 보냈습니다. Ctrl+J(다운로드 기록)에서 확인하세요.` +
        (pickErr ? ` <span style="color:#B42318">(${esc(pickErr)} → 일반 다운로드로 저장)</span>` : '') +
        ` 기록에 없으면 브라우저나 보안 프로그램이 막은 것이니 오른쪽 버튼을 직접 눌러 보세요.`;
  lastSaves[mode] = { name, blob, how, at, html };
  showSaveInfo();
}
$('reDl').addEventListener('click', () => {
  const e = lastSaves[mode];
  if (!e) return;
  startDownload(e.blob, e.name); // 버튼을 직접 누른 것이라 브라우저가 막지 않음
  e.html = `<b>${esc(e.name)}</b> — 방금 [다운로드] 폴더로 다시 보냈습니다. Ctrl+J(다운로드 기록)를 눌러 확인하세요. 그래도 안 보이면 이 PC의 브라우저 설정이나 보안 프로그램이 다운로드를 막고 있는 것입니다.`;
  showSaveInfo();
});
function savedMsg(saved) {
  const msg = $('msg');
  msg.style.color = saved ? '' : '#64748b';
  msg.textContent = saved ? `「${saved}」(으)로 저장했습니다` : '저장을 취소했습니다.';
}

/* ---------- 강사정보 시트 (엑셀) ---------- */
function fillInfoSheet(wbx, d) {
  const mm = v => v / 25.4;
  const ws = wbx.addWorksheet('강사정보', {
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
  const box = { top: thin, left: thin, bottom: thin, right: thin };
  const center = { horizontal: 'center', vertical: 'middle' };
  const right = { horizontal: 'right', vertical: 'middle' };
  const fill = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
  const isWon = i => isAmtCol(d.cols[i]);
  const isNumCol = i => d.cols[i] === '연번' || isWon(i);
  const colL = i => ws.getColumn(i).letter;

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
  const headR = r;
  (d.stampName ? [...d.cols, d.stampName] : d.cols).forEach((h, i) => {
    const c = ws.getCell(r, i + 1);
    c.value = h;
    c.font = { ...baseFont, bold: true };
    c.alignment = center;
    c.border = box;
    c.fill = fill('FFE5E7EB');
  });
  ws.getRow(r).height = d.hH * 2.835;
  r++;

  const firstData = r;
  d.data.forEach(row => {
    row.forEach((v, i) => {
      const c = ws.getCell(r, i + 1);
      const s = String(v ?? '').trim();
      if (isNumCol(i) && /^[\d,]+$/.test(s)) {
        c.value = Number(s.replace(/,/g, ''));
        c.numFmt = isWon(i) ? '#,##0' : '0';
        c.alignment = isWon(i) ? right : center;
      } else {
        c.value = s;
        c.alignment = center;
      }
      c.font = baseFont;
      c.border = box;
    });
    if (d.stampName) ws.getCell(r, nC).border = box;
    ws.getRow(r).height = d.rh * 2.835;
    r++;
  });
  const lastData = r - 1;

  // 합계 행 (맨 아래): 금액(원) 열은 SUM 수식
  for (let i = 1; i <= nC; i++) {
    const c = ws.getCell(r, i);
    c.font = { ...baseFont, bold: true };
    c.border = box;
    c.fill = fill('FFF3F4F6');
    c.alignment = center;
  }
  sumSegments(d.tot || [], d.cols.length, d.sumLabel || '합계').forEach(s => {
    if (s.to > s.from) ws.mergeCells(r, s.from + 1, r, s.to + 1);
    const c = ws.getCell(r, s.from + 1);
    if (s.mark) {
      const L = colL(s.from + 1);
      c.value = lastData >= firstData ? { formula: `SUM(${L}${firstData}:${L}${lastData})`, result: s.mark.v } : 0;
      c.numFmt = '#,##0';
      c.alignment = right;
    } else c.value = s.text;
  });
  ws.getRow(r).height = d.sH * 2.835;
  r++;
  r = xgInfoXlsx(ws, r, d.xg, nC, baseFont); // 다른 기안 같은 강사 합산(22b) — 표 아래 따로

  ws.pageSetup.printTitlesRow = `1:${headR}`;
  return ws;
}

/* ---------- 여러 항목을 엑셀 한 파일(시트별)로 저장 ---------- */
// 보험료 산출: 취합한 파일이 있으면 그것, 없으면 불러온 파일의 보험료 산출 양식 시트
// 지금 기안 하나의 보험료 묶음(다른 기안 합산 전): 처리 현황 기록만 있는 달이면 그 기록, 아니면 지금 자료의 보험료 산출 양식 시트
function insCurGroup() {
  if (rvRecOn()) return rvRecGroup();
  const res = wb && parseInsBook(wb);
  if (!res || !res.people.length) return null;
  const name = singleGroupName();
  const people = adjustPeople(res.people, insAdjust())
    .map(p => ({ name: p.name, amt: p.amt, from: [name] }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  return { name, people, src: srcInternal ? '입력 자료' : '불러온 파일' };
}
// 이 기안의 보험료 묶음들(통합 저장·보험료 집계 「이 기안만」): 취합 파일이 있으면 그것, 없으면 지금 기안 + 고른 다른 기안 합산
function getInsGroups() {
  if (insFiles.length) {
    const groups = buildIns();
    return { groups: groups.length ? groups : null, src: '취합 파일' };
  }
  const g = insCurGroup();
  if (!g || !g.people.length) return { groups: null, src: g ? g.src : '' };
  insXApply(g.people, g.name); // 다른 기안 강사료 합산(고른 기안에 같은 이름이 있으면 금액을 더함)
  return { groups: [{ name: g.name, people: g.people }], src: g.src };
}
