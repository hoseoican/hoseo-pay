/* ===================== 지출일 등록 (2026.12.29-5) =====================
   지출일은 매달 다음 달 것이 공지됨 → 공지된 날짜를 등록해 두고, 지출일자를 넣는 곳(자료 등록의 달 띠 · 처리 현황의 기안별 명세)에서 단추로 고름
   payHist.payDays = ['YYYY-MM-DD', …](모든 사업 공용 · 동기화 19b 'ht|payDays'). 달력 칸은 그대로 두어 등록하지 않은 날짜도 넣을 수 있음
   흐름: 읽기(pdayList · pdayNext · pdayDef) → 고르는 줄(pdayPick) → 눌림 처리 → 등록 창(pdayOpen) */
const PDAY_SHOW = 3; // 고르는 줄에 보이는 다가오는 지출일 수
const pdayList = () => ((HIST && HIST.payDays) || []).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
const pdayNext = (n = PDAY_SHOW) =>
  pdayList()
    .filter(d => d >= bkDay())
    .slice(0, n);
const pdayDef = () => pdayNext(1)[0] || bkDay(); // 지출일자 칸의 처음 값: 가장 가까운 지출일(없으면 오늘)
const pdayText = d => `${+d.slice(5, 7)}. ${+d.slice(8, 10)}.(${'일월화수목금토'[new Date(d + 'T00:00:00').getDay()]})`;
// [지출일 등록] 단추: 처리 현황 맨 위에 하나(지출일은 기안별이 아니라 모든 사업 · 기안 공용이라 명세 줄 안에 두지 않음, 2026.12.30). 다음 지출일을 함께 보여 줌
function pdaySetBtn() {
  const n = pdayNext(1)[0];
  return `<button type="button" class="ghost st-pdset" data-pdayset="1" title="공지된 지출일을 등록해 두면 모든 사업 · 기안의 지출일자를 단추로 고를 수 있습니다">지출일 등록<small>${n ? '다음 ' + pdayText(n) : '등록한 날짜 없음'}</small></button>`;
}
// 지출일자 고르는 줄: 다가오는 지출일 단추 + 달력 칸(input은 부르는 쪽이 만든 것 그대로 — 값은 늘 이 칸이 가짐)
function pdayPick(inputHtml, cur) {
  const N = pdayNext(),
    chips = N.map(
      d =>
        `<button type="button" class="pd-chip${d === cur ? ' on' : ''}" data-pday="${d}" aria-pressed="${d === cur}" title="${+d.slice(0, 4)}년 ${pdayText(d)} 지출일">${pdayText(d)}</button>`
    ).join('');
  return `<span class="pday" role="group" aria-label="지출일자">${chips || '<span class="pd-none" title="처리 현황 맨 위 [지출일 등록]에서 넣습니다">등록한 지출일 없음</span>'}${inputHtml}</span>`;
}
// 단추를 누르면 같은 줄의 달력 칸에 넣고(change를 보내 각 화면이 기억), 눌린 표시만 바꿈
$('paper').addEventListener('click', e => {
  const c = e.target.closest('[data-pday]');
  if (c) {
    const box = c.closest('.pday'),
      inp = box.querySelector('input[type=date]');
    inp.value = c.dataset.pday;
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }
  if (e.target.closest('[data-pdayset]')) pdayOpen();
});
$('paper').addEventListener('change', e => {
  const box = e.target.closest && e.target.closest('.pday');
  if (!box || e.target.type !== 'date') return;
  box.querySelectorAll('[data-pday]').forEach(b => {
    const on = b.dataset.pday === e.target.value;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on);
  });
});
/* --- 등록 창: 날짜를 더하고 빼다가 [저장] — 지운 날짜가 있으면 한 번 더 확인 --- */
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
      : '<p class="pd-empty">등록한 지출일이 없습니다. 공지된 날짜를 골라 [추가]를 누르세요.</p>';
  };
  d.innerHTML = `<h3>지출일 등록</h3>
    <p class="td-sub">매달 공지되는 지출일을 등록해 두면 지출일자를 단추로 고를 수 있습니다. 모든 사업이 함께 씁니다.</p>
    <div class="pr-row"><label for="pdNew" class="bg-fl">날짜</label><input type="date" id="pdNew" value="${eAttr(bkDay())}"><button type="button" class="ghost" id="pdAdd">추가</button></div>
    <div id="pdBody" class="pd-body"></div>
    <div class="tm-act"><span id="pdErr" role="status" style="color:#B42318;margin-right:auto"></span><button type="button" class="ghost" id="tmNo">취소</button><button type="button" id="tmOk">저장</button></div>`;
  const q = s => d.querySelector(s);
  draw();
  q('#pdAdd').onclick = () => {
    const v = q('#pdNew').value;
    if (!v) return (q('#pdErr').textContent = '날짜를 고르세요');
    if (D.includes(v)) return (q('#pdErr').textContent = `${pdayText(v)}은 이미 있습니다`);
    q('#pdErr').textContent = '';
    D = [...D, v].sort();
    draw();
  };
  q('#pdBody').onclick = e => {
    const b = e.target.closest('[data-pdrm]');
    if (!b) return;
    D = D.filter(x => x !== b.dataset.pdrm);
    draw();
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
  q('#pdNew').focus();
}
