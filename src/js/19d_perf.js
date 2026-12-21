/* =====================================================================
   응답 시간 상자 (관리자에게만): 화면 오른쪽 아래 「실행: 0.048초 · 회선: 0.126초」, 누르면 최근 5건
   - 잴 것: 로그인 · 동기화 · 화면 전환. 회선 = 서버(Supabase)와 주고받은 시간(dbFetch가 perfNet으로 더함), 실행 = 전체 − 회선
   - 작업 안에서 또 시작하면(로그인 안의 동기화) 바깥 작업 하나로 셈(perfStart가 null을 돌려줌)
   ===================================================================== */
const PERF = { log: [], cur: null, open: false, max: 5 };
function perfStart(label) {
  if (PERF.cur && performance.now() - PERF.cur.t0 < 60000) return null; // 1분 넘게 끝나지 않은 작업(오류로 멈춤)은 버림
  return (PERF.cur = { label, t0: performance.now(), net: 0, nets: 0, extra: '' });
}
function perfNet(ms) {
  if (!PERF.cur) return;
  PERF.cur.net += ms;
  PERF.cur.nets++;
}
function perfEnd(op) {
  if (!op) return;
  if (PERF.cur === op) PERF.cur = null;
  const total = performance.now() - op.t0;
  PERF.log.unshift({ at: new Date(), label: op.label + op.extra, run: Math.max(0, total - op.net), net: op.nets ? op.net : null });
  PERF.log.length = Math.min(PERF.log.length, PERF.max);
  perfDraw();
}
const perfSec = ms => (ms == null ? '–' : (ms / 1000).toFixed(3) + '초');
function perfDraw() {
  const box = $('perfBox'),
    last = PERF.log[0];
  box.hidden = !(DB.me && DB.me.role === 'admin' && last);
  if (box.hidden) return;
  box.setAttribute('aria-expanded', String(PERF.open));
  box.classList.toggle('open', PERF.open);
  $('perfNow').innerHTML = `<span>실행: ${perfSec(last.run)}</span><span>회선: ${perfSec(last.net)}</span>`;
  $('perfNow').hidden = PERF.open;
  $('perfList').hidden = !PERF.open;
  if (PERF.open)
    $('perfList').innerHTML =
      '<span class="pf-h"><span>작업</span><span>실행 · 회선</span></span>' +
      PERF.log
        .map(
          r =>
            `<span><span>${pad2(r.at.getHours())}:${pad2(r.at.getMinutes())} ${esc(r.label)}</span><span>${perfSec(r.run).replace('초', '')} · ${perfSec(r.net)}</span></span>`
        )
        .join('');
}
$('perfBox').addEventListener('click', () => {
  PERF.open = !PERF.open;
  perfDraw();
});
