/* =====================================================================
   월별 지급 이력: 파일을 저장할 때마다 (사업 · 강사료/자문료 · 귀속 연월) 기록 안의 「기안」별로
   지급 명세(사람별 청구액·공제·실지급액, 수업별 줄)와 저장한 파일을 함께 남김
   IndexedDB 'payHist' = { groups: { 'nb|lec|2026-11': { biz, part, ym, specs: { 기안명: spec }, files:[{id, kind, name, at, size, gian}] } } }
   spec = { at, src('ledger' | 없음), file, payDate, paid, rows:[…], lines:[{name, role, school, prog, unit, hrs, amt}] }
   파일 내용은 'hf:' + id 키에 Blob으로
   ===================================================================== */
let HIST = null;
async function histLoad() {
  if (HIST) return HIST;
  HIST = (await idb.get('payHist').catch(() => null)) || {};
  HIST.groups = HIST.groups || {};
  let moved = false; // 예전 형식(달마다 spec 하나) → 기안별 specs. 예전 값(spec)은 지우지 않고 남김(이전 버전으로 돌아가도 그대로 보이게)
  Object.values(HIST.groups).forEach(g => {
    g.files = g.files || [];
    if (!g.specs) g.specs = {};
    if (g.spec && !g.specMoved) {
      if (g.spec.src === 'ledger')
        ledSplit(g.spec).forEach(([k, sp]) => {
          if (!g.specs[k]) g.specs[k] = sp;
        });
      else if (!g.specs['']) g.specs[''] = g.spec;
      g.specMoved = true;
      moved = true;
    }
  });
  if (moved) await idb.set('payHist', HIST);
  return HIST;
}
const histSave = () => {
  jointSync(HIST); // 함께 지급 몫 줄의 지출 표시는 지급한 기안을 따름(22b)
  return idb.set('payHist', HIST);
};
function histYM() {
  // 파일의 귀속 연월: 탭의 연·월 칸, 없으면 지금 작업 중인 달
  const g = (a, b) => {
    const y = parseInt($(a).value, 10),
      m = parseInt($(b).value, 10);
    return y > 2000 && m >= 1 && m <= 12 ? `${y}-${pad2(m)}` : '';
  };
  const v = {
    pay: () => g('payYear', 'payMonth'),
    reg: () => g('regYear', 'regMonth'),
    app: () => g('appYear', 'appMonth'),
    acq: () => g('acqY', 'acqM')
  }[mode];
  const r = v ? v() : '';
  if (r) return r;
  const { y, m } = curYM();
  return `${y}-${pad2(m)}`;
}
const histPart = () => (FEE_MODES.includes(mode) && isFee() ? 'fee' : 'lec');
const histKey = (b, part, ym) => `${b}|${part}|${ym}`;
function histGian(part) {
  // 지금 자료의 기안 이름
  if (part === 'fee') return '자문료';
  if (draftOn()) return draftNow().name;
  if (srcHwp) return '지급신청서';
  if (srcInternal) return (wsReady && wsetNow() && wsetNow().name) || exactName(work.proj) || '수기 입력';
  return gianName(loadedFname);
}
const gianLabel = k => k || '기본';
function histKind(defName, ext) {
  if (ext === '.hwpx' || ext === '.zip') return '개인별 지급신청서(한글)';
  if (/통합/.test(defName || '')) return '통합 저장';
  return (MODE_META[mode] || [])[1] || mode;
}
// 수업별 줄(사용 현황표 내보내기용): 월별 출강 내역 시트에서 체크한 수업만, 주강사·보조강사 각각
function daysLines() {
  if (!wb) return [];
  const sn = pickSheet('days');
  if (!sn) return [];
  let adj = null;
  try {
    adj = insAdjust();
  } catch (e) {}
  return daysSheetLines(sheetRows(sn), i => excluded.has('days|' + sn + '|' + i))
    .filter(l => !(adj && adj.off.has(l.name)))
    .map(l => ({ name: dn(l.name), role: l.role, school: l.school, prog: l.prog, unit: l.unit, hrs: l.hrs, amt: l.amt }));
}
// 지급 명세: 대량청구 일괄등록과 같은 계산(청구액·기타소득세·산재·고용)
function histSpec() {
  if (!wb && !isFee()) return null;
  const msg = $('msg'),
    mt = msg.textContent,
    mc = msg.style.color;
  let b = null,
    lines = [];
  try {
    b = buildPayRows();
  } catch (e) {
    console.error(e);
  }
  if (!isFee())
    try {
      lines = daysLines();
    } catch (e) {
      console.error(e);
    }
  try {
    render();
  } catch (e) {
    console.error(e);
  } // 강사정보 계산에 쓴 화면을 원래대로
  msg.textContent = mt;
  msg.style.color = mc;
  return specOf(b, lines);
}
function specOf(b, lines) {
  if (!b || !b.rows || !b.rows.length) return null;
  return {
    at: new Date().toISOString(),
    lines: lines || [],
    rows: b.rows.map(p => {
      const t = otherTax(p.amt),
        d1 = p.ded1 || 0,
        d2 = p.ded2 || 0;
      return {
        name: dn(p.name),
        jumin: p.jumin || '',
        kind: p.fee ? p.feeKind || '자문료' : '',
        amt: p.amt || 0,
        it: t.it,
        lt: t.lt,
        ins1: d1,
        ins2: d2,
        net: (p.amt || 0) - t.it - t.lt - d1 - d2,
        bank: (p.bank && p.bank.name) || p.bankSrc || '',
        acct: p.acct || '',
        detail: p.detail || '',
        ...(p.joint ? { joint: p.joint } : {}) // 함께 지급: 기록할 때 기안별 몫으로 나눔(jointRecord)
      };
    })
  };
}
// 같은 이름의 강사는 앞 명세의 지출 표시를 이어받음 (사용 현황표 기록 포함)
function specCarryPay(sp, prev) {
  if (!prev) return;
  const pm = new Map((prev.rows || []).map(r => [r.name, r]));
  sp.rows.forEach(r => {
    const o = pm.get(r.name);
    if (o) {
      r.paid = rowPaid(prev, o);
      r.payDate = rowPd(prev, o);
    }
  });
  specPaySync(sp);
}
const specSumTxt = sp => `${new Set((sp.rows || []).map(r => r.name)).size}명 · ${fmtN(sumOf(sp.rows || [], r => r.amt))}원`;
function histAdd(blob, name, defName, ext) {
  let ym, part, kind, sp, gian;
  try {
    ym = histYM();
    part = histPart();
    kind = histKind(defName, ext);
    gian = histGian(part);
    sp = part === 'lec' && !['pay', 'reg', 'app'].includes(mode) && !wb ? null : histSpec();
  } catch (e) {
    console.error(e);
    return;
  }
  const b0 = biz;
  (async () => {
    const H = await histLoad(),
      key = histKey(b0, part, ym);
    const g = H.groups[key] || (H.groups[key] = { biz: b0, part, ym, specs: {}, files: [] });
    const old = g.files.filter(f => f.kind === kind && f.name === name && (f.gian || '') === gian);
    for (const f of old) await idb.del('hf:' + f.id).catch(() => {});
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await idb.set('hf:' + id, blob);
    g.files = g.files.filter(f => !old.includes(f));
    g.files.push({ id, kind, name, gian, at: new Date().toISOString(), size: blob.size });
    if (sp) {
      const prev = g.specs[gian];
      specCarryPay(sp, prev);
      const keepLed =
        prev &&
        prev.src === 'ledger' &&
        !confirm(
          `${ymText(ym)} 「${gianLabel(gian)}」 처리 현황에 사용 현황표 기록이 있습니다.\n사용 현황표: ${specSumTxt(prev)}\n이번 파일: ${specSumTxt(sp)}\n\n처리 현황 명세를 이번 파일 내용으로 바꿀까요? (같은 강사의 지출 표시는 이어받음)\n[취소]를 누르면 사용 현황표 기록을 그대로 두고 파일만 기록합니다.`
        );
      if (!keepLed) {
        if (part === 'lec') jointRecord(g, gian, sp); // 다른 기안과 함께 지급한 강사는 기안별 몫으로(22b)
        g.specs[gian] = sp;
      }
    }
    g.updated = new Date().toISOString();
    await histSave();
    if (mode === 'stat') render();
    else revFlow();
  })().catch(e => console.error('지급 이력 기록 실패', e));
}
const specList = g => Object.entries(g.specs || {}).sort((a, b) => a[0].localeCompare(b[0], 'ko'));
const specRows = g => specList(g).flatMap(([, sp]) => sp.rows || []);
/* --- 명세 보기(기록은 그대로): 같은 달 여러 기안 명세에 나온 강사(합산 대상)는 그 기안 청구액으로 계산한 보험료(원단위 절삭)·실지급액으로 보여 주고,
   합산 금액은 줄의 mix에 담아 따로 표시. 지출 완료 줄은 실제 지급한 금액이라 기록 그대로(mix만). 강사료이고 보험료가 있는 명세만 --- */
function specMix(g) {
  const m = new Map(); // 이름 → [{ gk, amt }]
  specList(g).forEach(([gk, sp]) => {
    if (g.noIns && g.noIns[gk]) return; // 보험료 제외 기안은 합산하지 않음
    (sp.rows || []).forEach(r => {
      const k = sameName(r.name);
      if (!k) return;
      const a = m.get(k) || [],
        e = a.find(x => x.gk === gk);
      if (e) e.amt += +r.amt || 0;
      else a.push({ gk, amt: +r.amt || 0 });
      m.set(k, a);
    });
  });
  return m;
}
function specView(g, gk, sp) {
  if (!g || !sp || g.part !== 'lec' || !(sp.rows || []).some(r => +r.ins1 || +r.ins2)) return sp;
  const M = specMix(g);
  return {
    ...sp,
    rows: sp.rows.map(r => {
      if (r.jointPaid || r.jointBy) return r; // 함께 지급은 기록이 이미 기안별 몫
      const a = M.get(sameName(r.name));
      if (!a || a.length < 2) return r;
      const tot = sumOf(a, x => x.amt),
        C = insCalc(tot, g.ym),
        mix = { ym: g.ym, tot, i: C.i, g: C.g, parts: a, rec: { i: +r.ins1 || 0, g: +r.ins2 || 0 }, paid: rowPaid(sp, r) };
      if (mix.paid) return { ...r, mix };
      const own = insCalc(+r.amt || 0, g.ym);
      return { ...r, ins1: own.i, ins2: own.g, net: (+r.amt || 0) - (+r.it || 0) - (+r.lt || 0) - own.i - own.g, mix };
    })
  };
}
const specRowsView = g => specList(g).flatMap(([gk, sp]) => specView(g, gk, sp).rows || []);
// 명세 산재 칸 아래 「합산 ○○」(마우스를 올리면 기안별 금액·합산 보험료·기록 값)
function mixHtml(y) {
  const x = y.mix;
  if (!x) return '';
  const recTxt = x.rec.i !== y.ins1 || x.rec.g !== y.ins2 ? ` (기록 산재 ${fmtN(x.rec.i)} · 고용 ${fmtN(x.rec.g)})` : '';
  const t = `${ymText(x.ym)} 같은 강사: ${x.parts.map(p => `${gianLabel(p.gk)} ${fmtN(p.amt)}`).join(' + ')} = ${fmtN(x.tot)} → 합산 후 원단위 절삭 산재 ${fmtN(x.i)} · 고용 ${fmtN(x.g)}${recTxt}${x.paid ? ' · 지출 완료한 줄은 기록 그대로' : ''}`;
  return `<span class="st-mix" title="${eAttr(t)}">합산 ${fmtN(x.i)}</span>`;
}
// 지출 상태는 사람(줄)마다: r.paid / r.payDate. 예전에 기안 단위로 넣은 값(sp.paid / sp.payDate)은 줄에 값이 없을 때만 씀
const rowPaid = (sp, r) => (r.paid !== undefined && r.paid !== null ? !!r.paid : sp.src !== 'ledger' && !!sp.paid);
const rowPd = (sp, r) => (r.payDate !== undefined && r.payDate !== null ? r.payDate || '' : sp.src !== 'ledger' ? sp.payDate || '' : '');
const specUnpaid = sp => (sp.rows || []).some(r => !rowPaid(sp, r));
function specPaySync(sp) {
  // 줄마다 값을 채우고, 기안 요약(모두 지출했는지·마지막 지출일)을 맞춤
  const rs = sp.rows || [];
  rs.forEach(r => {
    r.paid = rowPaid(sp, r);
    r.payDate = r.paid ? rowPd(sp, r) : r.payDate || '';
  }); // 미지출 줄의 날짜 = 지출 예정일(지우지 않음)
  sp.paid = rs.length > 0 && rs.every(r => r.paid);
  sp.payDate =
    rs
      .filter(r => r.paid)
      .map(r => r.payDate)
      .filter(Boolean)
      .sort()
      .pop() || '';
}
// 대표 지출일 = 가장 많은 사람이 지출한 날(같으면 앞 날)
function specMainPd(sp) {
  const c = new Map();
  (sp.rows || []).forEach(r => {
    if (rowPaid(sp, r)) {
      const d = rowPd(sp, r);
      if (d) c.set(d, (c.get(d) || 0) + 1);
    }
  });
  return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || '';
}
// 자동 판단: 그 날 지출한 사람 수가 대표 지출일보다 적으면 재지급(같으면 정상). 명세에서 고른 값(payKind 'repay'·'normal')이 우선
function rowRepay(sp, r, main) {
  const d = rowPd(sp, r);
  if (!rowPaid(sp, r) || !d || !main || d === main) return false;
  if (r.payKind === 'repay') return true;
  if (r.payKind === 'normal') return false;
  const cnt = x => (sp.rows || []).filter(y => rowPaid(sp, y) && rowPd(sp, y) === x).length;
  return cnt(d) < cnt(main);
}
// 지출 예정일: 미지출 줄에 적힌 날짜(r.payDate, paid=false) — 사용 현황표의 「지출일자 있음 + 지출여부 FALSE」와 같은 방식이라 내보내기에도 그대로 지출일자·FALSE로 나감
const rowPlan = (sp, r) => (!rowPaid(sp, r) && r.payDate ? r.payDate : '');
function specPlan(sp) {
  // 미지출 줄의 가장 이른 예정일, 모든 미지출 줄에 예정일이 있는지
  const un = (sp.rows || []).filter(r => !rowPaid(sp, r));
  if (!un.length) return null;
  const ds = un
    .map(r => rowPlan(sp, r))
    .filter(Boolean)
    .sort();
  if (!ds.length) return null;
  return { d: ds[0], all: ds.length === un.length, late: ds[0] < bkDay() };
}
const planTag = (p, long) =>
  !p
    ? ''
    : p.late
      ? `<span class="st-late" title="예정일 ${eAttr(dText(p.d))}이 지났습니다">예정일 지남 ${esc(mdText(p.d + 'T00:00'))}</span>`
      : `<span class="st-plan">${long ? '지출 예정 ' + esc(dText(p.d)) : '예정 ' + esc(mdText(p.d + 'T00:00'))}</span>`;
// 예정일이 된(지난) 미지출 줄: [예정일대로 지출 처리]로 각자 적어 둔 예정일에 지출한 것으로 표시(자동으로는 바뀌지 않음)
// 함께 지급된 줄(22b jointBy)은 지급한 기안의 지출 표시를 따름(jointSync) → 이 기안에서는 지출 처리하지 않고 어느 기안을 따르는지 보여 줌
const rowJoint = r => !!r.jointBy;
const specJointAll = sp => !!sp && (sp.rows || []).length > 0 && sp.rows.every(rowJoint); // 강사 모두가 다른 기안에서 함께 지급됨
const jointWaitOf = sp => {
  const un = (sp.rows || []).filter(r => !rowPaid(sp, r));
  return un.length && un.every(rowJoint) ? [...new Set(un.map(r => r.jointBy))] : null; // 남은 미지출이 모두 함께 지급 줄이면 그 기안들
};
const isNa = at => String(at || '').startsWith('na:'); // 직접 표시 「대량청구 안 함」(g.done[기안][단계] = 'na:시각' — 완료 표시와 같은 자리)
const NA_STEPS = ['pay', 'app', 'reg'];
const specOne = sp => !!sp && new Set((sp.rows || []).map(r => sameName(r.name))).size === 1; // 강사 1명 기안
const planDue = sp => (sp.rows || []).filter(r => !rowJoint(r) && !rowPaid(sp, r) && rowPlan(sp, r) && rowPlan(sp, r) <= bkDay());
const planGo = (gk, sp) => {
  const n = planDue(sp).length;
  return n
    ? ` <button type="button" class="ghost st-plango" data-payplan="${eAttr(gk)}" title="예정일이 된 미지출 ${n}명을 각자 적어 둔 예정일에 지출한 것으로 표시합니다(확인 창이 뜹니다)">예정일대로 지출 처리</button>`
    : '';
};
function specPayTxt(sp) {
  const rs = sp.rows || [],
    n = rs.filter(r => rowPaid(sp, r)).length;
  if (!rs.length) return '';
  if (n < rs.length) {
    const p = specPlan(sp);
    if (p)
      return !n && p.all && !p.late
        ? planTag(p, true)
        : `${planTag(p)} ${n ? `<span class="st-unpaid">일부 지출 ${n}/${rs.length}</span>` : '<span class="st-unpaid">미지출</span>'}`;
  }
  if (n === rs.length) {
    const main = specMainPd(sp);
    if (!main) return '<span class="ok">지출</span>';
    const off = rs.filter(r => {
        const d = rowPd(sp, r);
        return d && d !== main;
      }),
      rp = off.filter(r => rowRepay(sp, r, main)),
      nm = off.filter(r => !rowRepay(sp, r, main));
    const who = A => A.map(r => `${dn(r.name)} ${dText(rowPd(sp, r))}`).join(', ');
    return (
      `<span class="ok">지출 ${esc(dText(main))}</span>` +
      (rp.length ? ` <span class="st-rp" title="${eAttr('재지급: ' + who(rp))}">재지급 ${rp.length}명</span>` : '') +
      (nm.length
        ? ` <span class="st-src" title="${eAttr(who(nm))}">외 ${nm.length}명 ${esc([...new Set(nm.map(r => mdText(rowPd(sp, r) + 'T00:00')))].join(', '))}</span>`
        : '')
    );
  }
  return n ? `<span class="st-unpaid">일부 지출 ${n}/${rs.length}</span>` : '<span class="st-unpaid">미지출</span>';
}
const payKindSel = (ga, sp, r, i) => {
  const main = specMainPd(sp),
    d = rowPd(sp, r);
  if (!rowPaid(sp, r) || !d || !main || d === main) return '';
  const rp = rowRepay(sp, r, main);
  return ` <select class="st-pk${rp ? ' rp' : ''}" data-rowkind="${eAttr(ga)}" data-ri="${i}" title="대표 지출일(${eAttr(dText(main))})과 다른 날 지출"><option value="repay"${rp ? ' selected' : ''}>재지급</option><option value="normal"${rp ? '' : ' selected'}>정상</option></select>`;
};
const payBox = (ga, sp, r, i) => {
  const ok = rowPaid(sp, r),
    d = rowPd(sp, r),
    pl = rowPlan(sp, r);
  return `<td class="c st-pc"><label${pl ? ` title="지출 예정 ${eAttr(dText(pl))} — 체크하면 이 날짜로 지출 처리"` : ''}><input type="checkbox" data-rowpay="${ga}" data-ri="${i}"${ok ? ' checked' : ''}><span>${ok ? (d ? esc(mdText(d + 'T00:00')) : '지출') : ''}</span>${pl ? planTag({ d: pl, late: pl < bkDay() }) : ''}</label>${payKindSel(ga, sp, r, i)}</td>`;
};

/* --- 처리 현황 화면 --- */
// 화면 상태: ym 보는 달 · move 「다른 기안으로 옮기기」 중이면 { gk, sel:Set(줄 번호), to } · payDate 기안별로 고른 지출일자(일괄·사람별 체크에 씀)
//   openG 펼쳐 둔 기안 명세 · kpiOpen 요약 줄에서 펼친 칸('' | amt 청구액 | ded 공제 합계 | net 실지급액) · dedView 공제 통계 보기(이 PC에 기억)
const STAT = { ym: '', move: null, payDate: {}, openG: new Set(), kpiOpen: '', dedView: lsGet('statDedView', 'month') };
const ymText = k => `${+k.slice(0, 4)}년 ${+k.slice(5)}월`;
const atText = iso => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getMonth() + 1}. ${d.getDate()}. ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};
const dText = d => (d ? `${+d.slice(0, 4)}. ${+d.slice(5, 7)}. ${+d.slice(8)}.` : '');
function statNowYm() {
  // 지금 작업 중인 달: 지급신청서 → 수기 입력 → 불러온 엑셀 순
  if (srcHwp) return aisw.ym || prevYM();
  if (srcInternal || wb) {
    const { y, m } = curYM();
    return `${y}-${pad2(m)}`;
  }
  if (aisw.ym && bizApps().length) return aisw.ym;
  if (/^\d{4}-\d{2}$/.test(work.ym || '') && hasLessons()) return work.ym;
  return prevYM();
}
function statSteps() {
  if (isFee())
    return [
      ['pay', '일괄등록', ['대량청구 일괄등록']],
      ['app', '지급신청서(증빙)', ['지급신청서(증빙)', '개인별 지급신청서(한글)']],
      ['reg', '인력 등록', ['인력 등록']]
    ];
  const S = [['days', '인적사항·출강 내역', ['통합 저장', '월별 출강 내역', '강사 인적사항']]];
  if (insBiz()) S.push(['ins', '보험료 집계', ['보험료 집계', '통합 저장']]);
  if (revOk('acq')) S.push(['acq', '취득신고', ['피보험자격 취득신고', '통합 저장']]); // 연수 · 강의 모양(00b)은 취득신고가 없음
  S.push(
    ['pay', '일괄등록', ['대량청구 일괄등록']],
    ['app', '지급신청서(증빙)', ['지급신청서(증빙)', '개인별 지급신청서(한글)']],
    ['reg', '인력 등록', ['인력 등록']]
  );
  return S;
}
function renderStat() {
  const paper = $('paper'),
    msg = $('msg');
  paper.style.width = 'calc(100% - 32px)';
  msg.style.color = '';
  msg.textContent = '';
  histLoad()
    .then(H => {
      if (mode === 'stat') drawStat(H);
    })
    .catch(e => {
      console.error(e);
      paper.innerHTML = '<div class="stat"><div class="st-empty">기록을 읽지 못했습니다.</div></div>';
    });
}
const sumOf = (A, f) => A.reduce((a, y) => a + (f(y) || 0), 0);
const mdText = iso => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getMonth() + 1}. ${d.getDate()}.`;
};
const kb = n => (n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB');
/* --- 세부 공제 통계: 소득세(기타소득세)·지방소득세·산재·고용 합계. 공제 합계 = 네 항목의 합, 실지급액 = 청구액 − 공제 합계 --- */
function dedSum(rows) {
  const o = { n: new Set(rows.filter(r => hasName(r.name)).map(r => r.name)).size, amt: 0, it: 0, lt: 0, ins1: 0, ins2: 0, net: 0 };
  rows.forEach(r => {
    ['amt', 'it', 'lt', 'ins1', 'ins2', 'net'].forEach(k => {
      o[k] += +r[k] || 0;
    });
  });
  o.ded = o.it + o.lt + o.ins1 + o.ins2;
  return o;
}
// 강사료: 세금 계(소득세+지방세)·보험료 계(산재+고용) 열 포함 / 자문료: 산재·고용이 없어 세금만(세금 계 = 공제 합계라 생략)
const DED_HEAD = ins => ['인원', '청구액', '소득세', '지방세', ...(ins ? ['세금 계', '산재', '고용', '보험료 계'] : []), '공제 합계', '실지급액'];
const dedVals = (o, ins) => [o.n, o.amt, o.it, o.lt, ...(ins ? [o.it + o.lt, o.ins1, o.ins2, o.ins1 + o.ins2] : []), o.ded, o.net];
function dedTableHtml(first, items, totLabel, ins, hl) {
  if (!items.length) return '<div class="st-empty">내역이 없습니다.</div>';
  const H = DED_HEAD(ins),
    dd = H.indexOf('공제 합계'),
    HL = new Set(hl || []);
  const cl = i => `num${HL.has(H[i]) ? ' hl' : i === dd ? ' dd' : ''}${H[i] === '세금 계' ? ' dtx' : H[i] === '보험료 계' ? ' dins' : ''}`;
  const tr = (lab, o, cls) =>
    `<tr${cls ? ` class="${cls}"` : ''}><td>${lab}</td>${dedVals(o, ins)
      .map((v, i) => `<td class="${cl(i)}">${fmtN(v)}</td>`)
      .join('')}</tr>`;
  const all = dedSum(items.flatMap(x => x.rows));
  return (
    `<div class="st-scroll"><table class="st st-ded"><thead><tr><th>${first}</th>${H.map((h, i) => `<th class="${cl(i)}">${h}</th>`).join('')}</tr></thead><tbody>` +
    items.map(x => tr(x.label, dedSum(x.rows))).join('') +
    tr(totLabel, all, 'sum') +
    `</tbody></table></div>`
  );
}
// 엑셀용: 이 달 기안별 공제 내역 표 (머리글 줄 + 기안 줄 + 합계 줄)
function dedAoa(g, ins) {
  const items = specList(g)
    .map(([gk, sp]) => ({ label: gianLabel(gk) + (sp.src === 'ledger' ? ' (현황표)' : ''), rows: sp.rows || [] }))
    .filter(x => x.rows.length);
  return [
    ['기안', ...DED_HEAD(ins)],
    ...items.map(x => [x.label, ...dedVals(dedSum(x.rows), ins)]),
    ['합계', ...dedVals(dedSum(items.flatMap(x => x.rows)), ins)]
  ];
}
function drawStat(H) {
  const paper = $('paper'),
    part = isFee() ? 'fee' : 'lec',
    KN = isFee() ? '자문료' : '강사료';
  const groups = Object.values(H.groups).filter(g => g.biz === biz && g.part === part);
  const appsK = bizApps().filter(a => !!a.fee === isFee());
  const nowYm = statNowYm();
  const months = [...new Set([nowYm, ...groups.map(g => g.ym), ...appsK.map(a => a.ym)].filter(k => /^\d{4}-\d{2}$/.test(k)))].sort().reverse();
  if (!STAT.ym) {
    // 처음: 지금 작업 중인 달, 그 달에 아무 기록이 없으면 기록이 있는 가장 최근 달
    const has = k => groups.some(g => g.ym === k) || appsK.some(a => a.ym === k);
    STAT.ym = has(nowYm) ? nowYm : months.find(has) || nowYm;
  }
  const ym = STAT.ym,
    g = H.groups[histKey(biz, part, ym)];
  const apps = appsK.filter(a => a.ym === ym),
    chk = apps.filter(a => a.notes && a.notes.length).length;
  const R = g ? specRowsView(g) : [];
  const steps = statSteps(),
    files = g ? g.files : [];
  const gians = [...new Set([...(g ? Object.keys(g.specs || {}) : []), ...files.map(f => f.gian || '')])].sort((a, b) => a.localeCompare(b, 'ko'));
  if (!gians.length && ym === nowYm && (wb || isFee())) gians.push(histGian(part));
  const unpaidN = gians.filter(k => g && g.specs[k] && specUnpaid(g.specs[k])).length;

  // 위쪽: 학년도 타임라인(달마다 기안 수·청구액·지출 상태) + 학년도 합계 + 사용 현황표 메뉴
  const base = syOf(ym),
    tms = syMonths(base),
    today = todayYm();
  const gOf = k => H.groups[histKey(biz, part, k)];
  const yRows = tms.flatMap(k => (gOf(k) ? specRowsView(gOf(k)) : []));
  const unM = tms.filter(k => {
    const x = gOf(k);
    return x && specList(x).some(([, sp]) => specUnpaid(sp));
  }).length;
  const scell = k => {
    const x = gOf(k),
      sl = x ? specList(x) : [],
      r = x ? specRowsView(x) : [],
      M = +k.slice(5),
      un = sl.filter(([, sp]) => specUnpaid(sp)).length;
    const kind = k === today ? 'now' : k < today ? 'past' : 'next';
    const nA = appsK.filter(a => a.ym === k).length;
    const pls = sl.filter(([, sp]) => specUnpaid(sp)).map(([, sp]) => specPlan(sp)),
      plE = pls.filter(Boolean).sort((a, b) => a.d.localeCompare(b.d))[0],
      plAll = plE && pls.every(Boolean);
    const sub = !sl.length
      ? nA
        ? `<span>등록 ${nA}건</span>`
        : ''
      : !un
        ? '<span class="ok">지출 완료</span>'
        : plE && (plAll || plE.late)
          ? planTag({ ...plE, late: plE.late })
          : un < sl.length
            ? `<span class="st-unpaid">일부 지출 ${sl.length - un}/${sl.length}</span>`
            : '<span class="st-unpaid">미지출</span>';
    return `<button type="button" class="tl-c tl-${kind}${k === ym ? ' tl-cur' : ''}${sl.length ? '' : ' empty'}" data-sm="${k}"><span class="tl-l">${M}월${sl.length ? ' · 기안 ' + sl.length : kind === 'now' ? ' · 이번 달' : ''}</span><span class="tl-b">${r.length ? fmtN(sumOf(r, y => y.amt)) : '–'}</span><span class="tl-s">${sub}</span></button>`;
  };
  const top = `<div class="tl st-tl"><div class="tl-h"><b>${base}학년도</b><span class="st-src">${esc(bizName())} · ${KN}</span>
      <span class="st-ysum">합계 <b>${fmtN(sumOf(yRows, y => y.amt))}원</b>${unM ? ` · 미지출 <span class="st-unpaid">${unM}개월</span>` : ''}</span>
      <span class="tl-nav"><button type="button" class="st-lnk" data-smy="-1" aria-label="이전 학년도">‹ ${base - 1}</button><button type="button" class="st-lnk" data-smy="1" aria-label="다음 학년도">${base + 1} ›</button>
      ${pdaySetBtn()}${isFee() ? '' : `<button type="button" class="ghost st-tomanual" data-tomanual="1" title="처리 현황에만 있는 기안(예전 사용 현황표 기록 등)을 수기 입력 기안으로 만듭니다 — 강사 이름만 명부에 들어갑니다">기안을 수기 입력에 추가</button>`}</span></div>
    <div class="tl-g">${tms.map(scell).join('')}</div></div>`;

  let body = '';
  {
    // 요약 한 줄
    const sum = `<div class="st-kpi">
      <div><small>등록</small><b>${apps.length}<i>건</i></b>${chk ? `<span class="st-unpaid">확인 필요 ${chk}</span>` : ''}</div>
      <div><small>지급 인원</small><b>${R.length ? new Set(R.map(r => r.name)).size : 0}<i>명</i></b></div>
      <div class="st-kc${STAT.kpiOpen === 'amt' ? ' on' : ''}" data-kpi="amt" role="button" tabindex="0" title="누르면 청구액 내역"><small>청구액</small><b>${fmtN(sumOf(R, r => r.amt))}<i>원</i></b></div>
      ${(() => {
        const o = dedSum(R),
          tx = `세금 ${fmtN(o.it + o.lt)} (소득세 ${fmtN(o.it)} · 지방세 ${fmtN(o.lt)})`,
          ins = `보험료 ${fmtN(o.ins1 + o.ins2)} (산재 ${fmtN(o.ins1)} · 고용 ${fmtN(o.ins2)})`;
        const t = isFee() ? `소득세 ${fmtN(o.it)} · 지방세 ${fmtN(o.lt)}` : `${tx} / ${ins}`;
        const sub = isFee() ? esc(t) : `${esc(tx)}<br><span class="st-dins">${esc(ins)}</span>`;
        return `<div class="st-ded st-kc${STAT.kpiOpen === 'ded' ? ' on' : ''}" data-kpi="ded" role="button" tabindex="0" title="${eAttr(t)} — 누르면 공제 내역"><small>공제 합계</small><b>${fmtN(o.ded)}<i>원</i></b><span class="st-dsub">${sub}</span></div>`;
      })()}
      <div class="st-kc${STAT.kpiOpen === 'net' ? ' on' : ''}" data-kpi="net" role="button" tabindex="0" title="누르면 실지급액 내역"><small>실지급액</small><b>${fmtN(sumOf(R, r => r.net))}<i>원</i></b></div>
      <div><small>미지출 기안</small><b class="${unpaidN ? 'warn' : ''}">${unpaidN}<i>/${gians.filter(k => g && g.specs[k]).length}</i></b></div>
    </div>`;
    // 기안 × 단계
    // 단계 칸: 이 프로그램에서 저장한 파일 날짜 > 직접 완료 표시(g.done[기안][단계]) > 그 달 사람이 모두 지출인 기안은 자동 「완료」(2026.12.04-17부터 기록 종류 상관없이) > – (누르면 완료 표시)
    const DN = (g && g.done) || {};
    const cell = (gk, s) => {
      if ((s[0] === 'ins' || s[0] === 'acq') && part === 'lec' && insSkipOf(biz, ym, gk))
        return '<td class="c"><span class="st-na" title="보험료 제외 기안 — 산재·고용보험을 공제하지 않아 이 단계가 없습니다">해당 없음</span></td>';
      const f = files.filter(x => (x.gian || '') === gk && s[2].includes(x.kind)).sort((a, b) => (a.at < b.at ? 1 : -1))[0];
      if (f) return `<td class="c" title="${eAttr(f.name + ' · ' + atText(f.at))}"><span class="ok">${mdText(f.at)}</span></td>`;
      const at = (DN[gk] || {})[s[0]],
        dat = `data-dg="${eAttr(gk)}" data-ds="${s[0]}"`;
      const doTip = `<button type="button" class="st-dc no" data-do="${s[0]}" data-dg="${eAttr(gk)}" title="${eAttr(`필요하면 「${gianLabel(gk)}」 자료를 열고 ${s[1]} 화면으로 갑니다`)}">${esc(s[1])} 하기</button>`;
      if (isNa(at))
        return `<td class="c st-todo"><button type="button" class="st-na st-nab" ${dat} data-dn="1" data-dv="1" title="대량청구 안 함으로 표시한 기안 — 누르면 표시를 지웁니다">해당 없음</button>${doTip}</td>`;
      if (at)
        return `<td class="c"><button type="button" class="st-dc mk" ${dat} data-dv="1" title="직접 완료 표시 (${eAttr(atText(at))}) — 누르면 표시를 지웁니다">완료 ${mdText(at)}</button></td>`;
      const sp = g && g.specs[gk];
      if (sp && (sp.rows || []).length && !specUnpaid(sp))
        return `<td class="c"><span class="st-auto" title="${sp.src === 'ledger' ? '사용 현황표 기록 · ' : ''}지출이 끝나 처리 완료로 봅니다">완료</span></td>`;
      // 지급 청구 세 단계를 하지 않는 기안: 강사 모두 다른 기안에서 함께 지급 / 강사 1명(대량청구 없이 바로 처리 — 필요하면 칸에 올려 [하기])
      if (part === 'lec' && NA_STEPS.includes(s[0])) {
        if (specJointAll(sp)) {
          const by = [...new Set(sp.rows.map(r => r.jointBy))].map(gianLabel).join(', ');
          return `<td class="c"><span class="st-na" title="${eAttr(`강사 모두 「${by}」에서 함께 지급되어 이 기안에서는 하지 않습니다`)}">함께 지급</span></td>`;
        }
        if (specOne(sp))
          return `<td class="c st-todo"><span class="st-na" title="강사가 1명이라 대량청구 없이 처리하는 기안입니다">해당 없음</span>${doTip}</td>`;
      }
      // 아직 안 한 단계: [하기] = 그 기안 · 그 달 자료를 열고 그 화면으로(21 statDo), 기안마다 처음 나온 안 한 단계는 [이어서 하기]
      const now = !nextOf.has(gk);
      nextOf.add(gk);
      return `<td class="c st-todo"><button type="button" class="st-do${now ? ' now' : ''}" data-do="${s[0]}" data-dg="${eAttr(gk)}" title="${eAttr(`「${gianLabel(gk)}」 ${ymText(ym)} 자료를 열고 ${s[1]} 화면으로 갑니다`)}">${now ? '이어서 하기' : '하기'}</button><button type="button" class="st-dc no" ${dat} title="이 프로그램에서 저장하지 않고 처리했다면 완료로 표시합니다">완료 표시</button>${part === 'lec' && s[0] === 'pay' ? `<button type="button" class="st-dc no skip" ${dat} data-dn="1" title="대량청구 없이 처리하는 기안이면 일괄등록 · 지급신청서(증빙) · 인력 등록을 「해당 없음」으로 표시합니다">대량청구 안 함</button>` : ''}</td>`;
    };
    const nextOf = new Set(); // [이어서 하기]를 이미 그린 기안
    const payCell = gk => {
      const sp = g && g.specs[gk];
      if (!sp) return '<td class="c"><span class="no">–</span></td>';
      const jw = jointWaitOf(sp);
      if (jw)
        return `<td class="c"><span class="st-plan" title="함께 지급한 기안에서 지출 처리하면 이 기안도 같이 바뀝니다">「${esc(jw.map(gianLabel).join(', '))}」과 함께 지출</span></td>`;
      return `<td class="c">${specPayTxt(sp)}${planGo(gk, sp)}</td>`;
    };
    const prog = gians.length
      ? `<div class="st-scroll"><table class="st st-grid"><thead><tr><th>기안</th>${steps.map(s => `<th class="c"><button type="button" class="st-th" data-go="${s[0]}" title="${eAttr(s[1])} 화면으로">${esc(s[1])}</button></th>`).join('')}<th class="c">지출</th></tr></thead><tbody>` +
        gians
          .map(gk => {
            const sp = g && g.specs[gk],
              led = sp && sp.src === 'ledger';
            return `<tr><td><b>${esc(gianLabel(gk))}</b>${led ? ' <span class="st-tag">현황표</span>' : ''}</td>${steps.map(s => cell(gk, s)).join('')}${payCell(gk)}</tr>`;
          })
          .join('') +
        `</tbody></table></div>`
      : '<div class="st-empty">이 달에 처리한 기안이 없습니다.</div>';
    // 기안별 명세(접어 둠)
    const det =
      g && gians.length
        ? gians
            .map(gk =>
              specBlock(
                gk,
                specView(g, gk, g.specs[gk]),
                files.filter(f => (f.gian || '') === gk),
                KN
              )
            )
            .join('')
        : '';
    const insC = !isFee();
    const dedItems =
      STAT.dedView === 'year'
        ? tms.map(k => ({ label: `${+k.slice(0, 4)}년 ${+k.slice(5)}월`, rows: gOf(k) ? specRowsView(gOf(k)) : [] })).filter(x => x.rows.length)
        : g
          ? specList(g)
              .map(([gk, sp]) => ({
                label: `<b>${esc(gianLabel(gk))}</b>${sp.src === 'ledger' ? ' <span class="st-tag">현황표</span>' : ''}`,
                rows: sp.rows || []
              }))
              .filter(x => x.rows.length)
          : [];
    const KT = {
      amt: ['청구액 내역', ['청구액']],
      ded: ['공제 내역', ['소득세', '지방세', '세금 계', '산재', '고용', '보험료 계', '공제 합계']],
      net: ['실지급액 내역', ['실지급액']]
    }[STAT.kpiOpen];
    const dedSec = !KT
      ? ''
      : `<h4 class="st-dh">${KT[0]}<span class="st-sw"><button type="button" data-dedv="month" class="${STAT.dedView === 'year' ? '' : 'on'}">이 달 · 기안별</button><button type="button" data-dedv="year" class="${STAT.dedView === 'year' ? 'on' : ''}">학년도 · 달별</button></span><button type="button" class="st-lnk" data-kpi="">닫기 ▴</button></h4>` +
        dedTableHtml(STAT.dedView === 'year' ? '귀속 연월' : '기안', dedItems, STAT.dedView === 'year' ? `${base}학년도 합계` : '합계', insC, KT[1]);
    body = `${sum}<h4>진행</h4>${prog}${dedSec}${det ? `<h4>기안별 명세</h4>${det}` : ''}
      ${g ? `<div class="st-act st-act-r">${Object.keys(g.specs).length ? `<button type="button" class="st-lnk" data-specx="1">${statXlsxName()}</button>` : ''}<button type="button" class="st-lnk st-danger" data-delg="1">이 달 기록 삭제</button></div>` : ''}`;
  }
  paper.innerHTML = `<div class="stat">${top}${bgHtml(H, base)}${body}</div>`;
  tlCenter(paper.querySelector('.st-tl')); // 금액이 길어 달 칸이 가로로 밀릴 때 고른 달이 보이게(12)
}
// 처리 현황: 고른 줄을 다른 기안(같은 달)으로 옮김. 사용 현황표 줄이면 옮긴 것을 기억해 다음에 다시 불러와도 그 기안으로
async function statMoveGo(btn) {
  const H = await histLoad(),
    part = isFee() ? 'fee' : 'lec',
    ym = STAT.ym,
    g = H.groups[histKey(biz, part, ym)];
  const gk = STAT.move.gk,
    sp = g && g.specs[gk];
  if (!sp) {
    STAT.move = null;
    render();
    return;
  }
  const nwEl = document.querySelector('[data-mvnew]');
  if (nwEl) STAT.move.nw = nwEl.value;
  const selEl = document.querySelector('[data-mvt]');
  if (selEl && !STAT.move.to) STAT.move.to = selEl.value;
  const to = STAT.move.to === '__new__' ? String(STAT.move.nw || '').trim() : STAT.move.to;
  if (!to) {
    alert('옮길 기안 이름을 고르거나 넣으세요.');
    return;
  }
  if (to === gk) {
    alert('같은 기안입니다.');
    return;
  }
  const idx = [...STAT.move.sel].sort((a, b) => a - b),
    rows = idx.map(i => sp.rows[i]).filter(Boolean);
  if (!rows.length) return;
  if (
    !confirm(
      `${ymText(ym)} 「${gianLabel(gk)}」에서 ${[...new Set(rows.map(r => r.name))].join(', ')} (${fmtN(sumOf(rows, r => r.amt))}원)을(를) 「${to}」(으)로 옮길까요?\n지출 표시·지출일자는 그대로 옮겨집니다.`
    )
  )
    return;
  busyBtn(btn, '옮기는 중…');
  specPaySync(sp);
  const { rows: _r, ...meta } = sp;
  let dst = g.specs[to];
  if (!dst) dst = g.specs[to] = { ...meta, rows: [] };
  dst.rows = [...(dst.rows || []), ...rows];
  sp.rows = sp.rows.filter((r, i) => !STAT.move.sel.has(i));
  if (sp.src === 'ledger') {
    // 다음에 사용 현황표를 다시 불러와도 옮긴 기안으로
    H.rowMove = H.rowMove || {};
    const MV = (H.rowMove[biz] = H.rowMove[biz] || {});
    rows.forEach(r => {
      MV[`${ym}|${exactName(r.name)}|${r.place || gk}`] = to;
    });
  }
  if (!sp.rows.length) delete g.specs[gk];
  Object.values(g.specs).forEach(x => specPaySync(x));
  await histSave();
  STAT.openG.add(to);
  STAT.move = null;
  render();
  showMsg(`${rows.length}줄을 「${gianLabel(gk)}」에서 「${to}」(으)로 옮겼습니다.`);
}
// 기안 하나: 요약 줄(펼치기) → 지출일자·지출 완료, 명세 표, 저장한 파일
function specBlock(gk, sp, fl, KN) {
  const ga = eAttr(gk),
    r = sp ? sp.rows || [] : [],
    led = sp && sp.src === 'ledger',
    un = sp && specUnpaid(sp);
  const sumTxt = sp ? `${new Set(r.map(y => y.name)).size}명 · ${fmtN(sumOf(r, y => y.amt))}원` : '명세 없음';
  const stat = sp ? specPayTxt(sp) : '';
  let inner = '';
  if (sp) {
    const ins = r.some(y => y.ins1 || y.ins2);
    const nUn = r.filter(y => !rowPaid(sp, y)).length,
      nOk = r.length - nUn;
    const pl = specPlan(sp),
      nPl = r.filter(y => rowPlan(sp, y)).length;
    const cur = STAT.payDate[gk] || (pl && pl.d) || pdayDef();
    const ctl = `<span class="st-pay"><span class="pd-lab">지출일자</span>${pdayPick(`<input type="date" aria-label="지출일자 직접 고르기" data-bdate="${ga}" value="${eAttr(cur)}">`, cur)}${planGo(gk, sp)}${nUn ? ` <button type="button" class="ghost" data-payall="${ga}">미지출 ${nUn}명 지출 처리</button> <button type="button" class="ghost" data-planall="${ga}" title="미지출 ${nUn}명의 지출 예정일을 이 날짜로">예정일로 지정</button>` : ''}${nPl ? ` <button type="button" class="st-lnk st-danger" data-unplan="${ga}">예정일 지우기</button>` : ''}${nOk ? ` <button type="button" class="st-lnk st-danger" data-unpayall="${ga}">지출 ${nOk}명 취소</button>` : ''}</span>`;
    inner += `<div class="st-bar"><span class="st-src">${led ? '사용 현황표 「' + esc(sp.file || '') + '」' : esc(atText(sp.at)) + ' 저장 기준'}</span>${ctl}${isFee() ? '' : `<button type="button" class="st-lnk" data-mvstart="${ga}">줄 옮기기</button>`}<button type="button" class="st-lnk st-danger" data-delspec="${ga}">명세 삭제</button></div>`;
    inner += led
      ? ledgerTable(sp, KN, ga, gk)
      : `<div class="st-scroll"><table class="st st-in"><thead><tr><th>성명</th><th>생년월일</th>${isFee() ? '<th>구분</th>' : ''}<th class="num">청구액</th><th class="num">소득세</th><th class="num">지방세</th>${ins ? '<th class="num">산재</th><th class="num">고용</th>' : ''}<th class="num">실지급액</th><th>은행</th><th>계좌번호</th><th class="c">지출</th></tr></thead><tbody>` +
        r
          .map(
            (y, i) =>
              `<tr${STAT.move && STAT.move.gk === gk && STAT.move.sel.has(i) ? ' class="st-mvon"' : ''}><td>${STAT.move && STAT.move.gk === gk ? `<input type="checkbox" aria-label="${eAttr(y.name)} 옮길 줄로 고르기" data-mvr="${i}"${STAT.move.sel.has(i) ? ' checked' : ''}> ` : ''}${esc(y.name)}${jointHtml(y)}</td><td>${esc(String(y.jumin).slice(0, 6))}</td>${isFee() ? `<td>${esc(y.kind)}</td>` : ''}<td class="num">${fmtN(y.amt)}</td><td class="num">${fmtN(y.it)}</td><td class="num">${fmtN(y.lt)}</td>${ins ? `<td class="num">${fmtN(y.ins1)}${mixHtml(y)}</td><td class="num">${fmtN(y.ins2)}</td>` : ''}<td class="num">${fmtN(y.net)}</td><td>${esc(y.bank)}</td><td>${esc(y.acct)}</td>${payBox(ga, sp, y, i)}</tr>`
          )
          .join('') +
        `<tr class="sum"><td colspan="${isFee() ? 3 : 2}">합계 ${r.length}명</td><td class="num">${fmtN(sumOf(r, y => y.amt))}</td><td class="num">${fmtN(sumOf(r, y => y.it))}</td><td class="num">${fmtN(sumOf(r, y => y.lt))}</td>${ins ? `<td class="num">${fmtN(sumOf(r, y => y.ins1))}</td><td class="num">${fmtN(sumOf(r, y => y.ins2))}</td>` : ''}<td class="num">${fmtN(sumOf(r, y => y.net))}</td><td colspan="2"></td><td class="c">${nOk}/${r.length}</td></tr></tbody></table></div>`;
  }
  if (sp && STAT.move && STAT.move.gk === gk) {
    const M = [...STAT.move.sel].map(i => r[i]).filter(Boolean),
      others = [
        ...new Set([
          ...(typeof gianEntries === 'function' ? gianEntries().map(e => e.name) : []),
          ...Object.keys(((HIST && HIST.groups[histKey(biz, 'lec', STAT.ym)]) || {}).specs || {})
        ])
      ]
        .filter(k => k && k !== gk)
        .sort((a, b) => a.localeCompare(b, 'ko'));
    inner += `<div class="st-mvbar"><span>고른 <b>${new Set(M.map(y => y.name)).size}명</b> · ${fmtN(sumOf(M, y => y.amt))}원 →</span><select data-mvt="1" aria-label="옮길 기안">${others.map(k => `<option${k === STAT.move.to ? ' selected' : ''}>${esc(k)}</option>`).join('')}<option value="__new__"${STAT.move.to === '__new__' ? ' selected' : ''}>새 기안 이름…</option></select>${STAT.move.to === '__new__' ? `<input type="text" data-mvnew="1" placeholder="새 기안 이름" value="${eAttr(STAT.move.nw || '')}">` : ''}<span style="flex:1"></span><button type="button" class="ghost" data-mvcancel="1">취소</button><button type="button" data-mvgo="${ga}"${M.length ? '' : ' disabled'}>${new Set(M.map(y => y.name)).size}명 옮기기</button></div>`;
  }
  if (fl.length)
    inner += `<div class="st-files"><b>저장한 파일</b>${fl
      .slice()
      .sort((a, b) => (a.at < b.at ? 1 : -1))
      .map(
        f =>
          `<div class="st-file"><span>${esc(f.kind)}</span><span class="st-fn" title="${eAttr(f.name)}">${esc(f.name)}</span><span class="st-src">${esc(atText(f.at))} · ${kb(f.size)}</span><button type="button" class="st-lnk" data-dl="${f.id}">다운로드</button><button type="button" class="st-lnk st-danger" data-del="${f.id}">삭제</button></div>`
      )
      .join('')}</div>`;
  return `<details class="st-g" data-gk="${ga}"${STAT.openG.has(gk) ? ' open' : ''}><summary><b>${esc(gianLabel(gk))}</b>${led ? ' <span class="st-tag">현황표</span>' : ''}<span class="st-src">${sumTxt}${fl.length ? ` · 파일 ${fl.length}` : ''}</span>${stat}</summary><div class="st-gb">${inner || '<div class="st-empty">명세가 없습니다.</div>'}</div></details>`;
}
$('paper').addEventListener(
  'toggle',
  e => {
    const d = e.target;
    if (d.classList && d.classList.contains('st-g')) {
      if (d.open) STAT.openG.add(d.dataset.gk);
      else STAT.openG.delete(d.dataset.gk);
    }
  },
  true
);
