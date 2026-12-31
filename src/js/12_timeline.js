/* --- 수기 입력 월 타임라인: 학년도(3월~2월) 12달. 달을 누르면 아래 수업 표가 그 달로, 사이에 「그 달 작업 상자」 --- */
// 화면 상태: yearOff 보는 학년도(0 = 수업 달의 학년도, 단추로 ±1) · payDate 달마다 고른 지출일자
const TL = { yearOff: 0, payDate: {} };
function tlName() {
  return (typeof wsReady !== 'undefined' && wsReady && wsetNow() && wsetNow().name) || exactName(work.proj) || '수기 입력';
}
function tlSpec(k) {
  try {
    const g = HIST && HIST.groups[histKey(biz, 'lec', k)];
    return g && g.specs ? g.specs[tlName()] || null : null;
  } catch (e) {
    return null;
  }
}
/* --- 기안 운영 기간: 기안마다 시작 월~끝 월. 월 타임라인(수기 입력)·월별 띠(내역 검토)에서 기간 밖의 빈 달은 안 보임(수업·기록이 있는 달과 지금 입력·검토 중인 달은 보임)
   저장: IndexedDB payHist.period[biz][기안 이름] = { from: 'YYYY-MM', to: 'YYYY-MM' } (한쪽만 있어도 됨) */
function gianPeriod(name) {
  try {
    return (((HIST && HIST.period) || {})[biz] || {})[name] || null;
  } catch (e) {
    return null;
  }
}
const perIn = (p, k) => !p || ((!p.from || k >= p.from) && (!p.to || k <= p.to));
const perYmTxt = k => `${+k.slice(0, 4)}. ${+k.slice(5)}.`;
function perTxt(p) {
  if (!p || (!p.from && !p.to)) return '';
  if (p.from && p.to)
    return p.from.slice(0, 4) === p.to.slice(0, 4) ? `${perYmTxt(p.from)} ~ ${+p.to.slice(5)}.` : `${perYmTxt(p.from)} ~ ${perYmTxt(p.to)}`;
  return p.from ? `${perYmTxt(p.from)}부터` : `${perYmTxt(p.to)}까지`;
}
const perEnded = p =>
  !!(
    p &&
    p.to &&
    p.to <
      (() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      })()
  );
function perHead(name, attr) {
  const p = gianPeriod(name),
    t = perTxt(p);
  return `${t ? `<span class="tl-per">운영 ${t}</span>` : ''}${perEnded(p) ? '<span class="tl-end">종료</span>' : ''}<button type="button" class="ghost tl-perb" ${attr}="1" title="이 기안의 운영 기간 — 기간 밖의 빈 달은 숨김">운영 기간</button>`;
}
// 이 기안에 수업·기록이 있는 달 (기간 맞추기 제안용)
function gianYms(name) {
  const S = new Set();
  try {
    if (HIST)
      Object.values(HIST.groups).forEach(g => {
        if (g.biz === biz && g.part === 'lec' && g.specs && g.specs[name]) S.add(g.ym);
      });
  } catch (e) {}
  if (typeof wsReady !== 'undefined' && wsReady)
    wsBizList()
      .filter(w => w.name === name)
      .forEach(w => {
        const W = w.id === wsets.cur ? work : w.work;
        Object.entries((W && W.lessons) || {}).forEach(([k, L]) => {
          if ((L || []).some(lesHas)) S.add(k);
        });
      });
  return [...S].sort();
}
async function gianPeriodOpen(name) {
  if (!name) return;
  const H = await histLoad(),
    p = gianPeriod(name) || {},
    ys = gianYms(name);
  const d = dlgGet('tmDlg', 'per');
  const sug = ys.length ? { from: ys[0], to: ys[ys.length - 1] } : null;
  d.innerHTML = `<h3>${esc(name)} · 운영 기간</h3>
    <p class="td-sub">기간 밖의 빈 달은 수기 입력 타임라인과 내역 검토 월별 띠에서 보이지 않습니다. 기간 밖이라도 수업·처리 현황 기록이 있는 달은 보입니다.</p>
    <div class="pr-row"><input type="month" id="prF" value="${eAttr(p.from || '')}" aria-label="시작 월"><span>~</span><input type="month" id="prT" value="${eAttr(p.to || '')}" aria-label="끝 월"></div>
    <div class="pr-row">${sug ? `<button type="button" class="ghost" id="prSug">기록 있는 달로 맞추기 (${perTxt(sug)})</button>` : '<span class="st-src">수업·기록이 있는 달이 아직 없습니다</span>'}${p.from || p.to ? '<button type="button" class="ghost ma-danger" id="prDel">기간 없음</button>' : ''}</div>
    <div class="tm-act"><span id="prErr" style="color:#B42318;margin-right:auto"></span><button type="button" class="ghost" id="tmNo">취소</button><button type="button" id="tmOk">저장</button></div>`;
  const F = d.querySelector('#prF'),
    T = d.querySelector('#prT'),
    err = d.querySelector('#prErr');
  [F, T].forEach(x =>
    x.addEventListener('input', () => {
      err.textContent = '';
    })
  );
  d.querySelector('#tmNo').onclick = () => d.close();
  if (sug)
    d.querySelector('#prSug').onclick = () => {
      F.value = sug.from;
      T.value = sug.to;
      err.textContent = '';
    };
  const put = async (v, btn, msg) => {
    busyBtn(btn);
    H.period = H.period || {};
    const PB = (H.period[biz] = H.period[biz] || {});
    if (v) PB[name] = v;
    else delete PB[name];
    await histSave();
    d.close();
    render();
    showMsg(msg);
  };
  const del = d.querySelector('#prDel');
  if (del)
    del.onclick = () => {
      if (confirm(`「${name}」의 운영 기간을 지울까요?\n12달이 모두 다시 보입니다.`))
        put(null, del, `「${name}」 운영 기간을 지웠습니다 · 12달 모두 보임`);
    };
  d.querySelector('#tmOk').onclick = () => {
    const f = F.value,
      t = T.value;
    if (!f && !t) {
      err.textContent = '시작 월이나 끝 월을 넣으세요';
      return;
    }
    if (f && t && f > t) {
      err.textContent = '시작 월이 끝 월보다 늦습니다';
      return;
    }
    const v = { from: f || '', to: t || '' },
      out = ys.filter(k => !perIn(v, k));
    if (
      !confirm(
        `「${name}」 운영 기간을 ${perTxt(v)}(으)로 저장할까요?\n기간 밖의 빈 달은 타임라인에서 보이지 않습니다.` +
          (out.length ? `\n\n※ 기간 밖에 수업·기록이 있는 달(${srMonths(out)})은 그대로 보입니다.` : '')
      )
    )
      return;
    put(v, d.querySelector('#tmOk'), `「${name}」 운영 기간 ${perTxt(v)} 저장${perEnded(v) ? ' · 종료된 기안' : ''}`);
  };
  d.showModal();
}
const todayYm = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
};
const syMonths = base => {
  const a = [];
  for (let i = 0; i < 12; i++) {
    const mm = ((i + 2) % 12) + 1;
    a.push(`${mm >= 3 ? base : base + 1}-${pad2(mm)}`);
  }
  return a;
};
const syOf = ym => {
  const y = +ym.slice(0, 4),
    m = +ym.slice(5);
  return m >= 3 ? y : y - 1;
};
const lesOf = k => (work.lessons[k] || []).filter(lesHas);
const lesTot = les =>
  les.reduce((a, L) => {
    const c = lesCalc(L);
    return a + c.tot + c.sTot;
  }, 0);
// 그 달 작업 상자의 지출 처리 줄: 지출일자 + [지출 처리] / [지출 취소]. 처리 현황에 반영 전이면 [반영하고 지출 처리]
// 지출일자 칸의 처음 값: 이 화면에서 고른 날 → 이미 넣은 지출 예정일 → 가장 가까운 지출일(처리 현황 명세와 같은 순서)
function tlPayRow(k, les, sp, tot, syncBtn = '') {
  const pl = sp ? specPlan(sp) : null,
    cur = TL.payDate[k] || (pl && pl.d) || pdayDef(),
    planBtn = t =>
      `<button type="button" class="ghost" data-tlplan="1" title="고른 날짜를 지출 예정일로 넣습니다(지출 처리는 하지 않음) — 처리 현황에도 같이 보입니다">${t}</button>`,
    di = `<span class="tl-pd">지출일자 ${pdayPick(`<input type="date" id="tlPayD" aria-label="지출일자 직접 고르기" value="${eAttr(cur)}">`, cur)}</span>`;
  if (sp) {
    const rs = sp.rows || [],
      un = rs.filter(r => !rowPaid(sp, r)),
      ok = rs.filter(r => rowPaid(sp, r));
    if (!rs.length) return '';
    const pd = specPayTxt(sp)
      .replace(/<[^>]+>/g, '')
      .replace(/^\s*지출\s*/, '')
      .trim();
    const okTxt = ok.length
      ? `<span class="mp-ok">${un.length ? `지출 ${ok.length}명` : `지출 완료 ${ok.length}명${pd ? ' · ' + esc(pd) : ''}`}</span>`
      : '';
    return (
      `<div class="ma-pay">${un.length ? `<span class="mp-un">미지출 ${un.length}명 · ${fmtN(sumOf(un, r => r.amt))}원</span>` : ''}${okTxt}<span style="flex:1"></span>` +
      (un.length
        ? `${di}${planBtn(pl ? '예정일 변경' : '예정일로 지정')}<button type="button" class="b-sub" data-tlpay="1">지출 처리</button>`
        : '') +
      syncBtn +
      (ok.length ? `<button type="button" class="danger" data-tlunpay="1">지출 취소</button>` : '') +
      `</div>`
    );
  }
  if (!les.length) return '';
  return `<div class="ma-pay"><span class="mp-un">처리 현황 반영 전 · ${fmtN(tot)}원</span><span style="flex:1"></span>${di}${planBtn('반영하고 예정일 지정')}<button type="button" class="b-sub" data-tlpay="sync">반영하고 지출 처리</button>${syncBtn}</div>`;
}
// 지출 예정일 지정(자료 등록에서도, 2026.12.31-2): 미지출 줄에 예정일만 적음 — 처리 현황의 [예정일로 지정](21)과 같은 자료(r.payDate, paid = false)
async function tlPlan(btn) {
  const ym = work.ym,
    gian = tlName(),
    d = ($('tlPayD') && $('tlPayD').value) || TL.payDate[ym] || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return alert('지출일자를 고르세요.');
  const spOf = async () => {
    const g = (await histLoad()).groups[histKey(biz, 'lec', ym)];
    return g && g.specs ? g.specs[gian] : null;
  };
  let sp = await spOf();
  if (!sp) {
    if (!confirm(`${ymText(ym)} 「${gian}」 수업을 처리 현황에 반영하고, 지출 예정일을 ${dText(d)}(으)로 지정할까요?\n(지출 처리는 하지 않습니다)`))
      return;
    busyBtn(btn);
    await syncMonthToHist(null);
    sp = await spOf();
    if (!sp) {
      render();
      return showMsg('처리 현황에 반영하지 못했습니다(강사 명부·수업을 확인하세요).');
    }
  } else {
    specPaySync(sp);
    const n = sp.rows.filter(r => !rowPaid(sp, r)).length,
      old = specPlan(sp);
    if (old && old.d === d && old.all) return showMsg(`이미 지출 예정일이 ${dText(d)}입니다.`);
    const ask = old
      ? `${ymText(ym)} 「${gian}」: 미지출 ${n}명의 지출 예정일을 ${dText(old.d)} → ${dText(d)}(으)로 바꿀까요?`
      : `${ymText(ym)} 「${gian}」: 미지출 ${n}명의 지출 예정일을 ${dText(d)}(으)로 지정할까요?`;
    if (!confirm(ask + '\n(지출 처리는 하지 않습니다)')) return;
    busyBtn(btn);
  }
  specPaySync(sp);
  const un = sp.rows.filter(r => !rowPaid(sp, r));
  un.forEach(r => {
    r.payDate = d;
  });
  await histSave();
  render();
  showMsg(`${ymText(ym)} 「${gian}」 미지출 ${un.length}명 지출 예정일 ${dText(d)} · 처리 현황에도 반영됨`);
}
async function tlPay(btn, undo) {
  const ym = work.ym,
    gian = tlName(),
    d = ($('tlPayD') && $('tlPayD').value) || TL.payDate[ym] || '';
  const say = t => {
    showMsg(t);
  };
  if (!undo && !/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    alert('지출일자를 고르세요.');
    return;
  }
  let H = await histLoad(),
    g = H.groups[histKey(biz, 'lec', ym)],
    sp = g && g.specs ? g.specs[gian] : null;
  if (undo) {
    if (!sp) return;
    const n = (sp.rows || []).filter(r => rowPaid(sp, r)).length;
    if (!confirm(`${ymText(ym)} 「${gian}」: 지출로 표시한 ${n}명을 모두 미지출로 되돌릴까요?`)) return;
    busyBtn(btn);
    sp.rows.forEach(r => {
      r.paid = false;
      r.payDate = '';
    });
    specPaySync(sp);
    await histSave();
    render();
    say(`${ymText(ym)} 「${gian}」 지출 ${n}명을 미지출로 되돌렸습니다.`);
    return;
  }
  if (!sp) {
    if (!confirm(`${ymText(ym)} 「${gian}」 수업을 처리 현황에 반영하고, 모두 ${dText(d)} 지출로 표시할까요?`)) return;
    TL.payDate[ym] = d;
    busyBtn(btn);
    await syncMonthToHist(null);
    H = await histLoad();
    g = H.groups[histKey(biz, 'lec', ym)];
    sp = g && g.specs ? g.specs[gian] : null;
    if (!sp) {
      render();
      say('처리 현황에 반영하지 못했습니다(강사 명부·수업을 확인하세요).');
      return;
    }
  } else {
    const n = (sp.rows || []).filter(r => !rowPaid(sp, r)).length;
    if (!confirm(`${ymText(ym)} 「${gian}」: 미지출 ${n}명을 ${dText(d)} 지출로 표시할까요?`)) return;
    busyBtn(btn);
  }
  specPaySync(sp);
  let n = 0;
  sp.rows.forEach(r => {
    if (!r.paid) {
      r.paid = true;
      r.payDate = d;
      n++;
    }
  });
  specPaySync(sp);
  await histSave();
  render();
  say(`${ymText(ym)} 「${gian}」 ${n}명을 ${dText(d)} 지출로 표시했습니다 · 처리 현황에도 반영됨`);
}
// 달 띠(한 줄): [‹ 이전 학년도] 달 칸… [다음 학년도 ›] 운영 기간 — 내역 검토(22d rvDraw)와 수기 입력(drawTimeline)이 같이 씀
// cells = [{ k(연월), kind(now·past·next), cur, has, mini(다른 달에 보일 짧은 글), big · sub(고른 달에 보일 글), title, cls }], attrs = { m, y, per }(누름 표시 이름)
function tlStrip({ name, base, cells, none, attrs }) {
  const cell = c =>
    `<button type="button" class="tl-c tl-${c.kind}${c.cur ? ' tl-cur' : ''}${c.has ? '' : ' empty'}${c.cls || ''}" ${attrs.m}="${c.k}"${c.cur ? ' aria-current="true"' : ''} title="${eAttr(c.title)}"><span class="tl-l">${+c.k.slice(5)}월</span>${c.has ? `<span class="tl-b">${c.cur ? c.big : c.mini}</span>` : ''}${c.cur && c.sub ? `<span class="tl-s">${c.sub}</span>` : ''}</button>`;
  return `<div class="tl tl-strip" role="group" aria-label="${base}학년도 달 고르기"><button type="button" class="st-lnk" ${attrs.y}="-1" aria-label="이전 학년도 ${base - 1}">‹ ${base - 1}</button>
    <div class="tl-g">${cells.length ? cells.map(cell).join('') : `<div class="tl-none">${none}</div>`}</div>
    <button type="button" class="st-lnk" ${attrs.y}="1" aria-label="다음 학년도 ${base + 1}">${base + 1} ›</button>${perHead(name, attrs.per)}</div>`;
}
// 달 칸이 상자보다 넓어 가로로 밀릴 때: 고른 달이 가운데 보이게(페이지는 움직이지 않음)
function tlCenter(root) {
  const g = root && root.querySelector('.tl-g'),
    c = g && g.querySelector('.tl-cur');
  if (c && g.scrollWidth > g.clientWidth) g.scrollLeft = c.offsetLeft - (g.clientWidth - c.offsetWidth) / 2;
}
const tlKind = (k, today) => (k === today ? 'now' : k < today ? 'past' : 'next');
const tlKindTxt = { now: '이번 달', past: '지난 달', next: '예정' };
function drawTimeline() {
  const box = $('tlBox');
  if (!box) return;
  const base = syOf(work.ym) + TL.yearOff,
    months = syMonths(base),
    cur = work.ym,
    today = todayYm();
  const cellOf = k => {
    const les = lesOf(k),
      sp = tlSpec(k),
      kind = tlKind(k, today),
      amt = les.length ? lesTot(les) : sp ? sumOf(sp.rows || [], r => r.amt) : 0;
    const big = les.length ? `수업 ${les.length}건` : sp ? `${fmtN(amt)}원` : '',
      sub = sp ? specPayTxt(sp) : les.length ? `<span>${fmtN(amt)}원</span>` : '';
    return {
      k,
      kind,
      cur: k === cur,
      has: !!(les.length || sp),
      mini: les.length ? `${les.length}건` : '기록',
      big,
      sub,
      title: `${ymText(k)} · ${k === cur ? '입력 중' : tlKindTxt[kind]}${les.length || sp ? ` · ${big}${les.length ? ' · ' + fmtN(amt) + '원' : ''}` : ' · 수업 없음'} — 누르면 그 달 수업 표`
    };
  };
  // 그 달 작업 상자
  const les = lesOf(cur),
    sp = tlSpec(cur),
    tot = lesTot(les),
    M = +cur.slice(5);
  const people = new Set(les.flatMap(L => [L.name, lesCalc(L).hasSub ? L.sName : ''].filter(hasName).map(exactName))).size;
  let st = '<span class="ma-pill">처리 현황: 기록 없음</span>';
  if (sp) {
    const spAmt = sumOf(sp.rows || [], r => r.amt),
      same = les.length && spAmt === tot;
    const srcT = sp.src === 'ledger' ? '사용 현황표 기록' : sp.from === 'manual' ? '반영한 기록' : '파일 저장 기록';
    st = same
      ? `<span class="ma-pill ok">처리 현황: ${srcT}와 같음</span> ${specPayTxt(sp)}`
      : `<span class="ma-pill warn">처리 현황: ${srcT} ${specSumTxt(sp)}${les.length ? ' (다름)' : ''}</span> ${specPayTxt(sp)}`;
  }
  const srcs = [...new Set([...syMonths(base - 1), ...months])]
    .filter(k => k !== cur && (lesOf(k).length || tlSpecLines(tlSpec(k)).length))
    .sort()
    .reverse();
  // 그 달 작업 상자: 첫 줄 = 그 달 요약 + 가져오기 · 지우기, 둘째 줄 = 처리 현황 반영 · 지출
  const syncBtn = '<button type="button" class="ghost" data-tlsync="1">처리 현황에 반영</button>';
  const pay = tlPayRow(cur, les, sp, tot, syncBtn);
  const act = `<div class="ma"><div class="ma-h"><b>${+cur.slice(0, 4)}년 ${M}월</b><span>수업 <b>${les.length}건</b></span><span>강사 <b>${people}명</b></span><span>총액 <b>${fmtN(tot)}원</b></span>${st}
      <span class="ma-act"><details class="ma-from"><summary>다른 달에서 가져오기</summary><div>${srcs.length ? srcs.map(k => `<button type="button" data-tlfrom="${k}">${ymText(k)} <span class="st-src">${lesOf(k).length ? '수업 ' + lesOf(k).length + '건' : '기록 ' + specSumTxt(tlSpec(k))}</span></button>`).join('') : '<span class="st-src" style="padding:6px">가져올 달이 없습니다</span>'}</div></details>
      ${sp && tlSpecLines(sp).length ? `<button type="button" class="ghost" data-tlrec="1">기록에서 수업 가져오기</button>` : ''}
      <button type="button" class="ghost" data-tlimp="1" title="강사료 엑셀의 「월별 수업 일수」를 달별로 나눠 넣습니다. 엑셀 파일을 이 화면에 끌어다 놓아도 됩니다">엑셀에서 수업 가져오기</button>
      <span class="ma-sep" aria-hidden="true"></span>
      <button type="button" class="danger" data-tlclear="1">일자 초기화</button><button type="button" class="danger" data-tlwipe="1">이 달 수업 삭제</button></span></div>
    ${pay || `<div class="ma-pay">${syncBtn}<span class="hint">수업을 넣은 뒤 누르면 이 달 금액이 처리 현황에 기록됩니다. 엑셀 파일을 이 화면에 끌어다 놓아도 수업을 가져올 수 있습니다.</span></div>`}</div>`;
  const per = gianPeriod(tlName()),
    vis = months.filter(k => k === cur || perIn(per, k) || lesOf(k).length || tlSpec(k));
  const ed = $('edMonths');
  ed.hidden = false;
  ed.innerHTML = tlStrip({
    name: tlName(),
    base,
    cells: vis.map(cellOf),
    none: `${base}학년도는 운영 기간(${perTxt(per)}) 밖입니다`,
    attrs: { m: 'data-tl', y: 'data-tly', per: 'data-tlper' }
  });
  tlCenter(ed);
  box.innerHTML = act;
}
$('paper').addEventListener('change', e => {
  if (e.target.id === 'tlPayD') TL.payDate[work.ym] = e.target.value;
});
const TL_ACTS =
  '[data-tl],[data-tly],[data-tlsync],[data-tlfrom],[data-tlrec],[data-tlclear],[data-tlwipe],[data-tlpay],[data-tlplan],[data-tlunpay],[data-tlimp],[data-tlper]'; // 타임라인·운영 기간 버튼
function tlAct(b) {
  if (b.dataset.tlper) {
    gianPeriodOpen(tlName());
    return;
  }
  if (b.dataset.tlimp) {
    lesImpPick();
    return;
  }
  if (b.dataset.tlplan) {
    tlPlan(b);
    return;
  }
  if (b.dataset.tlpay) {
    tlPay(b, false);
    return;
  }
  if (b.dataset.tlunpay) {
    tlPay(b, true);
    return;
  }
  if (b.dataset.tlsync) {
    syncMonthToHist(b);
    return;
  }
  if (b.dataset.tly) {
    TL.yearOff += +b.dataset.tly;
    drawTimeline();
    return;
  }
  if (b.dataset.tlfrom) {
    const d = b.closest('details');
    if (d) d.open = false;
    copyMonthTo(b.dataset.tlfrom);
    return;
  }
  if (b.dataset.tlrec) {
    copySpecTo(work.ym);
    return;
  }
  if (b.dataset.tlclear) {
    eClearDates();
    return;
  }
  if (b.dataset.tlwipe) {
    eWipeLessons();
    return;
  }
  if (b.dataset.tl) {
    // 그 달 수업 표로
    const k = b.dataset.tl;
    if (k === work.ym) return;
    work.ym = k;
    TL.yearOff = 0;
    selLes.clear();
    saveWork();
    if (srcInternal) maybeApplyInternal();
    render();
  }
}
onPaper('click', TL_ACTS, 'edit', tlAct);
$('edMonths').addEventListener('click', e => {
  const b = e.target.closest(TL_ACTS);
  if (b && mode === 'edit') tlAct(b);
});
