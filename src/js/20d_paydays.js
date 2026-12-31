/* ===================== 지출일 등록 (2026.12.29-5) =====================
   지출일은 매달 다음 달 것이 공지됨 → 공지된 날짜를 등록해 두고, 지출일자를 넣는 곳(자료 등록의 달 띠 · 처리 현황의 기안별 명세)에서 단추로 고름
   payHist.payDays = ['YYYY-MM-DD', …](모든 사업 공용 · 동기화 19b 'ht|payDays'). 달력 칸은 그대로 두어 등록하지 않은 날짜도 넣을 수 있음
   흐름: 읽기(pdayList · pdayNext · pdayDef) → 고르는 줄(pdayPick) → 눌림 처리 → 등록 창(pdayOpen: 달력에서 여러 날을 눌러 고름, 2026.12.30-2) */
const pdayList = () => ((HIST && HIST.payDays) || []).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
const pdayNext = (n = Infinity) =>
  pdayList()
    .filter(d => d >= bkDay())
    .slice(0, n);
const pdayDef = () => pdayNext(1)[0] || bkDay(); // 지출일자 칸의 처음 값: 가장 가까운 지출일(없으면 오늘)
const pdayText = d => `${+d.slice(5, 7)}. ${+d.slice(8, 10)}.(${'일월화수목금토'[new Date(d + 'T00:00:00').getDay()]})`;
// [지출일 등록] 단추: 처리 현황 맨 위에 하나(지출일은 기안별이 아니라 모든 사업 · 기안 공용이라 명세 줄 안에 두지 않음, 2026.12.30). 다음 지출일을 함께 보여 줌
function pdaySetBtn() {
  const n = pdayNext(1)[0];
  return `<button type="button" class="ghost st-pdset" data-pdayset="1" title="공지된 지출일을 등록해 두면 모든 사업 · 기안의 지출일자를 목록에서 고를 수 있습니다">지출일 등록<small>${n ? '다음 ' + pdayText(n) : '등록한 날짜 없음'}</small></button>`;
}
// 지출일자 고르는 줄(2026.12.30-4): 고르는 칸 하나 — 다가오는 지출일 모두(달별 묶음) + 「직접 고르기…」. 날짜가 많아도 줄 길이가 같음
// 달력 칸(input은 부르는 쪽이 만든 것 그대로 — 값은 늘 이 칸이 가짐)은 「직접 고르기」일 때만 보임. 등록한 지출일이 없으면 달력 칸 + 등록 창을 여는 글자 단추
const PDAY_SET = '@set'; // 고르는 칸 맨 아래 「지출일 등록…」 — 고르면 값은 그대로 두고 등록 창을 엶(자료 등록에서도 바로 등록, 2026.12.31)
function pdayPick(inputHtml, cur) {
  const N = pdayNext(Infinity);
  if (!N.length)
    return `<span class="pday" role="group" aria-label="지출일자">${inputHtml}<button type="button" class="st-lnk pd-none" data-pdayset="1" title="공지된 지출일을 등록해 두면 목록에서 고를 수 있습니다">등록한 지출일 없음 · 등록</button></span>`;
  const by = {};
  N.forEach(d => (by[d.slice(0, 7)] = by[d.slice(0, 7)] || []).push(d));
  const reg = N.includes(cur),
    groups = Object.keys(by)
      .map(
        m =>
          `<optgroup label="${+m.slice(0, 4)}년 ${+m.slice(5, 7)}월">${by[m].map(d => `<option value="${d}"${d === cur ? ' selected' : ''}>${pdayText(d)}</option>`).join('')}</optgroup>`
      )
      .join('');
  return `<span class="pday" role="group" aria-label="지출일자"><select class="pd-sel" aria-label="지출일 고르기" title="등록한 지출일 가운데 다가오는 날짜입니다">${groups}<option value=""${reg ? '' : ' selected'}>직접 고르기…</option><option value="${PDAY_SET}">지출일 등록…</option></select><span class="pd-direct"${reg ? ' hidden' : ''}>${inputHtml}</span></span>`;
}
// 고르는 칸을 바꾸면 같은 줄의 달력 칸에 넣고(change를 보내 각 화면이 기억), 「직접 고르기」면 달력 칸을 보여 줌
$('paper').addEventListener('click', e => {
  if (e.target.closest('[data-pdayset]')) pdayOpen();
});
$('paper').addEventListener('change', e => {
  const box = e.target.closest && e.target.closest('.pday');
  if (!box) return;
  const sel = box.querySelector('.pd-sel'),
    inp = box.querySelector('input[type=date]'),
    wrap = box.querySelector('.pd-direct');
  const sync = () => {
    sel.value = [...sel.options].some(o => o.value === inp.value) ? inp.value : '';
    wrap.hidden = !!sel.value;
  };
  if (e.target === sel) {
    if (sel.value === PDAY_SET) {
      sync(); // 고른 날짜는 그대로
      return pdayOpen();
    }
    wrap.hidden = !!sel.value;
    if (!sel.value) return inp.focus();
    inp.value = sel.value;
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  } else if (e.target === inp && sel) {
    // 달력 칸에서 고른 날짜가 등록한 지출일이면 그 항목으로, 아니면 「직접 고르기」
    sync();
  }
});
/* --- 등록 창: 달력에서 날짜를 눌러 넣고 빼다가 [저장] — 지운 날짜가 있으면 한 번 더 확인 --- */
async function pdayOpen() {
  const H = await histLoad(),
    was = pdayList();
  let D = [...was];
  const d = dlgGet('tmDlg', 'per pddlg');
  const draw = () => {
    const by = {};
    D.forEach(x => (by[x.slice(0, 7)] = by[x.slice(0, 7)] || []).push(x));
    const today = bkDay(),
      months = Object.keys(by).sort().reverse();
    d.querySelector('#pdBody').innerHTML = months.length
      ? months
          .map(
            m =>
              `<div class="pd-m"><b>${+m.slice(0, 4)}년 ${+m.slice(5, 7)}월</b><span class="pd-days">${by[m].map(x => `<span class="pd-d${x < today ? ' past' : ''}">${pdayText(x)}<button type="button" data-pdrm="${x}" aria-label="${pdayText(x)} 지우기">×</button></span>`).join('')}</span></div>`
          )
          .join('')
      : '<p class="pd-empty">등록한 지출일이 없습니다. 달력에서 공지된 날짜를 누르세요.</p>';
  };
  d.innerHTML = `<h3>지출일 등록</h3>
    <p class="td-sub">공지된 지출일을 달력에서 눌러 고릅니다. 여러 날을 한 번에 고를 수 있고, 다시 누르면 빠집니다. 모든 사업 · 기안이 함께 씁니다.</p>
    <div class="pd-cal"><div class="pd-calh"><button type="button" class="ghost sm" id="pdPrev" aria-label="이전 달">‹</button><b id="pdYm" aria-live="polite"></b><button type="button" class="ghost sm" id="pdNext" aria-label="다음 달">›</button></div>
      <div class="pd-wk" aria-hidden="true">${[...'일월화수목금토'].map(w => `<span>${w}</span>`).join('')}</div><div class="pd-grid" id="pdGrid" role="group" aria-label="지출일로 고를 날짜"></div></div>
    <h4 class="pd-h4">등록한 지출일 <small id="pdCnt"></small></h4>
    <div id="pdBody" class="pd-body"></div>
    <div class="tm-act"><button type="button" class="ghost" id="tmNo">취소</button><button type="button" id="tmOk">저장</button></div>`;
  const q = s => d.querySelector(s);
  // 달력: 그 달의 날짜 단추(누르면 넣고 빼기). 처음 보이는 달 = 이번 달에 지출일이 이미 있고 다음 달이 비었으면 다음 달(다음 달 것이 공지되므로)
  const ymAdd = (ym, n) => {
    const t = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1);
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`;
  };
  const has = ym => D.some(x => x.startsWith(ym));
  let ym = bkDay().slice(0, 7);
  if (has(ym) && !has(ymAdd(ym, 1))) ym = ymAdd(ym, 1);
  const cal = focusDay => {
    const y = +ym.slice(0, 4),
      m = +ym.slice(5, 7),
      first = new Date(y, m - 1, 1).getDay(),
      last = new Date(y, m, 0).getDate(),
      today = bkDay();
    q('#pdYm').textContent = `${y}년 ${m}월`;
    q('#pdGrid').innerHTML =
      '<span></span>'.repeat(first) +
      Array.from({ length: last }, (_, i) => {
        const day = `${ym}-${String(i + 1).padStart(2, '0')}`,
          on = D.includes(day),
          wd = (first + i) % 7;
        return `<button type="button" class="pd-day${on ? ' on' : ''}${day === today ? ' today' : ''}${day < today ? ' past' : ''}${wd === 0 ? ' sun' : wd === 6 ? ' sat' : ''}" data-day="${day}" aria-pressed="${on}" aria-label="${m}월 ${i + 1}일 ${'일월화수목금토'[wd]}요일${day === today ? ' (오늘)' : ''}">${i + 1}</button>`;
      }).join('');
    if (focusDay) {
      const b = q(`#pdGrid [data-day="${focusDay}"]`);
      if (b) b.focus();
    }
  };
  const all = () => {
    draw();
    q('#pdCnt').textContent = D.length ? `${D.length}개` : '';
  };
  const move = n => {
    ym = ymAdd(ym, n);
    cal();
  };
  q('#pdPrev').onclick = () => move(-1);
  q('#pdNext').onclick = () => move(1);
  q('#pdGrid').onclick = e => {
    const b = e.target.closest('[data-day]');
    if (!b) return;
    const v = b.dataset.day;
    D = D.includes(v) ? D.filter(x => x !== v) : [...D, v].sort();
    cal(v);
    all();
  };
  // 화살표 키로 날짜 사이를 옮김(달을 넘어가면 그 달로)
  q('#pdGrid').onkeydown = e => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key],
      b = e.target.closest('[data-day]');
    if (!step || !b) return;
    e.preventDefault();
    const t = new Date(b.dataset.day + 'T00:00:00');
    t.setDate(t.getDate() + step);
    const to = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    if (to.slice(0, 7) !== ym) ym = to.slice(0, 7);
    cal(to);
  };
  cal();
  all();
  q('#pdBody').onclick = e => {
    const b = e.target.closest('[data-pdrm]');
    if (!b) return;
    D = D.filter(x => x !== b.dataset.pdrm);
    cal();
    all();
  };
  q('#tmNo').onclick = () => {
    if (D.join() !== was.join() && !confirm('고친 지출일을 저장하지 않고 닫을까요?')) return;
    d.close();
  };
  q('#tmOk').onclick = async () => {
    const gone = was.filter(x => !D.includes(x));
    if (
      gone.length &&
      !confirm(
        `지출일 ${gone.length}개를 지웁니다.\n${gone.map(pdayText).join(', ')}\n\n이미 넣은 지출일자 · 지출 예정일은 바뀌지 않습니다. 지울까요?`
      )
    )
      return;
    busyBtn(q('#tmOk'));
    H.payDays = D;
    await histSave();
    d.close();
    render();
    showMsg(`지출일 ${D.length}개를 저장했습니다`);
  };
  if (!d.open) d.showModal();
  (q('#pdGrid .today') || q('#pdGrid [data-day]')).focus();
}
