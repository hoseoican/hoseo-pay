/* =====================================================================
   강사 인적사항·월별 출강 내역: 고른 다른 기안에 같은 강사가 있으면 지출증빙용으로 덧붙임
   - 고르는 곳: 「다른 기안 강사료 합산」 목록(insXDraw, 보험료 집계와 같은 선택 insXSel)
   - 다른 기안 자료: insXCache ← insGianLoad(금액 amt · 수업 줄 les). 같은 사람은 sameName으로 비교
   - 선택은 두 기안이 서로(한쪽에서 고르거나 풀면 다른 쪽도). 각 기안의 수업·금액은 고치지 않고 보여 주고 저장할 때만 합산
   - 함께 지급(12-16): 같은 달 여러 기안에 나온 강사는 한 달 치를 합쳐 한 번에 지급(보험료가 합산 금액 기준이어야 해서)
     인적사항 청구액·취득신고 = 한 달 합산(→ 대량청구·지급신청서·인력 등록도 합산), 줄 아래 기안별 금액
     먼저 지급 청구를 저장한 기안이 합산 지급 → 그 기록의 줄에 jointPaid(기안별 몫), 처리 현황 기록은 기안별 몫으로 나눔
     나중 기안은 그 강사를 지급 파일에서 뺌(captureInfoRows → xgPayInfo), 저장하면 그 기안 기록에 몫 줄(jointBy)을 넣음
     다른 기안에 따로 「지출 완료」한 기록이 있으면 합치지 않음(xgPairOk). 지급 청구만 저장한(미지출) 기록은 합산 지급 때 몫 줄로 바꿈
     출강 내역: 같은 강사의 다른 기안 수업을 목록 안(그 강사 줄 바로 아래)에 끼워 넣고 합계에 포함(xgDaysMerge)
   - 자료 → 화면(HTML) → 엑셀 → 지급·기록 순. renderSheet(05)·fillInfoSheet(04)·fillDaysSheet(03)·captureInfoRows(07)·histAdd(20)이 부름
   ===================================================================== */

/* ---------- 자료: 수업 줄 ---------- */
// 월별 수업 일수 시트(rows = sheet_to_json header:1) → 수업 줄(주강사·보조강사 각각). skip(i): 뺄 행
function daysSheetLines(rows, skip) {
  const hi = findDaysHeader(rows);
  if (hi < 0) return [];
  const head = T(rows[hi]);
  const iTot1 = head.findIndex(c => c.startsWith('총액')),
    mainEnd = iTot1 >= 0 ? iTot1 : 8;
  const iSub = head.findIndex((c, k) => k > mainEnd && c === '보조강사');
  const subEnd = iSub > 0 ? head.findIndex((c, k) => k > iSub && c.startsWith('총액')) : -1;
  const findIn = (name, a, b) => {
    for (let k = a; k <= b; k++) if (head[k] === name) return k;
    return -1;
  };
  const iSch = head.findIndex((c, k) => k < mainEnd && /학교|기관|장소/.test(c)),
    iProg = head.indexOf('프로그램');
  const part = (role, iN, a, b) => ({
    role,
    iN,
    iA: findIn('금액', a, b),
    iC: findIn('차수', a, b),
    iD: findIn('일자', a, b),
    iTm: findIn('시간', a, b),
    iT: b
  });
  const parts = [part('주강사', mainNameIdx(head), 0, mainEnd)];
  if (iSub > 0 && subEnd > iSub) parts.push(part('보조강사', iSub, iSub, subEnd));
  const txt = (r, i) => (i >= 0 ? String(r[i] ?? '').trim() : '');
  const out = [];
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i],
      first = String(r[0]).trim();
    if (!/^\d+$/.test(first)) {
      if (first === '합계') break;
      continue;
    }
    if (skip && skip(i)) continue;
    parts.forEach(pt => {
      if (pt.iN < 0) return;
      const nm = exactName(r[pt.iN]);
      if (!nm || nm === '-') return;
      const unit = pt.iA >= 0 ? toNum(r[pt.iA]) : 0,
        hrs = pt.iC >= 0 ? toNum(r[pt.iC]) : 0,
        amt = toNum(r[pt.iT]) || unit * hrs;
      if (amt)
        out.push({ name: nm, role: pt.role, school: txt(r, iSch), prog: txt(r, iProg), dates: txt(r, pt.iD), time: txt(r, pt.iTm), unit, hrs, amt });
    });
  }
  return out;
}
// 엑셀 책(다른 기안 파일)의 월별 수업 일수 시트 → 수업 줄
function wbDaysLines(wbk) {
  const rowsOf = n => XLSX.utils.sheet_to_json(wbk.Sheets[n], { header: 1, raw: false, defval: '' });
  const ok = wbk.SheetNames.filter(n => findDaysHeader(rowsOf(n)) >= 0);
  const sn = ok.find(n => NAME_RE.days.test(n)) || ok[0];
  return sn ? daysSheetLines(rowsOf(sn)) : [];
}
// 수기 수업 하나 → 수업 줄(주강사·보조강사)
function lesLines(L) {
  const c = lesCalc(L),
    base = { school: L.school || '', prog: L.program || '' },
    out = [];
  if (hasName(L.name))
    out.push({ ...base, name: exactName(L.name), role: '주강사', dates: L.dates || '', time: L.time || '', unit: amtOf(L), hrs: c.cha, amt: c.tot });
  if (c.hasSub)
    out.push({ ...base, name: exactName(L.sName), role: '보조강사', dates: c.sDates, time: c.sTime, unit: sAmtOf(L), hrs: c.sCha, amt: c.sTot });
  return out.filter(l => l.amt);
}

/* ---------- 자료: 이 기안 강사와 같은 사람 ---------- */
// keys(sameName 집합) 중 고른 다른 기안에도 있는 사람 → [{g 기안, src 출처, amt, les 그 사람 수업 줄}]
function xgOthers(keys) {
  const m = new Map();
  if (!keys.size) return m;
  m.blocked = []; // 다른 기안에 따로 지급한 기록이 있어 합치지 않은 강사
  insXPicked().forEach(o =>
    o.byKey.forEach((amt, k) => {
      if (!keys.has(k)) return;
      if (!xgPairOk(o.name, k)) return m.blocked.push({ k, g: o.name, amt });
      if (!m.has(k)) m.set(k, []);
      const has = set => [...((o.extra || {})[set] || [])].some(n => sameName(n) === k);
      m.get(k).push({ g: o.name, src: o.src, amt, sub: has('sub') && !has('main'), les: (o.les || []).filter(l => sameName(l.name) === k) }); // sub: 그 기안에서 보조강사로만
    })
  );
  return m;
}
const xgPartsText = (self, others) => `${gianCurName() || '이 기안'} ${fmtN(self)} + ${others.map(o => `${o.g} ${fmtN(o.amt)}`).join(' + ')}`;
const xgTotal = (self, others) => self + others.reduce((a, o) => a + o.amt, 0);

// 강사 인적사항: 같은 강사 줄의 청구액·취득신고를 한 달 합산으로 바꾸고(지급까지) r._xg = {name, own, parts, tot, paidBy}
// own = 이 기안 청구액(차감 반영). 다른 기안 지출에 이미 함께 지급된 강사는 paidBy(지급 파일에서 뺌, 증빙은 합산 그대로)
function xgInfoApply(data, cols) {
  const iN = cols.indexOf('강사명'),
    iC = cols.findIndex(c => /청구액/.test(c)),
    amtCols = cols.map((c, k) => (/청구액|취득신고/.test(c) ? k : -1)).filter(k => k >= 0);
  if (iN < 0 || iC < 0) return null;
  const ot = xgOthers(new Set(data.map(r => sameName(r[iN])).filter(Boolean)));
  let extra = 0;
  data.forEach(r => {
    const k = sameName(r[iN]),
      o = ot.get(k);
    if (!o) return;
    const own = toNum(r[iC]),
      add = o.reduce((a, x) => a + x.amt, 0);
    r._xg = { name: exactName(r[iN]), own, parts: o.map(x => ({ g: x.g, amt: x.amt })), tot: own + add, paidBy: xgPaidBy(k) };
    amtCols.forEach(c => (r[c] = fmtN(toNum(r[c]) + add)));
    extra += add;
  });
  const blocked = (ot.blocked || []).map(b => {
    const r = data.find(x => sameName(x[iN]) === b.k);
    return `${r ? exactName(r[iN]) : b.k}(「${b.g}」 따로 지급 기록)`;
  });
  return { n: data.filter(r => r._xg).length, extra, blocked };
}
const xgNoteText = x => xgPartsText(x.own, x.parts) + (x.paidBy ? ` · 「${x.paidBy}」 지출에 함께 지급됨` : ' · 한 달 합산 지급');
// 강사 인적사항: 행(_k) → {name, tot, text} (줄 아래 기안별 금액)
function xgInfoNotes(data) {
  const notes = new Map();
  data.forEach(r => r._xg && notes.set(r._k, { name: r._xg.name, tot: r._xg.tot, text: xgNoteText(r._xg) }));
  return notes.size ? notes : null;
}

// 다른 기안 한 곳(xgOthers의 o)의 그 강사 수업 줄. 수업 줄이 없으면(처리 현황 기록만) 금액만 있는 한 줄(noLes)
const xgLinesOf = o =>
  o.les.length
    ? o.les
    : [
        {
          role: o.sub ? '보조강사' : '',
          school: `수업 내역 없음${o.src === '처리 현황 기록' ? '(처리 현황 기록)' : ''}`,
          prog: '',
          dates: '',
          time: '',
          unit: 0,
          hrs: 0,
          amt: o.amt,
          noLes: true
        }
      ];
// 지급신청서(산출근거·일시·장소)용: 이 기안 강사 이름들 → 고른 다른 기안의 그 강사 수업 줄(수업 내역이 있는 것만). Map(이 기안 이름 → lines)
function xgLessonsFor(names) {
  const byKey = new Map(names.map(n => [sameName(n), n])),
    out = new Map();
  xgOthers(new Set([...byKey.keys()].filter(Boolean))).forEach((arr, k) =>
    out.set(
      byKey.get(k),
      arr.flatMap(o => o.les)
    )
  );
  return out;
}
// 합계 아래 한 줄: tally = Map(기안 → {n, amt})
const xgFootText = tally => `다른 기안 같은 강사 수업 포함: ${[...tally].map(([g, t]) => `「${g}」 ${t.n}건 · ${fmtN(t.amt)}`).join(', ')}`;
const xgTally = (tally, g, amt) => {
  const t = tally.get(g) || { n: 0, amt: 0 };
  t.n++;
  t.amt += amt;
  tally.set(g, t);
};
// 피보험자격 취득신고(buildAcq): 고른 다른 기안의 같은 강사 수업을 그 강사 줄 아래에(날짜별 ○ 포함, 합계에 포함). 개인식별번호·연락처는 이 기안 값
function xgAcqMerge(out, nDays) {
  const keyOf = x => x._xgKey || sameName(x.name),
    ot = xgOthers(new Set(out.map(keyOf).filter(Boolean)));
  if (!ot.size) return null;
  const tally = new Map();
  ot.forEach((arr, k) =>
    arr.forEach(o =>
      xgLinesOf(o).forEach(l => {
        const base = out.find(x => keyOf(x) === k),
          ds = dateList(l.dates).filter(d => d <= nDays),
          per = ds.length && l.hrs && Number.isInteger(l.hrs / ds.length) ? l.hrs / ds.length : derivePer(l.time);
        const row = {
          name: base.name,
          school: l.school,
          program: l.prog,
          jumin: base.jumin,
          tel: base.tel,
          dates: l.dates,
          time: l.time,
          set: new Set(ds),
          unit: l.unit,
          per,
          cha: l.noLes ? '' : l.hrs,
          tot: l.amt,
          _xg: o.g,
          _xgKey: k,
          noLes: !!l.noLes
        };
        let pos = -1;
        out.forEach((x, i) => keyOf(x) === k && (pos = i));
        out.splice(pos + 1, 0, row);
        xgTally(tally, o.g, l.amt);
      })
    )
  );
  return { foot: xgFootText(tally) };
}

// 월별 출강 내역: 고른 다른 기안의 같은 강사 수업을 이 목록에 끼워 넣음(같은 강사 줄 바로 아래, 합계에 포함)
// 칸은 이 표에 맞춤: 주강사 수업 → 주강사 칸, 보조강사 수업 → 보조강사 칸(이 표에 없으면 주강사 칸에 「(보조)」)
// 줄에는 _k = 'xg…'(체크 없음, 늘 포함), _xg = 기안 이름, _xgKey = 같은 사람 열쇠, _xgNoLes = 수업 내역 없음(금액만)
// 돌려줌: {n 끼운 줄 수, foot 합계 아래 한 줄} — renderSheet(05)가 calcSums 전에 부름
function xgDaysMerge(cols, parts, data) {
  const p0 = parts[0],
    p1 = parts[1];
  if (!p0 || p0.iName < 0) return null;
  const keysOf = r => (r._xgKey ? [r._xgKey] : parts.map(p => sameName(r[p.iName])).filter(k => k && k !== '-'));
  const ot = xgOthers(new Set(data.flatMap(keysOf)));
  if (!ot.size) return null;
  const at = (re, a, b) => cols.findIndex((c, k) => k >= a && k <= b && re.test(c));
  const slot = (p, a) => ({
    n: p.iName,
    d: at(/^일자$/, a, p.iTot),
    tm: at(/^시간$/, a, p.iTot),
    daily: at(/^일일차시$/, a, p.iTot),
    a: p.iAmt,
    c: p.iCha,
    t: p.iTot
  });
  const S0 = slot(p0, 0),
    S1 = p1 ? slot(p1, p1.iName) : null,
    I = { no: at(/^연번$/, 0, p0.iTot), sch: at(/학교|기관|장소/, 0, p0.iTot), prog: at(/^프로그램$/, 0, p0.iTot) };
  const nameOf = k => {
    const r = data.find(x => keysOf(x).includes(k)),
      p = r && parts.find(q => sameName(r[q.iName]) === k);
    return p ? exactName(r[p.iName]) : k;
  };
  const tally = new Map();
  let n = 0;
  ot.forEach((arr, k) =>
    arr.forEach(o => {
      const name = nameOf(k),
        lines = xgLinesOf(o);
      lines.forEach(l => {
        const sub = l.role === '보조강사',
          S = sub && S1 ? S1 : S0,
          c = cols.map(() => ''),
          set = (i, v) => i >= 0 && (c[i] = v),
          nd = dateList(l.dates).length;
        set(I.no, '1'); // 연번은 renderSheet가 다시 매김
        set(I.sch, l.school);
        set(I.prog, l.prog);
        set(S.n, name + (sub && !S1 ? ' (보조)' : ''));
        set(S.d, l.dates);
        set(S.tm, l.time);
        set(S.daily, nd && l.hrs ? String(Math.round((l.hrs / nd) * 10) / 10) : '');
        set(S.a, l.unit ? fmtN(l.unit) : '');
        set(S.c, l.hrs ? String(l.hrs) : '');
        set(S.t, fmtN(l.amt));
        Object.assign(c, { _k: 'xg' + n++, _xg: o.g, _xgKey: k, _xgNoLes: !!l.noLes });
        let pos = -1;
        data.forEach((r, i) => keysOf(r).includes(k) && (pos = i));
        data.splice(pos + 1, 0, c);
        xgTally(tally, o.g, l.amt);
      });
    })
  );
  return { n, foot: xgFootText(tally) };
}

/* ---------- 화면(HTML) ---------- */
const XG_INFO_TITLE = '같은 달 다른 기안 같은 강사 · 한 달 합산 내역 (청구액·취득신고는 합산 금액)';
// n: 표 칸 수(날인 칸 포함), lead: 왼쪽 체크 칸(화면), h: 행 높이(mm)
function xgInfoNoteHtml(note, n, lead, h) {
  return `<tr class="xg-note" style="height:${h}mm">${lead}<td colspan="${n}">${esc(note.text)}</td></tr>`;
}
// 출강 내역 합계 아래 한 줄(어느 기안 수업이 몇 건 들어갔는지)
const xgDaysFootHtml = (foot, n, lead, h) => `<tr class="xg-foot" style="height:${h}mm">${lead}<td colspan="${n}">${esc(foot)}</td></tr>`;

/* ---------- 엑셀 ---------- */
// r: 쓸 첫 행(빈 줄 하나 띄움) → 다음 행 번호를 돌려줌
function xgXlsxText(ws, r, nC, text, font, fill) {
  ws.mergeCells(r, 1, r, nC);
  const c = ws.getCell(r, 1);
  c.value = text;
  c.font = font;
  c.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
  if (fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } };
  ws.getRow(r).height = 18;
  return r + 1;
}
function xgInfoXlsx(ws, r, notes, nC, font) {
  if (!notes || !notes.length) return r;
  r = xgXlsxText(ws, r + 1, nC, XG_INFO_TITLE, { ...font, bold: true }, 'FFF6EDED');
  notes.forEach(o => (r = xgXlsxText(ws, r, nC, `${o.name} ${fmtN(o.tot)} = ${o.text}`, font)));
  return r;
}
/* ---------- 함께 지급: 지급 파일·처리 현황 기록 ---------- */
const xgGroup = () => {
  try {
    return (HIST && HIST.groups && HIST.groups[histKey(biz, 'lec', insAllYm())]) || null;
  } catch (e) {
    return null;
  }
};
const xgRowOf = (sp, k) => ((sp && sp.rows) || []).find(r => sameName(r.name) === k) || null;
const xgPaidFor = (r, gn) => !!(r && r.jointPaid && r.jointPaid.parts.some(p => p.g === gn)); // r(지급한 기안의 줄)이 gn 몫까지 함께 지급했나
// gn 기록의 줄 r이 따로 지출 완료한 줄인가(함께 지급 줄이 아니고 지출 표시됨)
const xgPaidAlone = (g, gn, r) => !!(r && !r.jointBy && !r.jointPaid && rowPaid(g.specs[gn], r));
// 다른 기안 gn과 강사 k를 합칠 수 있나: gn이 그 강사를 따로 「지출 완료」했으면 합치지 않음
function xgPairOk(gn, k) {
  const g = xgGroup(),
    r = g && xgRowOf((g.specs || {})[gn], k),
    cur = gianCurName();
  return !r || r.jointBy === cur || xgPaidFor(r, cur) || !xgPaidAlone(g, gn, r);
}
// 합산 지급할 강사 중 상대 기안의 지급 청구(미지출 기록)에 이미 따로 들어 있는 것 → 그 기안 지급 청구를 다시 저장해야 함
function xgRedo(rows) {
  const g = xgGroup();
  if (!g) return [];
  return rows.flatMap(p =>
    p.joint
      ? p.joint.parts
          .filter(x => {
            const r = xgRowOf((g.specs || {})[x.g], sameName(p.name));
            return r && !r.jointBy && !r.jointPaid;
          })
          .map(x => ({ name: p.name, g: x.g }))
      : []
  );
}
// 이 기안 몫까지 함께 지급한 다른 기안 이름(없으면 '')
function xgPaidBy(k) {
  const g = xgGroup(),
    cur = gianCurName();
  if (!g) return '';
  const own = xgRowOf((g.specs || {})[cur], k);
  if (own && own.jointBy) return own.jointBy;
  const hit = Object.entries(g.specs || {}).find(([gn, sp]) => gn !== cur && xgPaidFor(xgRowOf(sp, k), cur));
  return hit ? hit[0] : '';
}
// 지급 파일을 만들기 전: 고른 다른 기안 자료를 다 읽을 때까지 기다림(합산 안 된 금액으로 저장되지 않게)
async function xgReady() {
  if (!insXAvail()) return;
  const key = insXKey();
  if (!(insXSel[key] || []).length) return;
  for (let i = 0; i < 100 && !insXCache[key]; i++) {
    insXLoad(key);
    await new Promise(r => setTimeout(r, 50));
  }
}
// 지급용 강사 정보(captureInfoRows): 다른 기안 지출에 함께 지급된 강사는 빼고, 뺀 사람은 jointOut으로
function xgPayInfo(info) {
  const X = (info && info.xgRows) || [];
  if (!X.some(x => x && x.paidBy)) return info && { ...info, jointOut: [] };
  const keep = (_, i) => !(X[i] && X[i].paidBy);
  return {
    ...info,
    data: info.data.filter(keep),
    raw: info.raw.filter(keep),
    xgRows: X.filter(keep),
    jointOut: X.filter(x => x && x.paidBy).map(x => ({ name: x.name, own: x.own, by: x.paidBy }))
  };
}
// 지급 청구 화면 맨 위 안내
function xgPayBand(rows, out) {
  const j = rows.filter(p => p.joint),
    li = [
      ...j.map(p => `<li><b>${esc(p.name)} ${fmtN(p.amt)}</b> 한 달 합산 지급 — ${esc(xgPartsText(p.joint.own, p.joint.parts))}</li>`),
      ...(out || []).map(o => `<li><b>${esc(o.name)} ${fmtN(o.own)}</b> 「${esc(o.by)}」 지출에 함께 지급됨 — 이번 청구에서 제외</li>`),
      ...xgRedo(rows).map(
        x =>
          `<li class="warn">「${esc(x.g)}」 지급 청구(저장한 파일)에 ${esc(x.name)}이(가) 따로 들어 있습니다 — 이 파일을 저장한 뒤 「${esc(x.g)}」 지급 청구를 다시 저장하세요(그때 빠짐)</li>`
      )
    ];
  return li.length ? `<div class="xg-band"><b>다른 기안과 함께 지급</b><ul>${li.join('')}</ul></div>` : '';
}
// 처리 현황 기록(histAdd): 이 기안(gian) 명세 sp를 기안별 몫으로 나눔
//  ① 이 기안이 합산 지급한 줄: amt = 이 기안 몫, 공제 = 실제 공제 − 다른 기안 몫, jointPaid = {tot, 실제 공제, parts: 기안별 몫}
//     다른 기안 기록이 이미 있으면 그 기안에 몫 줄(jointBy)을 넣음(없으면 그 기안 지급 청구를 저장할 때 ②로)
//  ② 다른 기안이 이 기안 몫까지 지급한 강사: 몫 줄(jointBy)을 이 명세에 넣음
function jointRecord(g, gian, sp) {
  const share = (amt, onIns) => {
    const t = otherTax(amt),
      c = onIns ? insCalc(amt) : { i: 0, g: 0 };
    return { amt, it: t.it, lt: t.lt, ins1: c.i, ins2: c.g };
  };
  const shareRow = (r, { g: _g, ...s }, by) => ({
    name: r.name,
    jumin: r.jumin,
    kind: r.kind,
    ...s,
    net: s.amt - s.it - s.lt - s.ins1 - s.ins2,
    bank: r.bank,
    acct: r.acct,
    detail: r.detail,
    jointBy: by,
    paid: r.paid,
    payDate: r.payDate
  });
  Object.entries(g.specs || {}).forEach(([gk, o]) => gk !== gian && o.rows && (o.rows = o.rows.filter(r => r.jointBy !== gian))); // 예전에 넣은 몫 줄은 다시 씀
  sp.rows.forEach(r => {
    const j = r.joint;
    delete r.joint;
    if (!j || !j.parts.length) return;
    const onIns = !!(+r.ins1 || +r.ins2),
      parts = j.parts.map(p => ({ g: p.g, ...share(p.amt, onIns) })),
      sum = f => parts.reduce((a, p) => a + p[f], 0);
    r.jointPaid = { tot: r.amt, it: r.it, lt: r.lt, ins1: r.ins1, ins2: r.ins2, parts };
    r.amt = j.own;
    ['it', 'lt', 'ins1', 'ins2'].forEach(f => (r[f] -= sum(f)));
    r.net = r.amt - r.it - r.lt - r.ins1 - r.ins2;
    parts.forEach(p => {
      const o = (g.specs || {})[p.g];
      if (o) o.rows = [...(o.rows || []).filter(x => !(sameName(x.name) === sameName(r.name) && !xgPaidAlone(g, p.g, x))), shareRow(r, p, gian)]; // 미지출 줄은 몫 줄로 바꿈
    });
  });
  Object.entries(g.specs || {}).forEach(([gk, o]) => {
    if (gk === gian) return;
    (o.rows || []).forEach(r => {
      const p = xgPaidFor(r, gian) && r.jointPaid.parts.find(x => x.g === gian);
      if (!p) return;
      sp.rows = [...sp.rows.filter(x => sameName(x.name) !== sameName(r.name)), shareRow(r, p, gk)];
    });
  });
}
// 몫 줄(jointBy)의 지출 표시는 지급한 기안의 줄을 따름(처리 현황 저장 때마다)
function jointSync(H) {
  Object.values((H && H.groups) || {}).forEach(g =>
    Object.values(g.specs || {}).forEach(sp => {
      let hit = false;
      (sp.rows || []).forEach(r => {
        const src = r.jointBy && g.specs[r.jointBy],
          o = src && xgRowOf(src, sameName(r.name));
        if (!o) return;
        r.paid = rowPaid(src, o);
        r.payDate = rowPd(src, o);
        hit = true;
      });
      if (hit) specPaySync(sp);
    })
  );
}
// 처리 현황 명세의 강사 이름 옆 「함께 지급」 표시
function jointHtml(y) {
  if (y.jointPaid) {
    const t = `한 달 합산 지급 ${fmtN(y.jointPaid.tot)} = 이 기안 ${fmtN(y.amt)} + ${y.jointPaid.parts.map(p => `${gianLabel(p.g)} ${fmtN(p.amt)}`).join(' + ')} · 실제 공제 산재 ${fmtN(y.jointPaid.ins1)} · 고용 ${fmtN(y.jointPaid.ins2)} · 기안별 몫으로 나눠 기록`;
    return ` <span class="st-joint" title="${eAttr(t)}">합산 지급</span>`;
  }
  if (y.jointBy)
    return ` <span class="st-joint" title="${eAttr(`「${y.jointBy}」 지출에 함께 지급(이 기안 몫 ${fmtN(y.amt)}) · 지출 표시는 그 기안을 따름`)}">함께 지급</span>`;
  return '';
}
