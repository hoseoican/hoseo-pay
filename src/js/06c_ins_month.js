/* =====================================================================
   「다른 기안 강사료 합산」에서 고른 기안 → 개인별 현황표 묶음
   - 고르는 곳: 보험료 집계 위 「다른 기안 강사료 합산」 목록(insXDraw, 고른 것 INSX.sel[기안·달])
   - 보험료 집계 화면·산출서는 이 기안만(getInsGroups: 고른 기안에 같은 강사가 있으면 합산 + 기안별 세부내역 insXApply)
   - 개인별 현황표(insPsGroups)는 지금 기안(insCurGroup) + 고른 기안(INSX.cache ← insGianLoad)을 기안별 묶음으로
     여러 기안에 나온 강사는 한 줄로 합쳐 합산 후 원단위 절삭(insMergeGroups — 같은 사람은 sameName으로 비교)
   - 묶음 순서: 일부만 고르면 지금 기안이 맨 앞 + 고른 기안 이름 순
               모두 고르면 「이 달 전체 기안」: 모든 묶음을 기안 이름 순(어느 기안을 열어도 연번·파일이 같게)
   - 보험료 제외로 표시한 기안은 뺌(목록에도 안 나옴, 지금 기안이면 묶음에서 뺌)
   ===================================================================== */
const insAllYm = () => insXKey().split('|')[1]; // 'YYYY-MM'
// 고른 다른 기안들(읽은 자료 중 고른 것만). 아직 읽기 전이면 읽기를 시작하고 [](다 읽으면 화면을 다시 그림)
function insXPicked() {
  if (!insXAvail()) return [];
  const key = insXKey(),
    sel = INSX.sel[key] || [];
  if (!sel.length) return [];
  if (!INSX.cache[key]) insXLoad(key);
  return (INSX.cache[key] || []).filter(o => sel.includes(o.name));
}
const insSelOn = () => insXPicked().length > 0;
// 모두 고름 = 이 달 전체 기안
const insAllOn = () => {
  const n = insXPicked().length;
  return n > 0 && n === (INSX.cache[insXKey()] || []).length;
};
function insSelGroups() {
  const all = insAllOn(),
    name = gianCurName(),
    g = insSkipOf(biz, insAllYm(), name) ? null : insCurGroup(),
    cur = g ? [{ name: all ? name : g.name, people: g.people }] : [],
    others = insXPicked().map(o => ({ name: o.name, people: [...o.amt].map(([n, amt]) => ({ name: n, amt })) }));
  const byName = (a, b) => a.name.localeCompare(b.name, 'ko');
  return insMergeGroups(all ? [...cur, ...others].sort(byName) : [...cur, ...others.sort(byName)]);
}
// 개인별 현황표의 묶음: 취합 파일 → 이 기안 + 고른 다른 기안 → 이 기안만(보험료 집계와 같음)
const insPsGroups = () => (insFiles.length ? buildIns() : insSelOn() ? insSelGroups() : insGroupsNow());
lsDel('insView'); // 예전 「보기」 설정(이 기안만/이 달 전체 기안) → 목록의 [모두 선택]으로 바뀜
