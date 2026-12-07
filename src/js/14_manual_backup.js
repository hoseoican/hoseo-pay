/* --- 백업 파일 --- */
const BK_INFO = '백업정보',
  BK_ROS = '강사 명부',
  BK_LES = '수업 ';
const BK_ROS_COLS = [
  ['이름', 'name', 10],
  ['주민번호', 'jumin', 16],
  ['소속', 'org', 14],
  ['연락처', 'tel', 15],
  ['은행명', 'bank', 12],
  ['계좌번호', 'acct', 20],
  ['주소', 'addr', 44]
];
const BK_LES_COLS = [
  ['강사', 'name', 10],
  ['학교명', 'school', 20],
  ['프로그램', 'program', 32],
  ['일자', 'dates', 16],
  ['시간', 'time', 13],
  ['금액', 'amt', 9],
  ['일일차수', 'per', 8],
  ['보조강사', 'sName', 10],
  ['보조 일자', 'sDates', 16],
  ['보조 시간', 'sTime', 13],
  ['보조 금액', 'sAmt', 9],
  ['일자확인', 'stale', 8],
  ['강사 주민번호(동명이인)', 'nid', 16],
  ['보조 주민번호(동명이인)', 'sid', 16]
];
// 백업 엑셀: 기존 「월별 수업 일수」 양식과 같은 머리글 색(주강사 쪽 하늘색 / 보조강사 쪽 연노랑)
const BK_FILL_MAIN = 'FFDDEBF7',
  BK_FILL_SUB = 'FFFFF2CC',
  BK_FILL_ETC = 'FFE2EFDA';
$('eBackup').addEventListener('click', async () => {
  if (typeof ExcelJS === 'undefined') {
    alert('엑셀 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인하세요.');
    return;
  }
  const d = new Date(),
    w = new ExcelJS.Workbook();
  const font = { name: '맑은 고딕', size: 11 },
    thin = { style: 'thin', color: { argb: 'FF000000' } },
    med = { style: 'medium', color: { argb: 'FF000000' } };
  const center = { horizontal: 'center', vertical: 'middle' };
  const sheet = (name, cols, rows, fillOf) => {
    const ws = w.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
    cols.forEach((c, i) => {
      ws.getColumn(i + 1).width = c[2] + 2;
      const h = ws.getCell(1, i + 1);
      h.value = c[0];
      h.font = { ...font, bold: true };
      h.alignment = center;
      h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fillOf(c[1]) } };
      h.border = { top: med, bottom: med, left: i === 0 ? med : thin, right: i === cols.length - 1 ? med : thin };
    });
    ws.getRow(1).height = 30;
    rows.forEach((r, k) => {
      cols.forEach((c, i) => {
        const x = ws.getCell(k + 2, i + 1);
        x.value = c[1] === 'stale' ? (r.stale ? '확인필요' : '') : String(r[c[1]] ?? '');
        x.numFmt = '@'; // 텍스트 서식: 7,14,21 이나 주민번호가 숫자로 바뀌지 않게
        x.font = font;
        x.border = { top: thin, bottom: thin, left: thin, right: thin };
        x.alignment = ['addr', 'program', 'school'].includes(c[1]) ? { vertical: 'middle' } : center;
      });
      ws.getRow(k + 2).height = 22;
    });
  };
  const info = w.addWorksheet(BK_INFO);
  [
    ['항목', '값'],
    ['프로그램', '호서대학교 강사료·자문료 통합 처리 시스템 백업'],
    ['저장일시', d.toLocaleString('ko-KR')],
    ['작업 월', work.ym],
    ['강사 열 이름', work.mainLabel || '주강사'],
    ['사업명', work.proj || ''],
    [],
    ['※ 이 파일을 프로그램에 끌어다 놓으면 그대로 복원됩니다. 엑셀에서 내용을 고쳐도 되지만 시트 이름과 첫 줄(머리글)은 바꾸지 마세요.'],
    ['※ 주민번호·계좌번호가 들어 있으니 안전한 곳에 보관하세요.']
  ].forEach(r => {
    const row = info.addRow(r);
    row.font = font;
    row.eachCell(c => {
      c.numFmt = '@';
    });
  });
  info.getColumn(1).width = 16;
  info.getColumn(2).width = 42;
  info.getRow(1).font = { ...font, bold: true };
  sheet(BK_ROS, BK_ROS_COLS, work.roster, () => BK_FILL_MAIN);
  const months = Object.keys(work.lessons)
    .filter(k => work.lessons[k].length)
    .sort();
  months.forEach(k =>
    sheet(BK_LES + k, BK_LES_COLS, work.lessons[k], f => (f === 'stale' ? BK_FILL_ETC : /^s[A-Z]/.test(f) ? BK_FILL_SUB : BK_FILL_MAIN))
  );
  const btn = $('eBackup'),
    label = btn.textContent;
  busyBtn(btn);
  try {
    const buf = await w.xlsx.writeBuffer(),
      base = `강사료자료_백업_${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
    let bb = new Blob([buf], { type: XLSX_MIME }),
      name = base + '.xlsx';
    // 백업 키가 있으면 엑셀 파일을 통째로 암호화(.zip) — [복원]으로만 불러올 수 있음
    const enc = await bkEncWrap(bb, {
      app: 'hoseo-pay',
      kind: 'manual',
      format: 1,
      version: APP_VERSION,
      created: d.toISOString(),
      roster: work.roster.length,
      months: months.length
    });
    if (enc) {
      bb = enc;
      name = base + '_암호화.zip';
    }
    startDownload(bb, name);
    rememberSave(name, bb, 'dl');
    $('msg').textContent =
      `「${name}」(으)로 백업했습니다${enc ? '(백업 키로 암호화)' : ''} · 명부 ${work.roster.length}명 · ${months.length}개월 수업`;
  } catch (e) {
    console.error(e);
    $('msg').textContent = '백업하지 못했습니다: ' + (e.message || e);
  } finally {
    btn.textContent = label;
    btn.disabled = false;
  }
});
// 암호화된 수기 입력 백업(.zip) 불러오기: keyText = 키 입력 칸에 넣은 키(없으면 이 PC의 키)
async function manRestoreZip(f, keyText) {
  try {
    if (noZip()) return;
    const zip = await JSZip.loadAsync(await f.arrayBuffer());
    if (!zip.file('backup.enc')) {
      $('msg').textContent = zip.file('backup.json')
        ? '데이터 백업 파일입니다 — 왼쪽 아래 [데이터 백업·복원]에서 복원하세요.'
        : '이 프로그램의 백업 파일이 아닙니다.';
      return;
    }
    const r = await bkDecryptZip(zip, f, keyText, 'manual');
    if (!r) return;
    if (r.info.kind !== 'manual') {
      bkMsg('데이터 백업 파일입니다 — 아래 「복원」의 [백업 파일 선택]으로 복원하세요.', true);
      return;
    }
    if ($('bkDlg').open) $('bkDlg').close();
    const w2 = XLSX.read(new Uint8Array(r.ab), { type: 'array' });
    if (!isBackupWb(w2)) throw new Error('수기 입력 백업 내용이 아닙니다');
    applyRestored(backupWbToWork(w2));
  } catch (e) {
    console.error(e);
    if ($('bkDlg').open) bkMsg('복원하지 못했습니다: ' + (e.message || e), true);
    else $('msg').textContent = '백업 파일을 불러오지 못했습니다: ' + (e.message || e);
  }
}
const isBackupWb = wbk => wbk.SheetNames.includes(BK_INFO) && wbk.SheetNames.includes(BK_ROS);
function backupWbToWork(wbk) {
  const rowsOf = n => XLSX.utils.sheet_to_json(wbk.Sheets[n], { header: 1, raw: false, defval: '' });
  const read = (n, cols) => {
    const rows = rowsOf(n),
      h = T(rows[0] || []);
    return rows
      .slice(1)
      .filter(r => r.some(c => exactName(c)))
      .map(r => {
        const o = {};
        cols.forEach(c => {
          let k = h.indexOf(c[0]);
          if (k < 0 && c[1] === 'per') k = h.indexOf('회당차수'); // 예전 백업 파일 호환
          const v = k >= 0 ? exactName(r[k]) : '';
          if (c[1] === 'stale') {
            if (v) o.stale = true;
          } else o[c[1]] = v;
        });
        return o;
      });
  };
  const kv = new Map(rowsOf(BK_INFO).map(r => [exactName(r[0]), exactName(r[1])]));
  const w = {
    ym: kv.get('작업 월') || '',
    mainLabel: kv.get('강사 열 이름') || '주강사',
    proj: kv.get('사업명') || '',
    roster: read(BK_ROS, BK_ROS_COLS),
    lessons: {}
  };
  w.roster.forEach(r => {
    r.jumin = r.jumin.replace(/[^\d]/g, '');
    if (r.jumin && r.jumin.length < 13) r.jumin = r.jumin.padStart(13, '0');
  });
  wbk.SheetNames.forEach(n => {
    const m = n.match(/(\d{4}-\d{2})\s*$/);
    if (n.startsWith(BK_LES.trim()) && m) w.lessons[m[1]] = read(n, BK_LES_COLS);
  });
  if (!/^\d{4}-\d{2}$/.test(w.ym)) w.ym = Object.keys(w.lessons).sort().pop() || prevYM();
  return w;
}
function applyRestored(w) {
  const months = Object.keys(w.lessons).length;
  if (
    (work.roster.length || Object.keys(work.lessons).length) &&
    !confirm(`지금 입력된 자료(명부 ${work.roster.length}명)를 백업 파일 내용(명부 ${w.roster.length}명, ${months}개월 수업)으로 바꿀까요?`)
  )
    return;
  work = { ym: prevYM(), mainLabel: '주강사', proj: '', ...w };
  saveWork();
  if (wb && srcInternal) applyInternal();
  if (mode !== 'edit') setMode('edit');
  render();
  $('msg').textContent = `백업 파일을 불러왔습니다 · 명부 ${work.roster.length}명 · ${months}개월 수업`;
}
$('eRestore').addEventListener('click', () => $('eFile').click());
$('eFile').addEventListener('change', e => {
  if (e.target.files[0]) loadFiles(e.target.files);
  e.target.value = '';
});
function restoreWork(f) {
  const r = new FileReader();
  r.onload = () => {
    let o;
    try {
      o = JSON.parse(r.result);
    } catch (err) {
      alert('백업 파일을 읽지 못했습니다.');
      return;
    }
    const w = o && o.work;
    if (!w || !Array.isArray(w.roster) || typeof w.lessons !== 'object') {
      alert('이 프로그램의 백업 파일이 아닙니다.');
      return;
    }
    applyRestored(w);
  };
  r.readAsText(f);
}

/* --- 기존 엑셀에서 가져오기 --- */
function importExcelFile(f) {
  if (!/\.(xlsx|xls|xlsm)$/i.test(f.name)) {
    $('msg').textContent = '엑셀 파일(.xlsx, .xlsm, .xls)만 가져올 수 있습니다.';
    return;
  }
  const r = new FileReader();
  r.onload = ev => {
    let w2;
    try {
      w2 = XLSX.read(new Uint8Array(ev.target.result), { type: 'array' });
    } catch (err) {
      $('msg').textContent = '파일을 읽지 못했습니다.';
      return;
    }
    if (isPayTemplate(w2)) {
      setPayTemplate(ev.target.result, f.name, w2, true);
      return;
    }
    if (isBackupWb(w2)) {
      applyRestored(backupWbToWork(w2));
      return;
    }
    importFromWb(w2, f.name);
  };
  r.readAsArrayBuffer(f);
}
function importFromWb(wbk, fname) {
  const rowsOf = n => XLSX.utils.sheet_to_json(wbk.Sheets[n], { header: 1, raw: false, defval: '' });
  const all = wbk.SheetNames.map(n => ({ n, rows: rowsOf(n) }));
  const daysS = all.find(s => findDaysHeader(s.rows) >= 0);
  const infoS = all.find(s => s !== daysS && findInfoHeader(s.rows) >= 0);
  if (!daysS && !infoS) {
    alert('이 파일에서 「강사 정보」나 「월별 수업 일수」 시트를 찾지 못했습니다.');
    return;
  }

  const people = [];
  if (infoS) {
    const hi = findInfoHeader(infoS.rows),
      t = T(infoS.rows[hi]);
    const fi = re => t.findIndex(c => re.test(c));
    const iN = t.indexOf('강사명'),
      iTel = fi(/연락처|전화|핸드폰|휴대/),
      iJ = fi(/주민/),
      iB = fi(/은행/),
      iA = fi(/계좌/),
      iAd = fi(/주소/);
    const lastHead = t.reduce((a, c, k) => (c ? k : a), 0);
    for (let i = hi + 1; i < infoS.rows.length; i++) {
      const r = infoS.rows[i];
      if (!/^\d+$/.test(String(r[0]).trim())) {
        if (people.length) break;
        continue;
      }
      const name = exactName(r[iN]);
      if (!hasName(name)) continue;
      let addr = iAd >= 0 ? exactName(r[iAd]) : '';
      if (!addr) {
        // 표 오른쪽 원본 칸(이름·주민번호·연락처·은행·계좌·주소)의 마지막 칸
        const j = r.findIndex((c, k) => k > lastHead && exactName(c) === name);
        if (j >= 0) {
          const tail = r
            .slice(j + 1)
            .map(exactName)
            .filter(Boolean);
          const last = tail[tail.length - 1] || '';
          if (/[가-힣]/.test(last) && /\d/.test(last) && last.length > 8) addr = last.replace(/\s*\r?\n\s*/g, ' ');
        }
      }
      people.push({
        name,
        tel: iTel >= 0 ? exactName(r[iTel]) : '',
        jumin: iJ >= 0 ? String(r[iJ]).replace(/[^\d]/g, '') : '',
        bank: iB >= 0 ? exactName(r[iB]) : '',
        acct: iA >= 0 ? exactName(r[iA]) : '',
        addr
      });
    }
  }
  const les = [];
  let mainLabel = null;
  if (daysS) {
    const hi = findDaysHeader(daysS.rows),
      head = T(daysS.rows[hi]);
    const iTot1 = head.findIndex(c => c.startsWith('총액')),
      mainEnd = iTot1 >= 0 ? iTot1 : 8;
    const iSub = head.findIndex((c, k) => k > mainEnd && c === '보조강사');
    const subEnd = iSub > 0 ? head.findIndex((c, k) => k > iSub && c.startsWith('총액')) : -1;
    const fin = (nm, a, b) => {
      for (let k = a; k <= b; k++) if (head[k] === nm) return k;
      return -1;
    };
    const iN = mainNameIdx(head),
      g = (r, k) => (k >= 0 ? exactName(r[k]) : '');
    mainLabel = head[iN] === '보조강사' ? '보조강사' : '주강사';
    const M = {
      school: fin('학교명', 0, mainEnd),
      program: fin('프로그램', 0, mainEnd),
      dates: fin('일자', 0, mainEnd),
      time: fin('시간', 0, mainEnd),
      amt: fin('금액', 0, mainEnd),
      cha: fin('차수', 0, mainEnd)
    };
    const S = subEnd > iSub ? { dates: fin('일자', iSub, subEnd), time: fin('시간', iSub, subEnd), amt: fin('금액', iSub, subEnd) } : null;
    for (let i = hi + 1; i < daysS.rows.length; i++) {
      const r = daysS.rows[i],
        first = String(r[0]).trim();
      if (!/^\d+$/.test(first)) {
        if (first === '합계' || les.length) break;
        continue;
      }
      if (!hasName(r[iN])) continue;
      const dates = g(r, M.dates),
        time = g(r, M.time),
        nD = dateList(dates).length,
        cha = toNum(g(r, M.cha));
      const per0 = nD && cha && Number.isInteger(cha / nD) ? cha / nD : 0;
      const o = {
        name: exactName(r[iN]),
        school: g(r, M.school),
        program: g(r, M.program),
        dates,
        time,
        amt: String(toNum(g(r, M.amt)) || ''),
        per: per0 && per0 !== derivePer(time) ? String(per0) : '',
        sName: '',
        sDates: '',
        sTime: '',
        sAmt: ''
      };
      if (S && hasName(r[iSub])) {
        o.sName = exactName(r[iSub]);
        const sd = g(r, S.dates),
          st = g(r, S.time);
        o.sDates = sd && sd !== dates ? sd : '';
        o.sTime = st && st !== time ? st : '';
        o.sAmt = String(toNum(g(r, S.amt)) || '');
      }
      les.push(o);
    }
  }
  const hay = fname + ' ' + wbk.SheetNames.join(' ');
  const mm = hay.match(/(\d{1,2})\s*월/),
    yy = hay.match(/(20\d\d)/);
  let { y, m } = ymParts();
  if (mm && +mm[1] >= 1 && +mm[1] <= 12) m = +mm[1];
  if (yy) y = +yy[1];
  const ym = `${y}-${pad2(m)}`,
    old = (work.lessons[ym] || []).length;
  if (
    !confirm(
      `「${fname}」에서 강사 ${people.length}명, 수업 ${les.length}건을 찾았습니다.\n${y}년 ${m}월 자료로 가져올까요?` +
        (old && les.length ? `\n(이미 입력된 ${m}월 수업 ${old}건은 이 내용으로 바뀝니다)` : '') +
        '\n\n연도·월이 다르면 가져온 뒤 위 칸에서 고칠 수 있습니다.'
    )
  )
    return;
  // 명부: 주민번호가 같으면 그 사람 갱신, 이름이 같고 주민번호가 다르면 동명이인으로 추가
  let added = 0,
    updated = 0;
  people.forEach(pn => {
    const byJ = pn.jumin ? work.roster.find(r => jkey(r.jumin) === pn.jumin) : null;
    const same = work.roster.filter(r => exactName(r.name) === pn.name);
    const ex = byJ || (same.length === 1 && (!pn.jumin || !jkey(same[0].jumin)) ? same[0] : null);
    if (ex) {
      ['tel', 'jumin', 'bank', 'acct', 'addr'].forEach(k => {
        if (pn[k]) ex[k] = pn[k];
      });
      updated++;
    } else {
      work.roster.push(pn);
      added++;
    }
  });
  work.roster = work.roster.filter(r => hasName(r.name) || r.jumin || r.acct);
  if (les.length) {
    work.ym = ym;
    work.lessons[ym] = les;
    if (mainLabel) work.mainLabel = mainLabel;
  }
  if (!exactName(work.proj)) work.proj = guessGroup(fname).group || '';
  saveWork();
  if (hasLessons()) applyInternal();
  render();
  $('msg').textContent =
    `가져왔습니다 · 명부 추가 ${added}명 / 갱신 ${updated}명 · ${y}년 ${m}월 수업 ${les.length}건 — 이제 이 엑셀 파일 없이 작업할 수 있습니다.`;
}
