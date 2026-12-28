/* =====================================================================
   등록한 신청서 자료 → 화면용 표(메모리 엑셀 「강사 정보」「월별 수업 일수」) · 지급신청서(증빙) 줄
   사람 묶기(aiswPersons) → 표 만들기(buildAiswWb) → 적용(applyAisw · refreshAisw · maybeApplyAisw) / 증빙 줄(buildAppRowsAisw · buildAppFeeRows)
   ===================================================================== */
/* --- 사람 묶기: 주민번호가 같으면 같은 사람, 이름이 같고 주민번호가 다르면 동명이인 --- */
function aiswPersons(apps) {
  const valid = new Map(); // 이름 → 올바른(13자리) 주민번호들
  apps.forEach(a => {
    if (a.jumin.length === 13) {
      if (!valid.has(a.name)) valid.set(a.name, new Set());
      valid.get(a.name).add(a.jumin);
    }
  });
  const byJ = new Map(),
    byN = new Map(),
    list = [];
  const mk = (a, j) => {
    const p = { name: a.name, jumin: j, tel: '', bank: '', acct: '', addr: '', apps: [], notes: new Set() };
    list.push(p);
    return p;
  };
  apps.forEach(a => {
    let p;
    const vs = valid.get(a.name);
    const j = a.jumin.length === 13 ? a.jumin : vs && vs.size === 1 ? [...vs][0] : ''; // 주민번호를 잘못 적은 신청서는 같은 이름의 올바른 번호에 붙임
    if (j) {
      p = byJ.get(j);
      if (!p) {
        p = mk(a, j);
        byJ.set(j, p);
      }
    } else {
      const k = a.name + '|' + a.jumin;
      p = byN.get(k);
      if (!p) {
        p = mk(a, a.jumin);
        byN.set(k, p);
      }
    }
    if (j && j !== a.jumin) p.notes.add('개인식별번호가 신청서마다 다름');
    if (a.name !== p.name) p.notes.add('이름 표기가 신청서마다 다름');
    if (a.acct && p.acct && a.acct !== p.acct) p.notes.add('계좌번호가 신청서마다 다름');
    ['tel', 'bank', 'acct', 'addr'].forEach(k => {
      if (!p[k] && a[k]) p[k] = a[k];
    });
    p.apps.push(a);
  });
  const g = new Map();
  list.forEach(p => {
    if (!g.has(p.name)) g.set(p.name, []);
    g.get(p.name).push(p);
  });
  g.forEach((arr, n) => {
    if (arr.length === 1) arr[0].key = n;
    else
      arr.forEach((p, i) => {
        p.key = n + MARK.repeat(i + 1);
      });
  });
  list.forEach(p => {
    p.tot = p.apps.reduce((s, a) => s + a.amt, 0);
    p.apps.sort((a, b) => (a.dates[0] || 0) - (b.dates[0] || 0) || a.program.localeCompare(b.program, 'ko'));
  });
  return list.sort((a, b) => dn(a.key).localeCompare(dn(b.key), 'ko') || a.key.length - b.key.length);
}

/* --- 신청서 자료 → 기존과 같은 모양의 엑셀(메모리): 「강사 정보」「월별 수업 일수」 --- */
function buildAiswWb() {
  const all = curApps(),
    apps = all.filter(a => !a.fee),
    feeApps = all.filter(a => a.fee);
  const people = aiswPersons(apps),
    pOf = new Map();
  const feePeople = feePeopleNow(); // 자문료는 자문료 탭(등록·일괄등록·신청서(증빙)·인력 등록)에서만
  people.forEach(p => p.apps.forEach(a => pOf.set(a, p)));
  const info = [
    ['연번', '강사명', '연락처', '주민번호', '은행명', '계좌번호', '청구액', '취득신고', '검증', '수업일', '수업일수', '서류제출', '주소']
  ];
  let sum = 0;
  people.forEach((p, i) => {
    const ds = [...new Set(p.apps.flatMap(a => a.dates))].sort((a, b) => a - b);
    const bad = p.notes.size || p.apps.some(a => a.notes.length);
    sum += p.tot;
    info.push([
      String(i + 1),
      p.key,
      p.tel,
      p.jumin,
      p.bank,
      p.acct,
      fmtN(p.tot),
      fmtN(p.tot),
      bad ? '확인' : '정상',
      ds.join(','),
      String(ds.length),
      '',
      p.addr
    ]);
  });
  info.push(['합계', '', '', '', '', '', fmtN(sum), fmtN(sum)]);

  // 같은 학교·프로그램·일자의 주강사와 보조강사를 한 줄로
  const W = lesW(); // 강사 · 장소 · 프로그램 칸 이름은 사업의 수업 자료 모양(00b)대로
  const days = [['연번', W.main, W.place, W.prog, '일자', '시간', '금액', '차수', '총액', '보조강사', '일자', '시간', '금액', '차수', '총액']];
  const units = apps.flatMap(a => (a.segs && a.segs.length ? a.segs.map((s, k) => ({ ...s, name: a.name, id: a.id + '#' + k, _app: a })) : [a]));
  const sorted = [...units].sort(
    (a, b) =>
      a.place.localeCompare(b.place, 'ko') ||
      a.program.localeCompare(b.program, 'ko') ||
      (a.dates[0] || 0) - (b.dates[0] || 0) ||
      a.name.localeCompare(b.name, 'ko')
  );
  const groups = new Map();
  sorted.forEach(a => {
    const k = [hwNorm(a.place), a.program.replace(/[\s\[\]]/g, ''), a.dates.join(',')].join('|');
    if (!groups.has(k)) groups.set(k, { M: [], S: [] });
    groups.get(k)[a.role === '보조강사' ? 'S' : 'M'].push(a);
  });
  let cha = 0,
    tot = 0,
    sCha = 0,
    sTot = 0,
    n = 0;
  const noOf = new Map();
  const part = a => (a ? [pOf.get(a._app || a).key, a.dates.join(','), a.time, fmtN(a.unit), appFmtNum(a.cha), fmtN(a.amt)] : null);
  groups.forEach(g => {
    for (let i = 0; i < Math.max(g.M.length, g.S.length); i++) {
      const M = g.M[i],
        S = g.S[i],
        any = M || S,
        pm = part(M),
        ps = part(S);
      n++;
      if (M) {
        cha += M.cha;
        tot += M.amt;
        noOf.set(M.id, n);
        if (M._app && !noOf.has(M._app.id)) noOf.set(M._app.id, n);
      }
      if (S) {
        sCha += S.cha;
        sTot += S.amt;
        noOf.set(S.id, n);
        if (S._app && !noOf.has(S._app.id)) noOf.set(S._app.id, n);
      }
      days.push([
        String(n),
        pm ? pm[0] : '-',
        any.place,
        any.program,
        ...(pm ? pm.slice(1) : ['', '', '', '', '']),
        ...(ps || ['', '', '', '', '', ''])
      ]);
    }
  });
  const anySub = units.some(a => a.role === '보조강사');
  days.push(['합계', '', '', '', '', '', '', appFmtNum(cha), fmtN(tot), '', '', '', '', anySub ? appFmtNum(sCha) : '', anySub ? fmtN(sTot) : '']);

  const w = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet(info), '강사 정보');
  XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet(days), '월별 수업 일수');
  // 신청서 → 「월별 수업 일수」 시트의 행 번호 (체크 해제 연동용)
  const rowOf = new Map(),
    dr = XLSX.utils.sheet_to_json(w.Sheets['월별 수업 일수'], { header: 1, raw: false, defval: '' });
  const idxOfNo = new Map(dr.map((r, i) => [String(r[0]).trim(), i]));
  noOf.forEach((no, id) => rowOf.set(id, idxOfNo.get(String(no))));
  return { w, sig: 'aisw' + JSON.stringify([info, days]), people, feePeople, rowOf, n: all.length, nFee: feeApps.length };
}
function applyAisw() {
  const { y, m } = aiswYM();
  const b = buildAiswWb();
  wb = b.w;
  srcHwp = true;
  srcInternal = false;
  aiswBuilt = b;
  clearAutoFname();
  if (b.sig !== lastSig) {
    excluded = new Set();
    linkedOff = new Set();
    forcedOn = new Set();
    noteMemo = {};
    lastSig = b.sig;
  }
  loadedFname = `${y}년 ${m}월 ${bizCfg().word} 강사료.xlsx`;
  singleText = `지급신청서 자료 (${y}년 ${m}월 · 신청서 ${b.n}건 · 강사 ${b.people.length}명${b.nFee ? ` · 자문료 ${b.feePeople.length}명(자문료 탭)` : ''}) — 적용 중`;
  $('sheet').innerHTML = wb.SheetNames.map(s => `<option>${s}</option>`).join('');
  defaultTitles();
  ymSync(y, m);
}
function dropAiswWb() {
  if (!srcHwp) return;
  wb = null;
  srcHwp = false;
  aiswBuilt = null;
  lastSig = '';
  singleText = '';
  loadedFname = '';
  $('sheet').innerHTML = '';
  excluded = new Set();
  linkedOff = new Set();
  forcedOn = new Set();
  noteMemo = {};
}
// 신청서 자료가 바뀌었을 때: 이 달 신청서가 있으면 표를 다시 만들고, 없으면 비움
function refreshAisw() {
  if (curApps().length) {
    if (srcHwp || !wb) applyAisw();
  } else dropAiswWb();
}
// 다른 탭으로 갈 때: 신청서 자료를 쓰는 중이거나 불러온 엑셀이 없으면 신청서 자료로 작업
function hwpUsable() {
  return curApps().some(a => bizApp() || !a.fee);
} // 강사료 표로 만들 신청서가 있는지 (초등돌봄·교육은 자문료만 있으면 아님)
function maybeApplyAisw() {
  if (aiswLoaded && (srcHwp || !wb) && hwpUsable()) applyAisw();
}

/* --- 대량청구 신청서(증빙): 신청서 1건당 1줄 (이름순), 체크 해제한 사람·수업은 제외 --- */
function buildAppRowsAisw() {
  const info = captureInfoRows();
  if (!info || !aiswBuilt) return null;
  const iN = info.cols.indexOf('강사명');
  const on = new Set((info.raw || []).map(r => String(r[iN] ?? '').trim()));
  const sn = pickSheet('days');
  const rowOn = a => {
    const key = 'days|' + sn + '|' + aiswBuilt.rowOf.get(a.id);
    return !excluded.has(key) || linkedOff.has(key);
  };
  const rows = [],
    issues = [];
  aiswBuilt.people.forEach(p => {
    if (!on.has(p.key)) return;
    p.apps.forEach(a => {
      if (!rowOn(a) || !(a.amt > 0)) return;
      const notes = [...a.notes, ...p.notes];
      rows.push({
        no: rows.length + 1,
        name: p.key,
        org: a.org || a.place,
        jumin: p.jumin,
        tel: a.tel || p.tel,
        addr: fmtAddr(a.addr || p.addr),
        content: a.content,
        basis: a.basisText,
        bank: a.bank || p.bank,
        acct: a.acct || p.acct,
        holder: dn(p.key),
        amt: a.amt,
        segSum: a.calc,
        notes,
        fixedOrg: true,
        src: a
      });
      if (notes.length) issues.push(`${p.name}: ${notes.join(', ')}`);
    });
  });
  return { rows, issues };
}
// 자문료 신청서(증빙): 등록한 자문료 신청서 1건당 1줄
function buildAppFeeRows() {
  const rows = [],
    issues = [];
  feePeopleNow().forEach(p =>
    p.apps.forEach(a => {
      if (!(a.amt > 0)) return;
      const notes = [...a.notes, ...p.notes];
      rows.push({
        no: rows.length + 1,
        name: p.key,
        org: a.org || a.place,
        jumin: p.jumin,
        tel: a.tel || p.tel,
        addr: fmtAddr(a.addr || p.addr),
        content: a.content,
        basis: a.basisText,
        bank: a.bank || p.bank,
        acct: a.acct || p.acct,
        holder: dn(p.key),
        amt: a.amt,
        segSum: a.calc,
        notes,
        fixedOrg: true,
        src: a
      });
      if (notes.length) issues.push(`${p.name}(${a.kind}): ${notes.join(', ')}`);
    })
  );
  return { rows, issues };
}
