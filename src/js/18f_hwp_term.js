/* ---------- 연수 · 강의 신청서의 학기 칸 (2026.12.30-5) ----------
   개인별 한글 지급신청서 「내용」 첫 줄(00b trainLine)의 {학기} 자리: 귀속 월로 자동(1학기 · 여름방학 · 2학기 · 겨울방학),
   7월 · 12월처럼 학기와 방학이 겹치는 달은 기안마다 바꿈 — 기안은 학기분 · 방학분이 따로라 한 기안에는 한 가지 말만 들어감
   기억: payHist 그룹(사업|lec|연월)의 term[기안 이름] = '겨울방학' (보험료 제외 noIns와 같은 자리 — 동기화 · 이름 바꾸기 · 백업 합치기도 같이)
   흐름: 읽기(termYM · termSaved · termNow · termLine) → 화면 맞춤(termSync) → 바꾸기(termSet) → 저장 전 확인(termConfirm) */
const termYM = () => ({ y: +$('appYear').value.trim() || 0, m: +$('appMonth').value.trim() || 0 });
// 문구에 {학기}(또는 {학년도})가 있는 연수 · 강의 사업의 강사료 화면에서만 씀
const termUsed = () => isTrain() && !isFee() && /\{학기\}|\{학년도\}/.test(trainLine());
function termSaved() {
  try {
    const g = HIST && HIST.groups && HIST.groups[histKey(biz, 'lec', histYM())],
      v = g && g.term && g.term[histGian('lec') || ''];
    return TERMS.includes(v) ? v : '';
  } catch (e) {
    return '';
  }
}
const termAuto = () => termOf(termYM().y, termYM().m).term;
const termNow = () => termSaved() || termAuto();
const termLine = () => trainLine(biz, termYM().y, termYM().m, termNow());
const termMixed = () => !!TERM_MIXED[termYM().m]; // 학기와 방학이 겹치는 달
// 기안 이름 바꾸기 · 합치기 때 같이 옮김(20c insSkipMove와 같은 규칙)
function termMove(g, from, to) {
  if (!g.term || !g.term[from]) return;
  if (!g.term[to]) g.term[to] = g.term[from];
  delete g.term[from];
}
// 화면 맞춤(render마다): 칸 보이기 · 고른 값 · 들어갈 문구 미리 보기 · 겹치는 달 알림
function termSync() {
  const box = $('hwTermBox');
  if (!box) return;
  const on = mode === 'app' && termUsed() && !!termYM().m;
  box.hidden = !on;
  if (!on) return;
  const sel = $('hwTerm'),
    saved = termSaved();
  sel.innerHTML = `<option value="">자동: ${termAuto()}</option>` + TERMS.map(t => `<option value="${t}">${t}</option>`).join('');
  sel.value = saved;
  $('hwTermPrev').textContent = `내용: ${termLine()}`;
  $('hwTermNote').hidden = !termMixed() || !!saved; // 겹치는 달인데 자동 그대로일 때만
}
async function termSet(v) {
  const H = await histLoad(),
    ym = histYM(),
    gk = histGian('lec') || '',
    key = histKey(biz, 'lec', ym);
  const g = H.groups[key] || (H.groups[key] = { biz, part: 'lec', ym, specs: {}, files: [] });
  g.term = g.term || {};
  if (TERMS.includes(v)) g.term[gk] = v;
  else delete g.term[gk];
  await histSave();
}
$('hwTerm').addEventListener('change', async e => {
  const sel = e.target;
  sel.disabled = true;
  $('hwTermPrev').textContent = '저장 중…';
  try {
    await termSet(sel.value);
    showMsg(`${ymText(histYM())} 「${gianLabel(histGian('lec'))}」 신청서 학기: ${sel.value || '자동(' + termAuto() + ')'}`);
  } finally {
    sel.disabled = false;
    termSync();
  }
});
// 개인별 지급신청서를 만들기 전: 겹치는 달인데 자동 그대로면 어떤 말로 들어가는지 한 번 확인
function termConfirm() {
  if (!termUsed() || !termMixed() || termSaved()) return true;
  const m = termYM().m;
  return confirm(
    `${m}월은 학기와 방학이 겹치는 달입니다.\n\n신청서 「내용」이 아래처럼 들어갑니다.\n「${termLine()}」\n\n${TERM_MIXED[m]} 연수라면 [취소]를 누르고 「학기」 칸에서 「${TERM_MIXED[m]}」을 고르세요. 이대로 만들까요?`
  );
}
