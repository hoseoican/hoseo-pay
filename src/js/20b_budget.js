/* =====================================================================
   예산 현황 (처리 현황 위쪽): 사업 · 강사료/자문료 · 학년도마다 예산 하나
   저장: IndexedDB payHist.budget[biz][part][학년도] = { amt, from, to, label, extra:[{id, name, ym, amt}], at }
   - 지출 완료: 처리 현황에서 지출로 표시한 청구액
   - 지출 예정(자동): BG_SOURCES의 출처들(처리 현황 미지출 · 수기 입력 수업 · 등록한 지급신청서)
   - 추가 예정: 직접 넣는 계획. 같은 이름의 기안에 그 달 실제 자료(처리 현황 기록·수업)가 생기면 계산에서 빠짐(두 번 세지 않음)
   금액은 모두 청구액(세전), 달은 귀속 연월 기준
   구성: 저장 → 계산 → 화면 → 동작
   ===================================================================== */
const BG_LABEL = { lec: '외부인건비(지자체)', fee: '외부인건비(국고)' };
const BG_NEW = '__new'; // 추가 예정: 「새 이름 직접 입력」
const bgUi = { open: true, months: new Set(), form: { g: '', n: '', f: '', t: '' } }; // 화면 상태(펼침·넣기 칸)

/* --- 저장 --- */
const bgPart = () => (isFee() ? 'fee' : 'lec');
const bgBase = () => syOf(statYm || todayYm());
function bgGet(H, part, base) {
  return (((H.budget || {})[biz] || {})[part] || {})[base] || null;
}
function bgPut(H, part, base, v) {
  H.budget = H.budget || {};
  const BB = (H.budget[biz] = H.budget[biz] || {}),
    P = (BB[part] = BB[part] || {});
  if (v) P[base] = v;
  else delete P[base];
  return histSave();
}
const bgFrom = (B, base) => (B && B.from) || `${base}-03`;
const bgTo = (B, base) => (B && B.to) || `${base + 1}-02`;
const bgId = () => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function bgYmShift(k, n) {
  const d = new Date(+k.slice(0, 4), +k.slice(5) - 1 + n, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}
function bgYms(from, to) {
  const a = [];
  for (let k = from; k <= to && a.length < 60; k = bgYmShift(k, 1)) a.push(k);
  return a;
}
const bgYmLab = (k, base) => `${k.slice(0, 4) !== String(base) ? `${+k.slice(0, 4)}. ` : ''}${+k.slice(5)}월`;

/* --- 계산 --- */
// 지출 예정 출처: items(ctx) → [{ name(기안), ym, amt }]. 출처를 더하려면 여기에 한 줄 추가
const BG_SOURCES = [
  {
    src: '처리 현황 미지출',
    items: c =>
      c.groups.flatMap(g =>
        specList(g).flatMap(([gk, sp]) =>
          (sp.rows || []).filter(r => !rowPaid(sp, r)).map(r => ({ name: gianLabel(gk), ym: g.ym, amt: +r.amt || 0 }))
        )
      )
  },
  {
    src: '수업 입력', // 수기 입력 기안의 수업: 그 기안·그 달이 처리 현황에 있으면 처리 현황 쪽으로 셈
    part: 'lec',
    items: c => {
      const list =
        typeof wsReady !== 'undefined' && wsReady
          ? wsBizList().map(w => ({ name: w.name, W: w.id === wsets.cur ? work : w.work }))
          : [{ name: tlName(), W: work }];
      return list.flatMap(({ name, W }) =>
        Object.entries((W && W.lessons) || {})
          .filter(([k]) => c.inR(k) && !c.hasSpec(k, name))
          .map(([k, L]) => ({ name, ym: k, amt: lesTot((L || []).filter(x => hasName(x.name))) }))
      );
    }
  },
  {
    src: '신청서 등록', // 등록한 지급신청서: 그 달 처리 현황 기록이 없을 때만
    items: c => {
      const by = {};
      bizApps()
        .filter(a => !!a.fee === (c.part === 'fee') && c.inR(a.ym || ''))
        .forEach(a => {
          by[a.ym] = (by[a.ym] || 0) + (+a.amt || 0);
        });
      return Object.entries(by)
        .filter(([k]) => !(c.gOf(k) && specRows(c.gOf(k)).length))
        .map(([k, amt]) => ({ name: '지급신청서 등록', ym: k, amt }));
    }
  }
];
function bgCtx(H, part, B, base) {
  const from = bgFrom(B, base),
    to = bgTo(B, base),
    inR = k => k >= from && k <= to,
    gOf = k => H.groups[histKey(biz, part, k)];
  return {
    H,
    part,
    base,
    from,
    to,
    inR,
    gOf,
    groups: Object.values(H.groups).filter(g => g.biz === biz && g.part === part && inR(g.ym)),
    hasSpec: (k, name) => !!(gOf(k) && gOf(k).specs && gOf(k).specs[name])
  };
}
function bgCalc(H, part, B, base) {
  const c = bgCtx(H, part, B, base);
  const done = sumOf(
    c.groups.flatMap(g => specList(g).flatMap(([, sp]) => (sp.rows || []).filter(r => rowPaid(sp, r)))),
    r => +r.amt || 0
  );
  // 자동 출처: 기안·출처·달마다 합침
  const m = new Map();
  BG_SOURCES.filter(s => !s.part || s.part === part).forEach(s =>
    s.items(c).forEach(i => {
      if (!i.amt) return;
      const k = [i.name, s.src, i.ym].join('\u0001'),
        o = m.get(k) || { name: i.name, src: s.src, ym: i.ym, amt: 0 };
      o.amt += i.amt;
      m.set(k, o);
    })
  );
  const auto = [...m.values()];
  // 실제 자료가 있는 기안·달: 처리 현황 기록(지출·미지출 모두) + 자동 출처
  const real = new Set([
    ...c.groups.flatMap(g => Object.keys(g.specs || {}).map(gk => gianLabel(gk) + '|' + g.ym)),
    ...auto.map(i => i.name + '|' + i.ym)
  ]);
  const extras = ((B && B.extra) || []).filter(x => c.inR(x.ym)).map(x => ({ ...x, amt: +x.amt || 0, rep: real.has(x.name + '|' + x.ym) }));
  const autoSum = sumOf(auto, i => i.amt),
    extraSum = sumOf(
      extras.filter(x => !x.rep),
      x => x.amt
    );
  return { from: c.from, to: c.to, done, auto, extras, autoSum, extraSum, plan: autoSum + extraSum };
}
// 추가 예정에서 고를 진행 중 기안: 수기 입력 기안·불러온 기안(정리 안 한 것) + 최근 처리 현황 기록의 기안. 운영 기간이 끝난 기안은 뺌
function bgGians(H, part, base) {
  const c = bgCtx(H, part, null, base),
    S = new Map(),
    recent = bgYmShift(todayYm(), -2);
  const put = n => {
    if (n && !S.has(n) && !perEnded(gianPeriod(n))) S.set(n, perTxt(gianPeriod(n)));
  };
  if (part === 'lec' && typeof gianEntries === 'function')
    gianEntries()
      .filter(e => !e.archived)
      .forEach(e => put(e.name));
  c.groups.filter(g => g.ym >= recent).forEach(g => Object.keys(g.specs || {}).forEach(gk => put(gianLabel(gk))));
  return [...S].sort((a, b) => a[0].localeCompare(b[0], 'ko'));
}

/* --- 화면 --- */
const BG_TIP = `<span class="hint tip" tabindex="0"><i class="ti">i</i><span class="tipbody"><b>지출 완료</b>: 처리 현황에서 지출로 표시한 청구액<br><b>지출 예정</b>: 처리 현황의 미지출 청구액 + 수기 입력 기안에 입력한 수업 총액(그 달이 처리 현황에 반영되기 전) + 등록한 지급신청서 금액(그 달 처리 현황 기록 전) + 추가 예정<br><b>추가 예정</b>: 같은 이름의 기안에 그 달 실제 자료가 생기면 계산에서 빠집니다.<br><b>잔액</b>: 예산 − 지출 완료 − 지출 예정<br>금액은 모두 청구액(세전), 달은 귀속 연월 기준입니다.</span></span>`;
const bgMoney = v => (v < 0 ? '−' : '') + fmtN(Math.abs(v));
function bgHtml(H, base) {
  const part = bgPart(),
    B = bgGet(H, part, base),
    label = (B && B.label) || BG_LABEL[part];
  if (!B || !B.amt)
    return `<div class="bg bg-none"><div class="bg-h"><b>예산 현황</b>${BG_TIP}<span class="st-src">${esc(label)} · ${base}학년도</span><span class="bg-sp"></span><button type="button" data-bgset="1">예산 설정</button></div><p>예산을 넣으면 지출 완료 · 지출 예정 · 잔액을 자동으로 계산합니다.</p></div>`;
  const C = bgCalc(H, part, B, base),
    left = B.amt - C.done - C.plan;
  return `<div class="bg"><div class="bg-h"><b>예산 현황</b>${BG_TIP}<span class="st-src">${esc(label)} · ${esc(bizName())}</span><span class="bg-sp"></span><button type="button" class="ghost" data-bgset="1">예산 설정</button></div>
    ${bgKpiHtml(B, C, left)}
    <details class="bg-det"${bgUi.open ? ' open' : ''}><summary>월별 지출 예정 <span class="st-src">${new Set([...C.auto, ...C.extras].map(i => i.ym)).size}개월 · ${fmtN(C.plan)}원</span></summary>
      ${bgMonthsHtml(B, C, base, left)}${bgAddHtml(H, part, base, C)}</details></div>`;
}
function bgKpiHtml(B, C, left) {
  const pct = v => (B.amt ? ((v / B.amt) * 100).toFixed(1) : '0.0') + '%';
  const W = Math.max(B.amt, C.done + C.plan),
    w = v => ((Math.max(0, v) / W) * 100).toFixed(2) + '%';
  return `<div class="bg-k">
      <div><small>예산</small><b>${fmtN(B.amt)}<i>원</i></b><em>${esc(perTxt({ from: C.from, to: C.to }))}</em></div>
      <div><small>지출 완료</small><b>${fmtN(C.done)}<i>원</i></b><em>${pct(C.done)}</em></div>
      <div><small>지출 예정</small><b>${fmtN(C.plan)}<i>원</i></b><em>${pct(C.plan)}${C.extraSum ? ` · 추가 예정 ${fmtN(C.extraSum)}` : ''}</em></div>
      <div class="${left < 0 ? 'neg' : 'left'}"><small>${left < 0 ? '부족' : '잔액'}</small><b>${fmtN(Math.abs(left))}<i>원</i></b><em>${left < 0 ? '예산을 넘습니다' : pct(left)}</em></div>
    </div>
    <div class="bg-bar" role="img" aria-label="지출 ${pct(C.done)}, 예정 ${pct(C.plan)}"><span class="d" style="width:${w(C.done)}"></span><span class="p" style="width:${w(C.plan)}"></span></div>
    <div class="bg-lg"><span><i class="d"></i>지출 완료 ${pct(C.done)}</span><span><i class="p"></i>지출 예정 ${pct(C.plan)}</span><span><i class="o"></i>${left < 0 ? '부족 ' + fmtN(-left) + '원' : '잔액 ' + pct(left)}</span></div>`;
}
// 월별 지출 예정: 달마다 한 줄(지출 예정 · 그 달 뒤 남는 예산), 누르면 기안별 내역
function bgMonthsHtml(B, C, base, left) {
  const items = [...C.auto, ...C.extras.map(x => ({ ...x, src: '추가 예정' }))];
  const months = [...new Set(items.map(i => i.ym))].sort();
  const start = B.amt - C.done;
  let run = start;
  const subRow = i =>
    `<tr class="bg-sub${i.rep ? ' bg-rep' : ''}"><td>${esc(i.name)}</td><td class="num">${fmtN(i.amt)}</td><td></td><td>` +
    (i.rep
      ? `<span class="st-tag" title="이 기안에 그 달 실제 자료가 있어 계산에서 뺐습니다">실제 자료로 바뀜</span>`
      : `<span class="st-tag${i.id ? ' bg-xt' : ''}">${esc(i.src)}</span>`) +
    (i.id ? ` <button type="button" class="st-lnk st-danger" data-bgdel="${eAttr(i.id)}" title="이 추가 예정 지우기">지우기</button>` : '') +
    `</td></tr>`;
  const body = months
    .map(k => {
      const it = items.filter(i => i.ym === k).sort((a, b) => !!a.id - !!b.id || a.name.localeCompare(b.name, 'ko')),
        tot = sumOf(
          it.filter(i => !i.rep),
          i => i.amt
        ),
        open = bgUi.months.has(k);
      run -= tot;
      const nG = new Set(it.filter(i => !i.id).map(i => i.name)).size,
        nX = it.filter(i => i.id && !i.rep).length,
        nR = it.filter(i => i.rep).length;
      const cnt = [nG ? `기안 ${nG}건` : '', nX ? `추가 예정 ${nX}건` : '', nR ? `바뀜 ${nR}건` : ''].filter(Boolean).join(' · ');
      return (
        `<tr class="bg-m${open ? ' on' : ''}${run < 0 ? ' neg' : ''}" data-bgm="${k}" role="button" tabindex="0" aria-expanded="${open}" title="누르면 ${open ? '내역 접기' : '기안별 내역'}"><td><span class="bg-car">${open ? '▾' : '▸'}</span><b>${bgYmLab(k, base)}</b></td><td class="num"><b>${fmtN(tot)}</b></td><td class="num bg-run">${bgMoney(run)}</td><td class="bg-cnt">${cnt}</td></tr>` +
        (open ? it.map(subRow).join('') : '')
      );
    })
    .join('');
  return `<p class="bg-start">예산 ${fmtN(B.amt)} − 지출 완료 ${fmtN(C.done)} = <b>${bgMoney(start)}원</b>에서 시작</p>
    <div class="st-scroll"><table class="st bg-t"><thead><tr><th>귀속 월</th><th class="num">지출 예정</th><th class="num">그 달 뒤 남는 예산</th><th>내역</th></tr></thead><tbody>
      ${body || '<tr><td colspan="4" class="bg-emp">지출 예정이 없습니다.</td></tr>'}
      <tr class="sum${left < 0 ? ' neg' : ''}"><td>합계</td><td class="num">${fmtN(C.plan)}</td><td class="num bg-run">${bgMoney(left)}</td><td></td></tr>
    </tbody></table></div>`;
}
// 추가 예정 넣기: 진행 중 기안 고르기(또는 새 이름) · 시작 월~끝 월 · 월 금액
function bgAddHtml(H, part, base, C) {
  const gs = bgGians(H, part, base),
    F = bgUi.form,
    yms = bgYms(C.from, C.to),
    def = yms.includes(todayYm()) ? todayYm() : yms[0];
  const g = F.g && (F.g === BG_NEW || gs.some(([n]) => n === F.g)) ? F.g : gs.length ? gs[0][0] : BG_NEW,
    f = yms.includes(F.f) ? F.f : def,
    t = yms.includes(F.t) && F.t >= f ? F.t : f;
  const opt = (k, sel) => `<option value="${k}"${k === sel ? ' selected' : ''}>${+k.slice(0, 4)}년 ${+k.slice(5)}월</option>`;
  const gOpts =
    (gs.length
      ? `<optgroup label="진행 중인 기안">${gs.map(([n, p]) => `<option value="${eAttr(n)}"${n === g ? ' selected' : ''}>${esc(n)}${p ? ` (운영 ${esc(p)})` : ''}</option>`).join('')}</optgroup>`
      : '') + `<option value="${BG_NEW}"${g === BG_NEW ? ' selected' : ''}>새 이름 직접 입력…</option>`;
  return `<div class="bg-add"><b>추가 예정 넣기</b>
      <select id="bgExG" aria-label="기안">${gOpts}</select>
      <input id="bgExN" placeholder="새 이름 (예: 겨울방학 집합센터)" aria-label="새 이름" value="${eAttr(F.n)}"${g === BG_NEW ? '' : ' hidden'}>
      <select id="bgExF" aria-label="시작 월">${yms.map(k => opt(k, f)).join('')}</select><span>~</span><select id="bgExT" aria-label="끝 월">${yms.map(k => opt(k, t)).join('')}</select>
      <input id="bgExA" class="bg-amt" inputmode="numeric" placeholder="월 금액" aria-label="월 금액">
      <span id="bgExP" class="st-src"></span><button type="button" data-bgadd="1">추가</button></div>`;
}
// 넣기 칸 읽기 · 미리보기(몇 개월 · 합계)
function bgAddRead() {
  const g = $('bgExG').value,
    f = $('bgExF').value,
    t = $('bgExT').value;
  return { g, name: g === BG_NEW ? exactName($('bgExN').value) : g, f, t, yms: f <= t ? bgYms(f, t) : [], amt: Math.round(toNum($('bgExA').value)) };
}
function bgAddPreview() {
  if (!$('bgExG')) return;
  const A = bgAddRead();
  $('bgExN').hidden = A.g !== BG_NEW;
  Object.assign(bgUi.form, { g: A.g, n: $('bgExN').value, f: A.f, t: A.t });
  $('bgExP').textContent = !A.yms.length ? '시작 월이 끝 월보다 늦습니다' : A.amt > 0 ? `${A.yms.length}개월 · ${fmtN(A.amt * A.yms.length)}원` : '';
  $('bgExP').style.color = A.yms.length ? '' : '#B42318';
}

/* --- 동작 --- */
async function bgSetOpen() {
  const H = await histLoad(),
    part = bgPart(),
    base = bgBase(),
    B = bgGet(H, part, base),
    KN = isFee() ? '자문료' : '강사료';
  let d = $('tmDlg');
  if (!d) {
    d = document.createElement('dialog');
    d.id = 'tmDlg';
    document.body.appendChild(d);
  }
  d.className = 'per bgdlg';
  d.innerHTML = `<h3>예산 설정 · ${base}학년도 ${KN}</h3>
    <p class="td-sub">${esc(bizName())} · 사업별로 강사료와 자문료 예산을 따로 둡니다. 금액은 청구액(세전) 기준입니다.</p>
    <label class="bg-f">비목 <input id="bgL" value="${eAttr((B && B.label) || BG_LABEL[part])}"></label>
    <label class="bg-f">예산 금액 <input id="bgA" class="bg-amt" inputmode="numeric" value="${B && B.amt ? fmtN(B.amt) : ''}" placeholder="예: 80,000,000"></label>
    <div class="pr-row"><span class="bg-fl">기간</span><input type="month" id="bgF" value="${eAttr(bgFrom(B, base))}" aria-label="시작 월"><span>~</span><input type="month" id="bgT" value="${eAttr(bgTo(B, base))}" aria-label="끝 월"></div>
    <div class="tm-act"><span id="bgErr" style="color:#B42318;margin-right:auto"></span>${B ? '<button type="button" class="ghost ma-danger" id="bgDel">예산 지우기</button>' : ''}<button type="button" class="ghost" id="tmNo">취소</button><button type="button" id="tmOk">저장</button></div>`;
  const q = s => d.querySelector(s),
    err = q('#bgErr');
  const put = async (v, btn, msg) => {
    busyBtn(btn);
    await bgPut(H, part, base, v);
    d.close();
    render();
    showMsg(msg);
  };
  q('#tmNo').onclick = () => d.close();
  if (B)
    q('#bgDel').onclick = () => {
      if (confirm(`${base}학년도 ${KN} 예산(${fmtN(B.amt || 0)}원)과 추가 예정 ${(B.extra || []).length}건을 지울까요?`))
        put(null, q('#bgDel'), `${base}학년도 예산을 지웠습니다`);
    };
  q('#tmOk').onclick = () => {
    const amt = Math.round(toNum(q('#bgA').value)),
      f = q('#bgF').value,
      t = q('#bgT').value,
      label = exactName(q('#bgL').value) || BG_LABEL[part];
    if (!(amt > 0)) return (err.textContent = '예산 금액을 넣으세요');
    if (!f || !t) return (err.textContent = '기간을 넣으세요');
    if (f > t) return (err.textContent = '시작 월이 끝 월보다 늦습니다');
    const of = bgFrom(B, base),
      ot = bgTo(B, base);
    if (B && B.amt && (B.amt !== amt || of !== f || ot !== t)) {
      const ch = [
        B.amt !== amt ? `금액 ${fmtN(B.amt)} → ${fmtN(amt)}원` : '',
        of !== f || ot !== t ? `기간 ${perTxt({ from: of, to: ot })} → ${perTxt({ from: f, to: t })}` : ''
      ]
        .filter(Boolean)
        .join('\n');
      if (!confirm(`예산을 바꿀까요?\n\n${ch}`)) return;
    }
    put(
      { ...(B || {}), amt, from: f, to: t, label, extra: (B && B.extra) || [], at: new Date().toISOString() },
      q('#tmOk'),
      `${base}학년도 ${label} 예산 ${fmtN(amt)}원 저장`
    );
  };
  d.querySelectorAll('input').forEach(x => x.addEventListener('input', () => (err.textContent = '')));
  d.showModal();
  q('#bgA').focus();
}
async function bgExtraAdd(btn) {
  const A = bgAddRead(),
    bad = t => (showMsg(t, '#B42318'), false);
  if (!A.name) return (bad('추가 예정 기안을 고르거나 새 이름을 넣으세요'), $('bgExN').focus());
  if (!A.yms.length) return bad('시작 월이 끝 월보다 늦습니다');
  if (!(A.amt > 0)) return (bad('월 금액을 넣으세요'), $('bgExA').focus());
  const H = await histLoad(),
    base = bgBase(),
    B = bgGet(H, bgPart(), base);
  if (!B) return;
  const same = x => x.name === A.name && A.yms.includes(x.ym),
    dup = (B.extra || []).filter(same);
  if (
    dup.length &&
    !confirm(
      `「${A.name}」 추가 예정이 이미 있는 달(${dup.map(x => bgYmLab(x.ym, base)).join(', ')})은 새 금액 ${fmtN(A.amt)}원으로 바꿉니다. 계속할까요?`
    )
  )
    return;
  busyBtn(btn);
  B.extra = [...(B.extra || []).filter(x => !same(x)), ...A.yms.map(ym => ({ id: bgId(), name: A.name, ym, amt: A.amt }))];
  await histSave();
  render();
  showMsg(
    `추가 예정 「${A.name}」 ${A.yms.length > 1 ? `${bgYmLab(A.f, base)}~${bgYmLab(A.t, base)} ${A.yms.length}개월` : ymText(A.f)} 월 ${fmtN(A.amt)}원을 넣었습니다`
  );
}
async function bgExtraDel(id) {
  const H = await histLoad(),
    B = bgGet(H, bgPart(), bgBase()),
    x = B && (B.extra || []).find(e => e.id === id);
  if (!x || !confirm(`추가 예정 「${x.name}」 ${ymText(x.ym)} ${fmtN(+x.amt)}원을 지울까요?`)) return;
  B.extra = B.extra.filter(e => e.id !== id);
  await histSave();
  render();
  showMsg(`추가 예정 「${x.name}」을 지웠습니다`);
}
function bgToggleM(k) {
  if (bgUi.months.has(k)) bgUi.months.delete(k);
  else bgUi.months.add(k);
  render();
  setTimeout(() => {
    const r = document.querySelector(`[data-bgm="${k}"]`);
    if (r) r.focus();
  });
}
$('paper').addEventListener('click', e => {
  if (mode !== 'stat') return;
  const t = e.target.closest('[data-bgset],[data-bgadd],[data-bgdel],[data-bgm]');
  if (!t) return;
  if (t.dataset.bgm) bgToggleM(t.dataset.bgm);
  else if (t.dataset.bgset) bgSetOpen();
  else if (t.dataset.bgadd) bgExtraAdd(t);
  else if (t.dataset.bgdel) bgExtraDel(t.dataset.bgdel);
});
$('paper').addEventListener('keydown', e => {
  if (mode !== 'stat') return;
  const m = (e.key === 'Enter' || e.key === ' ') && e.target.closest('[data-bgm]');
  if (m) {
    e.preventDefault();
    bgToggleM(m.dataset.bgm);
  } else if (e.key === 'Enter' && e.target.closest('.bg-add input')) {
    e.preventDefault();
    const b = document.querySelector('[data-bgadd]');
    if (b) b.click();
  }
});
['input', 'change'].forEach(ev =>
  $('paper').addEventListener(ev, e => {
    if (mode === 'stat' && e.target.closest('.bg-add')) bgAddPreview();
  })
);
document.addEventListener('focusout', e => {
  // 금액 칸: 쉼표 넣기
  if (e.target.classList && e.target.classList.contains('bg-amt')) {
    const v = Math.round(toNum(e.target.value));
    e.target.value = v ? fmtN(v) : '';
  }
});
document.addEventListener(
  'toggle',
  e => {
    if (e.target.classList && e.target.classList.contains('bg-det')) bgUi.open = e.target.open;
  },
  true
);
