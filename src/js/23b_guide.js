/* =====================================================================
   안내: 처음 쓰는 사람도 순서대로 따라갈 수 있게 (화면을 그릴 때마다 05 render가 guideDraw를 부름)
   - 확인할 것(#chkBox): 각 화면이 chkAdd()로 넣은 것을 「확인할 것 n건」 한 줄 + 목록 [고치러 가기]로 보임
   - 빈 화면 안내: 표가 비어 있으면 무엇을 먼저 할지와 바로 가는 단추
   - 다음 단계 띠(#nextBar): 화면 아래에 「지금 몇 번째 · 무엇을 확인 · [이전] [다음]」
   - 따라 하기(tour): 처음 한 번, 계정 메뉴 · 왼쪽 아래 「사용 방법」에서 다시. [건너뛰기] · Esc로 닫으면 다시 뜨지 않음
   ===================================================================== */
var CHK = { items: [], open: null }; // var: 시작할 때 05 render가 먼저 부를 수 있음. open = 사용자가 펼치거나 접은 상태(null = 3건 이하면 펼침)
var TOUR = { on: false, i: 0, steps: [], el: null, back: null };

/* ---------- 확인할 것 ---------- */
// who = 누구(이름 · 항목), what = 무엇을, fix = 고칠 곳: { el: 입력 칸 id, open: 펼칠 접는 칸 id } · { q: 표 안 선택자 } · { ros: 명부의 이름 } · { row: 표의 이름 }
function chkAdd(who, what, fix) {
  CHK.items.push({ who: String(who || ''), what: String(what || ''), fix: fix || null });
}
// 「이름: 내용」 모양의 목록을 그대로 받음(fixOf = 이름 → 고칠 곳)
function chkList(issues, fixOf) {
  (issues || []).forEach(t => {
    const i = t.indexOf(': '),
      who = i > 0 ? t.slice(0, i) : '',
      what = i > 0 ? t.slice(i + 2) : t;
    chkAdd(who, what, fixOf ? fixOf(who.replace(/\(.*\)$/, ''), what) : null);
  });
}
const chkCss = v => (window.CSS && CSS.escape ? CSS.escape(v) : String(v).replace(/["\\]/g, '\\$&'));
// 표에서 그 이름이 적힌 줄
function chkRow(name) {
  if (!name) return null;
  return [...$('paper').querySelectorAll('tbody tr')].find(tr =>
    [...tr.cells].some(td => {
      const inp = td.querySelector('input[type="text"], input:not([type])');
      return td.textContent.trim() === name || (inp && inp.value.trim() === name);
    })
  );
}
// 고치러 갈 수 있는가(입력 칸이 있는 곳) — 없으면 단추 이름이 [줄 보기]
const chkCanFix = f => !!(f && (f.el || f.q || (f.ros && srcInternal)));
function chkDraw() {
  const box = $('chkBox'),
    L = CHK.items;
  if (!L.length || mode === 'stat') {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }
  const names = [...new Set(L.map(x => x.who).filter(Boolean))];
  box.hidden = false;
  box.open = CHK.open === null ? L.length <= 3 : CHK.open;
  box.innerHTML =
    `<summary><span>확인할 것 ${L.length}건</span><span class="chk-who" title="${eAttr(names.join(' · '))}">${esc(names.slice(0, 4).join(' · '))}${names.length > 4 ? ` 외 ${names.length - 4}` : ''}</span></summary><ul>` +
    L.map(
      (x, i) =>
        `<li>${x.who ? `<b title="${eAttr(x.who)}">${esc(x.who)}</b>` : ''}<span>${esc(x.what)}</span>${x.fix ? `<button type="button" class="ghost sm" data-chk="${i}">${chkCanFix(x.fix) ? '고치러 가기' : '줄 보기'}</button>` : ''}</li>`
    ).join('') +
    '</ul>';
}
function chkFlash(el) {
  if (!el) return;
  el.classList.remove('chk-hit');
  void el.offsetWidth; // 같은 줄을 다시 눌러도 표시가 다시 나오게
  el.classList.add('chk-hit');
  setTimeout(() => el.classList.remove('chk-hit'), 1700);
}
function chkShow(row, inp) {
  if (!row && !inp) return showMsg('표에서 그 줄을 찾지 못했습니다. 성명 조회로 걸러 둔 것이 있으면 [전체 보기]를 눌러 보세요.');
  (row || inp).scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  chkFlash(row || inp.closest('.bf') || inp);
  if (inp) inp.focus({ preventScroll: true });
}
// 강사 명부에서 그 사람 줄로(수기 입력 자료)
function chkToRoster(name) {
  editView = 'ros';
  rosView = 'cur';
  lsSet('editView', editView);
  if (mode === 'edit') {
    modeChrome('edit');
    render();
  } else rvMode('edit');
  const inp = [...$('paper').querySelectorAll('input[data-t="ros"][data-f="name"]')].find(x => x.value.trim() === name);
  chkShow(inp && inp.closest('tr'), inp ? inp.closest('tr').querySelector('input[data-f="jumin"]') || inp : null);
  showMsg(`강사 명부의 「${name}」 줄입니다. 고친 뒤 원래 화면으로 돌아가면 바로 반영됩니다.`);
}
function chkGo(i) {
  const it = CHK.items[i],
    f = (it && it.fix) || {};
  if (f.el) {
    if (f.open && $(f.open)) $(f.open).open = true;
    return chkShow(null, $(f.el));
  }
  if (f.q) {
    const el = $('paper').querySelector(f.q);
    if (el) return chkShow(el.closest('tr'), el);
  }
  if (f.ros && srcInternal) return chkToRoster(f.ros);
  const row = chkRow(f.row || it.who);
  chkShow(row, null);
  if (row && !srcInternal)
    showMsg(`「${it.who}」 줄입니다. 이 값은 올린 ${srcHwp ? '지급신청서' : '엑셀'}에서 왔으므로, 원본을 고쳐 다시 올리면 바뀝니다.`);
}
$('chkBox').addEventListener('click', e => {
  const b = e.target.closest('[data-chk]');
  if (b) return chkGo(+b.dataset.chk);
  if (e.target.closest('summary')) CHK.open = !$('chkBox').open; // 사용자가 펼치거나 접은 상태를 기억(누른 때는 아직 바뀌기 전)
});

/* ---------- 빈 화면 안내 ---------- */
const EMPTY_GO = {
  edit: () => {
    editView = 'les';
    lsSet('editView', editView);
    rvMode('edit');
  },
  hwp: () => rvMode('hwp'),
  file: () => $('file').click()
};
// 표가 비어 있을 때: 지금 화면에서 무엇이 없어서 비었는지 + 먼저 할 일
function emptyDraw() {
  const paper = $('paper');
  if (paper.children.length || mode === 'stat' || mode === 'edit' || mode === 'hwp') return;
  if (!workLoaded || !aiswLoaded || !draftsLoaded) return; // 저장해 둔 자료를 읽는 중
  const fee = isFee(),
    w = bizCfg().ways,
    btn = (k, t, cls = 'ghost') => `<button type="button" class="${cls}" data-empty="${k}">${t}</button>`;
  let h, p, b;
  if (fee) {
    h = '이 달에 등록한 자문료 지급신청서가 없습니다';
    p = '자문료는 지급신청서(한글 .hwpx · .hwp)를 올리면 대량청구 · 지급신청서 · 인력 등록 자료가 만들어집니다.';
    b = btn('hwp', '지급신청서 등록으로', '');
  } else if (wb) {
    h = '이 화면에 보일 내용이 없습니다';
    p = $('msg').textContent || '불러온 자료에서 이 화면에 필요한 시트를 찾지 못했습니다.';
    b = '';
  } else if (mode === 'ins') {
    h = '보험료를 집계할 자료가 없습니다';
    p =
      '「자료 등록」에서 수업을 넣으면 그 기안의 보험료가 계산됩니다. 지역(사업)별 강사료 엑셀을 위 상자에 올리면 여러 파일을 한 장으로 취합합니다.';
    b = [w.man && btn('edit', '수기 입력으로', ''), btn('file', '강사료 엑셀 올리기')].filter(Boolean).join('');
  } else {
    h = '아직 불러온 자료가 없습니다';
    p =
      `먼저 「자료 등록」에서 ${[w.man && '이번 달 수업을 넣거나', w.app && '지급신청서를 올리세요'].filter(Boolean).join(' ') || '자료를 넣으세요'}.` +
      (w.xls ? ' 강사료 엑셀이 있으면 바로 불러와도 됩니다.' : '');
    const first = bizApp() ? ['hwp', 'edit'] : ['edit', 'hwp'];
    b = first
      .filter(k => (k === 'edit' ? w.man : w.app))
      .map((k, i) => btn(k, k === 'edit' ? '수기 입력으로' : '지급신청서 등록으로', i ? 'ghost' : ''))
      .concat(w.xls ? [btn('file', '엑셀 불러오기')] : [])
      .join('');
  }
  if (!fee && !wb) showMsg(''); // 다른 화면에서 남은 상태 글을 지움(안내 상자가 대신 알려 줌)
  paper.innerHTML = `<div class="emptybox"><h3>${esc(h)}</h3><p>${esc(p)}</p>${b ? `<div class="em-b">${b}</div>` : ''}<small>파일을 이 화면 위로 끌어다 놓아도 됩니다.</small></div>`;
}
onPaper('click', '[data-empty]', b => EMPTY_GO[b.dataset.empty]());

/* ---------- 다음 단계 띠 ---------- */
const NEXT_TXT = {
  'edit:les': '이번 달 수업의 일자 · 시간 · 단가를 넣습니다. 노란 칸은 공휴일 · 휴강인지 확인하세요.',
  'edit:ros': '강사의 개인식별번호 · 은행 · 계좌 · 주소 · 서명이 빠지지 않았는지 확인합니다.',
  hwp: '받은 지급신청서를 모두 올리고, 귀속 연월 · 건수와 표의 「확인」 칸을 봅니다.',
  info: '강사별 청구액과 계좌를 확인합니다. 이번 달에 뺄 사람은 왼쪽 체크를 끕니다.',
  days: '수업일과 차수를 확인하고 [출강 내역 저장] 또는 [통합 엑셀 저장]을 누릅니다.',
  ins: '보험료 금액을 확인하고 [보험료 산출서 저장]을 누릅니다.',
  acq: '취득신고 대상과 수업일 표시를 확인하고 [취득신고서 저장]을 누릅니다.',
  pay: '지출일과 청구내역을 확인하고 [일괄등록 파일 저장]을 누릅니다.',
  app: '제목 · 서명란을 확인하고 [지급신청서 저장]을 누릅니다.',
  reg: '실지급액 · 공제액을 확인하고 [인력 등록 파일 저장]을 누릅니다. 끝나면 처리 현황에서 지출을 표시합니다.'
};
const NEXT_NAME = { 'edit:les': '수기 입력', 'edit:ros': '강사 명부', stat: '처리 현황' };
const nextName = k => NEXT_NAME[k] || (MODE_META[k] || ['', k])[1];
const nextGroup = k => (k.startsWith('edit') || k === 'hwp' ? '자료 등록' : isReview(k) ? '내역 검토' : isPay(k) ? '지급 청구' : '처리 현황');
// 지금 자료 · 사업에 맞는 단계 순서
function nextSeq() {
  const w = bizCfg().ways;
  if (isFee()) return ['hwp', 'pay', 'app', 'reg', 'stat'];
  const reg =
    mode === 'hwp' || srcHwp ? ['hwp'] : mode === 'edit' || srcInternal || !wb ? (w.man ? ['edit:les', 'edit:ros'] : w.app ? ['hwp'] : []) : []; // 엑셀로 불러온 기안은 내역 검토부터
  const rev = ['info', 'days', ...(insSkipNow() ? [] : [...(insBiz() ? ['ins'] : []), 'acq'])];
  return [...reg, ...rev, 'pay', 'app', 'reg', 'stat'];
}
const nextCur = () => (mode === 'edit' ? (editView === 'ros' ? 'edit:ros' : 'edit:les') : mode);
function nextGo(k) {
  if (k.startsWith('edit')) {
    editView = k === 'edit:ros' ? 'ros' : 'les';
    lsSet('editView', editView);
    if (mode === 'edit') {
      modeChrome('edit');
      render();
    } else rvMode('edit');
  } else rvMode(k);
  window.scrollTo({ top: 0 });
  $('phName').focus({ preventScroll: true }); // 화면이 바뀐 것을 읽어 주게
}
function nextDraw() {
  const bar = $('nextBar'),
    cur = nextCur(),
    S = nextSeq(),
    i = S.indexOf(cur);
  if (mode === 'stat' || i < 0 || printing) {
    bar.hidden = true;
    return;
  }
  const grp = nextGroup(cur),
    inG = S.filter(k => nextGroup(k) === grp),
    prev = S[i - 1],
    next = S[i + 1];
  bar.hidden = false;
  bar.innerHTML =
    `<span class="nb-k">${esc(grp)} ${inG.indexOf(cur) + 1}/${inG.length}</span><span class="nb-sum"><b>${esc(nextName(cur))}</b> ${esc(NEXT_TXT[cur] || '')}</span>` +
    (prev ? `<button type="button" class="ghost" data-next="${prev}"><span aria-hidden="true">‹</span> 이전: ${esc(nextName(prev))}</button>` : '') +
    (next ? `<button type="button" class="b-sub" data-next="${next}">다음: ${esc(nextName(next))} <span aria-hidden="true">›</span></button>` : '');
}
$('nextBar').addEventListener('click', e => {
  const b = e.target.closest('[data-next]');
  if (b) nextGo(b.dataset.next);
});

function guideDraw() {
  try {
    emptyDraw();
    chkDraw();
    nextDraw();
    if (TOUR.on) tourPlace();
  } catch (e) {
    console.error(e);
  }
}

/* ---------- 따라 하기 ---------- */
// [찾을 곳, 제목, 설명] — 지금 화면에 보이는 곳만 차례로 짚음
const TOUR_STEPS = [
  ['#bizRow', '사업 고르기', '먼저 일할 사업을 고릅니다. 자료와 서식은 사업마다 따로 관리됩니다.'],
  ['#modes', '일하는 순서', '위에서 아래로 진행합니다. 1 자료 등록 → 2 내역 검토 → 3 지급 청구 → 4 처리 현황.'],
  [
    '#pageHead',
    '지금 화면과 저장 단추',
    '지금 보는 화면 이름과 강사료 · 자문료 구분이 여기에 있고, 그 화면에서 만드는 파일의 저장 단추가 오른쪽에 나옵니다.'
  ],
  ['#revFlow', '세부 단계', '메뉴 하나는 몇 단계로 나뉩니다. 파일을 저장한 단계에는 저장한 날짜가 붙습니다.'],
  ['#ctx', '기안과 달', '기안(지급 건)과 달을 고릅니다. 고른 달의 수업과 금액이 아래 표에 나옵니다.'],
  ['#nextBar', '다음 단계 띠', '지금 화면에서 확인할 것과 다음 단계를 알려 줍니다. [다음]을 누르며 따라가면 한 달 처리가 끝납니다.'],
  ['.sidefoot', '백업 · 계정 · 사용 방법', '자료 백업과 계정 메뉴가 여기에 있습니다. 이 안내는 「사용 방법」에서 언제든 다시 볼 수 있습니다.']
];
const tourSeen = () => lsGet('hp_tour') === '1';
const tourVisible = el => !!el && el.getClientRects().length > 0 && el.getBoundingClientRect().height > 4;
// force = 「사용 방법」에서 직접 열 때. 처음 한 번은 로그인 화면이 닫힌 뒤(19c gateHide)
function tourStart(force) {
  if (TOUR.on || (!force && tourSeen())) return;
  if (document.querySelector('dialog[open]') || !$('gate').hidden) return;
  TOUR.steps = TOUR_STEPS.filter(s => tourVisible(document.querySelector(s[0])));
  if (!TOUR.steps.length) return;
  TOUR.on = true;
  TOUR.i = 0;
  TOUR.back = document.activeElement;
  window.scrollTo(0, 0); // 위쪽(제목 줄 · 단계 칸 · 기안/달)이 제자리에 보이게
  const el = document.createElement('div');
  el.id = 'tour';
  el.innerHTML =
    '<div class="tour-block"></div><div class="tour-hole" aria-hidden="true"></div><div class="tour-pop" role="dialog" aria-modal="true" aria-labelledby="tourH" aria-describedby="tourP"><div aria-live="polite"><span class="tp-n" id="tourN"></span><h4 id="tourH"></h4><p id="tourP"></p></div><div class="tp-b"><button type="button" class="tp-x" data-tour="skip">건너뛰기</button><span class="sp"></span><button type="button" class="ghost" data-tour="prev">이전</button><button type="button" data-tour="next">다음</button></div></div>';
  document.body.appendChild(el);
  TOUR.el = el;
  $('app').inert = true;
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-tour]');
    if (!b) return;
    if (b.dataset.tour === 'skip') tourEnd();
    else tourStep(b.dataset.tour === 'prev' ? -1 : 1);
  });
  tourShow();
}
function tourShow() {
  const [, h, p] = TOUR.steps[TOUR.i],
    last = TOUR.i === TOUR.steps.length - 1,
    q = s => TOUR.el.querySelector(s);
  $('tourN').textContent = `사용 방법 ${TOUR.i + 1} / ${TOUR.steps.length}`;
  $('tourH').textContent = h;
  $('tourP').textContent = p;
  q('[data-tour="prev"]').hidden = TOUR.i === 0;
  q('[data-tour="next"]').textContent = last ? '마침' : '다음';
  q('[data-tour="skip"]').hidden = last;
  tourPlace();
  q('[data-tour="next"]').focus({ preventScroll: true });
}
// 짚는 곳 둘레에 구멍을 내고, 설명 상자를 그 옆(아래 → 위 → 오른쪽 순서로 자리가 있는 곳)에 둠
function tourPlace() {
  if (!TOUR.on) return;
  const t = document.querySelector(TOUR.steps[TOUR.i][0]),
    hole = TOUR.el.querySelector('.tour-hole'),
    pop = TOUR.el.querySelector('.tour-pop');
  if (!tourVisible(t)) return;
  const vh = innerHeight,
    vw = innerWidth;
  let r = t.getBoundingClientRect();
  if (r.top < 8 || r.bottom > vh - 8) {
    t.scrollIntoView({ block: r.height > vh * 0.7 ? 'start' : 'center' });
    r = t.getBoundingClientRect();
  }
  const pad = 6,
    x = Math.max(4, r.left - pad),
    y = Math.max(4, r.top - pad),
    w = Math.min(vw - x - 4, r.width + pad * 2),
    h = Math.min(vh - y - 4, r.height + pad * 2);
  Object.assign(hole.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
  const pw = pop.offsetWidth,
    ph = pop.offsetHeight,
    gap = 12;
  let px = Math.min(Math.max(12, x), vw - pw - 12),
    py = y + h + gap;
  if (py + ph > vh - 12) py = y - ph - gap; // 아래에 자리가 없으면 위
  if (py < 12) {
    // 위에도 없으면 오른쪽(왼쪽 메뉴처럼 세로로 긴 곳)
    py = Math.min(Math.max(12, y), vh - ph - 12);
    px = x + w + gap + pw <= vw - 12 ? x + w + gap : Math.max(12, x - pw - gap);
  }
  Object.assign(pop.style, { left: px + 'px', top: py + 'px' });
}
function tourStep(d) {
  const n = TOUR.i + d;
  if (n >= TOUR.steps.length) return tourEnd();
  if (n < 0) return;
  TOUR.i = n;
  tourShow();
}
function tourEnd() {
  if (!TOUR.on) return;
  TOUR.on = false;
  lsSet('hp_tour', '1');
  TOUR.el.remove();
  TOUR.el = null;
  $('app').inert = false;
  if (TOUR.back && TOUR.back.focus && document.contains(TOUR.back)) TOUR.back.focus({ preventScroll: true });
  bfAskSoon(); // 미뤄 둔 물음(09b)
}
document.addEventListener('keydown', e => {
  if (!TOUR.on) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    tourEnd();
  } else if (e.key === 'ArrowRight') tourStep(1);
  else if (e.key === 'ArrowLeft') tourStep(-1);
  else if (e.key === 'Tab') {
    // 설명 상자 안에서만 돌게
    const F = [...TOUR.el.querySelectorAll('button:not([hidden])')],
      i = F.indexOf(document.activeElement),
      n = e.shiftKey ? (i <= 0 ? F.length - 1 : i - 1) : i === F.length - 1 ? 0 : i + 1;
    e.preventDefault();
    F[n].focus();
  }
});
addEventListener('resize', () => TOUR.on && tourPlace());
addEventListener('scroll', () => TOUR.on && tourPlace(), true);
$('tourBtn').addEventListener('click', () => tourStart(true));

/* ---------- 뜨는 칸(details.pop: 통합 엑셀 시트 고르기 · 표 제목/날인란): 바깥을 누르거나 Esc를 누르면 닫힘 ---------- */
document.addEventListener('click', e => {
  document.querySelectorAll('details.pop[open]').forEach(d => {
    if (!d.contains(e.target)) d.open = false;
  });
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || TOUR.on) return;
  const d = document.querySelector('details.pop[open]');
  if (!d) return;
  d.open = false;
  d.querySelector('summary').focus();
});
