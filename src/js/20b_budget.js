/* =====================================================================
   예산 현황 (처리 현황 위쪽): 사업 · 강사료/자문료 · 학년도마다 예산 하나
   IndexedDB payHist.budget[biz][part][학년도] = { amt, from, to, label, extra:[{id, name, ym, amt}], at }
   - 지출 완료: 처리 현황에서 지출로 표시한 청구액
   - 지출 예정(자동): 처리 현황 미지출 + 수기 입력 기안의 수업(그 달 처리 현황 반영 전) + 등록한 지급신청서(그 달 처리 현황 기록 전)
   - 추가 예정: 아직 기안·수업이 없는 계획(직접 입력)
   금액은 모두 청구액(세전), 달은 귀속 연월 기준
   ===================================================================== */
const BG_LABEL = { lec: '외부인건비(지자체)', fee: '외부인건비(국고)' };
var bgOpen = true; // 월별 지출 예정 펼침
const bgOpenM = new Set(); // 내역을 펼친 달
const bgPart = () => (isFee() ? 'fee' : 'lec');
function bgGet(H, part, base) {
  return (((H.budget || {})[biz] || {})[part] || {})[base] || null;
}
const bgFrom = (B, base) => (B && B.from) || `${base}-03`;
const bgTo = (B, base) => (B && B.to) || `${base + 1}-02`;
function bgYms(from, to) {
  const a = [];
  let y = +from.slice(0, 4),
    m = +from.slice(5);
  for (let k = from; k <= to && a.length < 60;) {
    a.push(k);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
    k = `${y}-${pad2(m)}`;
  }
  return a;
}
function bgCalc(H, part, B, base) {
  const from = bgFrom(B, base),
    to = bgTo(B, base),
    inR = k => k >= from && k <= to;
  let done = 0;
  const plan = new Map(); // 기안 이름 + 출처 → { name, src, by:{ym:amt} }
  const add = (name, src, ym, amt) => {
    if (!amt) return;
    const key = name + '\u0001' + src,
      o = plan.get(key) || { name, src, by: {} };
    o.by[ym] = (o.by[ym] || 0) + amt;
    plan.set(key, o);
  };
  const gOf = k => H.groups[histKey(biz, part, k)];
  // 처리 현황 기록
  Object.values(H.groups).forEach(g => {
    if (g.biz !== biz || g.part !== part || !inR(g.ym)) return;
    specList(g).forEach(([gk, sp]) =>
      (sp.rows || []).forEach(r => {
        if (rowPaid(sp, r)) done += +r.amt || 0;
        else add(gianLabel(gk), '처리 현황 미지출', g.ym, +r.amt || 0);
      })
    );
  });
  // 수기 입력 기안의 수업 (그 기안·그 달이 처리 현황에 없을 때만)
  if (part === 'lec') {
    const list =
      typeof wsReady !== 'undefined' && wsReady
        ? wsBizList().map(w => ({ name: w.name, W: w.id === wsets.cur ? work : w.work }))
        : [{ name: tlName(), W: work }];
    list.forEach(({ name, W }) =>
      Object.entries((W && W.lessons) || {}).forEach(([k, L]) => {
        const g = gOf(k);
        if (!inR(k) || (g && g.specs && g.specs[name])) return;
        add(name, '수업 입력', k, lesTot((L || []).filter(x => hasName(x.name))));
      })
    );
  }
  // 등록한 지급신청서 (그 달 처리 현황 기록이 없을 때만)
  const byYm = {};
  bizApps()
    .filter(a => !!a.fee === (part === 'fee') && inR(a.ym || ''))
    .forEach(a => {
      byYm[a.ym] = (byYm[a.ym] || 0) + (+a.amt || 0);
    });
  Object.entries(byYm).forEach(([k, s]) => {
    const g = gOf(k);
    if (!(g && specRows(g).length)) add('지급신청서 등록', '신청서 등록', k, s);
  });
  const rows = [...plan.values()].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const extras = ((B && B.extra) || []).filter(x => inR(x.ym)).sort((a, b) => (a.ym + a.name).localeCompare(b.ym + b.name, 'ko'));
  const planSum = sumOf(rows, o => sumOf(Object.values(o.by), v => v)),
    extraSum = sumOf(extras, x => +x.amt || 0);
  return { from, to, done, rows, extras, planSum, extraSum };
}
function bgHtml(H, base) {
  const part = bgPart(),
    B = bgGet(H, part, base),
    label = (B && B.label) || BG_LABEL[part];
  const tip = `<span class="hint tip" tabindex="0"><i class="ti">i</i><span class="tipbody"><b>지출 완료</b>: 처리 현황에서 지출로 표시한 청구액<br><b>지출 예정</b>: 처리 현황의 미지출 청구액 + 수기 입력 기안에 입력한 수업 총액(그 달이 처리 현황에 반영되기 전) + 등록한 지급신청서 금액(그 달 처리 현황 기록 전) + 추가 예정(직접 입력)<br><b>잔액</b>: 예산 − 지출 완료 − 지출 예정<br>금액은 모두 청구액(세전), 달은 귀속 연월 기준입니다.</span></span>`;
  if (!B || !B.amt)
    return `<div class="bg bg-none"><div class="bg-h"><b>예산 현황</b>${tip}<span class="st-src">${esc(label)} · ${base}학년도</span><span class="bg-sp"></span><button type="button" data-bgset="1">예산 설정</button></div><p>예산을 넣으면 지출 완료 · 지출 예정 · 잔액을 자동으로 계산합니다.</p></div>`;
  const C = bgCalc(H, part, B, base),
    plan = C.planSum + C.extraSum,
    left = B.amt - C.done - plan;
  const pct = v => (B.amt ? ((v / B.amt) * 100).toFixed(1) : '0.0') + '%';
  const W = Math.max(B.amt, C.done + plan),
    w = v => ((Math.max(0, v) / W) * 100).toFixed(2) + '%';
  const kpi = `<div class="bg-k">
      <div><small>예산</small><b>${fmtN(B.amt)}<i>원</i></b><em>${esc(perTxt({ from: C.from, to: C.to }))}</em></div>
      <div><small>지출 완료</small><b>${fmtN(C.done)}<i>원</i></b><em>${pct(C.done)}</em></div>
      <div><small>지출 예정</small><b>${fmtN(plan)}<i>원</i></b><em>${pct(plan)}${C.extraSum ? ` · 추가 예정 ${fmtN(C.extraSum)}` : ''}</em></div>
      <div class="${left < 0 ? 'neg' : 'left'}"><small>${left < 0 ? '부족' : '잔액'}</small><b>${fmtN(Math.abs(left))}<i>원</i></b><em>${left < 0 ? '예산을 넘습니다' : pct(left)}</em></div>
    </div>`;
  const bar = `<div class="bg-bar" role="img" aria-label="지출 ${pct(C.done)}, 예정 ${pct(plan)}"><span class="d" style="width:${w(C.done)}"></span><span class="p" style="width:${w(plan)}"></span></div>
    <div class="bg-lg"><span><i class="d"></i>지출 완료 ${pct(C.done)}</span><span><i class="p"></i>지출 예정 ${pct(plan)}</span><span><i class="o"></i>${left < 0 ? '부족 ' + fmtN(-left) + '원' : '잔액 ' + pct(left)}</span></div>`;
  // 월별 지출 예정: 달마다 한 줄(지출 예정 · 그 달 뒤 남는 예산), 누르면 기안별 내역
  const months = [...new Set([...C.rows.flatMap(o => Object.keys(o.by)), ...C.extras.map(x => x.ym)])].sort();
  const items = k => [
    ...C.rows.filter(o => o.by[k]).map(o => ({ name: o.name, src: o.src, amt: o.by[k] })),
    ...C.extras.filter(x => x.ym === k).map(x => ({ name: x.name, src: '추가 예정', amt: +x.amt || 0, id: x.id }))
  ];
  const mLab = k => `${k.slice(0, 4) !== String(base) ? `${+k.slice(0, 4)}. ` : ''}${+k.slice(5)}월`;
  const money = v => (v < 0 ? '−' : '') + fmtN(Math.abs(v));
  const start = B.amt - C.done;
  let run = start;
  const body = months
    .map(k => {
      const it = items(k),
        tot = sumOf(it, x => x.amt),
        open = bgOpenM.has(k);
      run -= tot;
      const nG = new Set(it.filter(x => !x.id).map(x => x.name)).size,
        nX = it.filter(x => x.id).length;
      const cnt = [nG ? `기안 ${nG}건` : '', nX ? `추가 예정 ${nX}건` : ''].filter(Boolean).join(' · ');
      const sub = open
        ? it
            .map(
              x =>
                `<tr class="bg-sub"><td>${esc(x.name)}</td><td class="num">${fmtN(x.amt)}</td><td></td><td><span class="st-tag${x.id ? ' bg-xt' : ''}">${esc(x.src)}</span>${x.id ? ` <button type="button" class="st-lnk st-danger" data-bgdel="${eAttr(x.id)}" title="이 추가 예정 지우기">지우기</button>` : ''}</td></tr>`
            )
            .join('')
        : '';
      return `<tr class="bg-m${open ? ' on' : ''}${run < 0 ? ' neg' : ''}" data-bgm="${k}" role="button" tabindex="0" aria-expanded="${open}" title="누르면 ${open ? '내역 접기' : '기안별 내역'}"><td><span class="bg-car">${open ? '▾' : '▸'}</span><b>${mLab(k)}</b></td><td class="num"><b>${fmtN(tot)}</b></td><td class="num bg-run">${money(run)}</td><td class="bg-cnt">${cnt}</td></tr>${sub}`;
    })
    .join('');
  const ymOpts = bgYms(C.from, C.to)
    .map(k => `<option value="${k}"${k === todayYm() ? ' selected' : ''}>${+k.slice(0, 4)}년 ${+k.slice(5)}월</option>`)
    .join('');
  const tbl = `<p class="bg-start">예산 ${fmtN(B.amt)} − 지출 완료 ${fmtN(C.done)} = <b>${money(start)}원</b>에서 시작</p>
    <div class="st-scroll"><table class="st bg-t"><thead><tr><th>귀속 월</th><th class="num">지출 예정</th><th class="num">그 달 뒤 남는 예산</th><th>내역</th></tr></thead><tbody>
      ${body || '<tr><td colspan="4" class="bg-emp">지출 예정이 없습니다.</td></tr>'}
      <tr class="sum${left < 0 ? ' neg' : ''}"><td>합계</td><td class="num">${fmtN(plan)}</td><td class="num bg-run">${money(left)}</td><td></td></tr>
    </tbody></table></div>
    <div class="bg-add"><b>추가 예정 넣기</b><span class="st-src">아직 기안·수업이 없는 계획</span><input id="bgExN" placeholder="이름 (예: 겨울방학 집합센터)" aria-label="추가 예정 이름"><select id="bgExM" aria-label="귀속 연월">${ymOpts}</select><input id="bgExA" class="bg-amt" inputmode="numeric" placeholder="금액" aria-label="금액"><button type="button" data-bgadd="1">추가</button></div>`;
  return `<div class="bg"><div class="bg-h"><b>예산 현황</b>${tip}<span class="st-src">${esc(label)} · ${esc(bizName())}</span><span class="bg-sp"></span><button type="button" class="ghost" data-bgset="1">예산 설정</button></div>
    ${kpi}${bar}
    <details class="bg-det"${bgOpen ? ' open' : ''}><summary>월별 지출 예정 <span class="st-src">${months.length}개월 · ${fmtN(plan)}원</span></summary>${tbl}</details></div>`;
}
// 예산 설정 창
async function bgSetOpen() {
  const H = await histLoad(),
    part = bgPart(),
    base = syOf(statYm || todayYm()),
    B = bgGet(H, part, base);
  let d = $('tmDlg');
  if (!d) {
    d = document.createElement('dialog');
    d.id = 'tmDlg';
    document.body.appendChild(d);
  }
  d.className = 'per bgdlg';
  d.innerHTML = `<h3>예산 설정 · ${base}학년도 ${isFee() ? '자문료' : '강사료'}</h3>
    <p class="td-sub">${esc(bizName())} · 사업별로 강사료와 자문료 예산을 따로 둡니다. 금액은 청구액(세전) 기준입니다.</p>
    <label class="bg-f">비목 <input id="bgL" value="${eAttr((B && B.label) || BG_LABEL[part])}"></label>
    <label class="bg-f">예산 금액 <input id="bgA" class="bg-amt" inputmode="numeric" value="${B && B.amt ? fmtN(B.amt) : ''}" placeholder="예: 80,000,000"></label>
    <div class="pr-row"><span class="bg-fl">기간</span><input type="month" id="bgF" value="${eAttr(bgFrom(B, base))}" aria-label="시작 월"><span>~</span><input type="month" id="bgT" value="${eAttr(bgTo(B, base))}" aria-label="끝 월"></div>
    <div class="tm-act"><span id="bgErr" style="color:#B42318;margin-right:auto"></span>${B ? '<button type="button" class="ghost ma-danger" id="bgDel">예산 지우기</button>' : ''}<button type="button" class="ghost" id="tmNo">취소</button><button type="button" id="tmOk">저장</button></div>`;
  const err = d.querySelector('#bgErr');
  d.querySelector('#tmNo').onclick = () => d.close();
  const put = async (v, btn, msg) => {
    busyBtn(btn);
    H.budget = H.budget || {};
    const BB = (H.budget[biz] = H.budget[biz] || {}),
      P = (BB[part] = BB[part] || {});
    if (v) P[base] = v;
    else delete P[base];
    await histSave();
    d.close();
    render();
    showMsg(msg);
  };
  const del = d.querySelector('#bgDel');
  if (del)
    del.onclick = () => {
      if (confirm(`${base}학년도 ${isFee() ? '자문료' : '강사료'} 예산(${fmtN(B.amt || 0)}원)과 추가 예정 ${(B.extra || []).length}건을 지울까요?`))
        put(null, del, `${base}학년도 예산을 지웠습니다`);
    };
  d.querySelector('#tmOk').onclick = () => {
    const amt = Math.round(toNum(d.querySelector('#bgA').value)),
      f = d.querySelector('#bgF').value,
      t = d.querySelector('#bgT').value,
      label = exactName(d.querySelector('#bgL').value) || BG_LABEL[part];
    if (!(amt > 0)) return (err.textContent = '예산 금액을 넣으세요');
    if (!f || !t) return (err.textContent = '기간을 넣으세요');
    if (f > t) return (err.textContent = '시작 월이 끝 월보다 늦습니다');
    if (B && B.amt && (B.amt !== amt || bgFrom(B, base) !== f || bgTo(B, base) !== t)) {
      const ch = [
        B.amt !== amt ? `금액 ${fmtN(B.amt)} → ${fmtN(amt)}원` : '',
        bgFrom(B, base) !== f || bgTo(B, base) !== t
          ? `기간 ${perTxt({ from: bgFrom(B, base), to: bgTo(B, base) })} → ${perTxt({ from: f, to: t })}`
          : ''
      ]
        .filter(Boolean)
        .join('\n');
      if (!confirm(`예산을 바꿀까요?\n\n${ch}`)) return;
    }
    put(
      { ...(B || {}), amt, from: f, to: t, label, extra: (B && B.extra) || [], at: new Date().toISOString() },
      d.querySelector('#tmOk'),
      `${base}학년도 ${label} 예산 ${fmtN(amt)}원 저장`
    );
  };
  d.querySelectorAll('input').forEach(x => x.addEventListener('input', () => (err.textContent = '')));
  d.showModal();
  d.querySelector('#bgA').focus();
}
async function bgExtraAdd(btn) {
  const name = exactName($('bgExN').value),
    ym = $('bgExM').value,
    amt = Math.round(toNum($('bgExA').value));
  if (!name) return (showMsg('추가 예정 이름을 넣으세요', '#B42318'), $('bgExN').focus());
  if (!(amt > 0)) return (showMsg('추가 예정 금액을 넣으세요', '#B42318'), $('bgExA').focus());
  const H = await histLoad(),
    part = bgPart(),
    base = syOf(statYm || todayYm()),
    B = bgGet(H, part, base);
  if (!B) return;
  busyBtn(btn);
  B.extra = B.extra || [];
  B.extra.push({ id: 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, ym, amt });
  await histSave();
  render();
  showMsg(`추가 예정 「${name}」 ${ymText(ym)} ${fmtN(amt)}원을 넣었습니다`);
}
async function bgExtraDel(id) {
  const H = await histLoad(),
    B = bgGet(H, bgPart(), syOf(statYm || todayYm())),
    x = B && (B.extra || []).find(e => e.id === id);
  if (!x || !confirm(`추가 예정 「${x.name}」 ${ymText(x.ym)} ${fmtN(+x.amt)}원을 지울까요?`)) return;
  B.extra = B.extra.filter(e => e.id !== id);
  await histSave();
  render();
  showMsg(`추가 예정 「${x.name}」을 지웠습니다`);
}
$('paper').addEventListener('click', e => {
  if (mode !== 'stat') return;
  const t = e.target.closest('[data-bgset],[data-bgadd],[data-bgdel],[data-bgm]');
  if (!t) return;
  if (t.dataset.bgm) return bgToggleM(t.dataset.bgm);
  if (t.dataset.bgset) bgSetOpen();
  else if (t.dataset.bgadd) bgExtraAdd(t);
  else if (t.dataset.bgdel) bgExtraDel(t.dataset.bgdel);
});
function bgToggleM(k) {
  if (bgOpenM.has(k)) bgOpenM.delete(k);
  else bgOpenM.add(k);
  render();
  setTimeout(() => {
    const r = document.querySelector(`[data-bgm="${k}"]`);
    if (r) r.focus();
  });
}
$('paper').addEventListener('keydown', e => {
  const m = mode === 'stat' && (e.key === 'Enter' || e.key === ' ') && e.target.closest('[data-bgm]');
  if (m) {
    e.preventDefault();
    return bgToggleM(m.dataset.bgm);
  }
  if (mode === 'stat' && e.key === 'Enter' && e.target.closest('.bg-add input')) {
    e.preventDefault();
    const b = document.querySelector('[data-bgadd]');
    if (b) b.click();
  }
});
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
    if (e.target.classList && e.target.classList.contains('bg-det')) bgOpen = e.target.open;
  },
  true
);
