/* --- 예전 「수기 입력 › 백업」 파일 읽기 (백업 · 복원 단추는 2026-12-22에 없앰 — 백업은 「데이터 백업·복원」과 DB 동기화로) --- */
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
// 예전 수기 백업 내용(엑셀 파일의 바이트) → 지금 수기 입력 기안에 불러옴. 「데이터 백업·복원」 창(24 bkRestore)과 끌어다 놓기에서 부름
function manRestoreBuf(ab) {
  const w2 = XLSX.read(new Uint8Array(ab), { type: 'array' });
  if (!isBackupWb(w2)) throw new Error('수기 입력 백업 내용이 아닙니다');
  if ($('bkDlg').open) $('bkDlg').close();
  applyRestored(backupWbToWork(w2));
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
    if ($('bkDlg').open) $('bkDlg').close();
    applyRestored(w);
  };
  r.readAsText(f);
}
