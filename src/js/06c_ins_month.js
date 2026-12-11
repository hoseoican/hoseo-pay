/* =====================================================================
   보험료 집계 「다른 기안 강사료 합산」에서 고른 기안을 기안별 묶음으로 한 화면에
   - 고르는 곳: 보험료 집계 위 「다른 기안 강사료 합산」 목록(insXDraw, 고른 것 insXSel[기안·달])
   - 지금 기안은 화면 자료 그대로(insCurGroup), 다른 기안은 insXCache ← insGianLoad(수기 → 처리 현황 기록 → 엑셀)
   - 여러 기안에 나온 강사는 한 줄로 합쳐 합산 후 원단위 절삭(insMergeGroups → insOf)
   - 묶음 순서: 일부만 고르면 지금 기안이 맨 앞(겹치는 강사도 지금 기안 묶음에) + 고른 기안 이름 순
               모두 고르면 「이 달 전체 기안」: 모든 묶음을 기안 이름 순(어느 기안을 열어도 연번·파일이 같게)
   - 보험료 제외로 표시한 기안은 뺌(목록에도 안 나옴, 지금 기안이면 묶음에서 뺌)
   - 「보험료 산출서 저장」·「개인별 현황표 저장」은 화면의 묶음(insGroupsNow)을 그대로 씀
     통합 저장은 고른 것과 상관없이 이 기안 강사만(getInsGroups: 겹치는 강사 금액만 더함)
   ===================================================================== */
const insAllYm = () => insXKey().split('|')[1]; // 'YYYY-MM'
// 고른 다른 기안들(읽은 자료 중 고른 것만). 아직 읽기 전이면 읽기를 시작하고 [](다 읽으면 화면을 다시 그림)
function insXPicked() {
  if (!insXAvail()) return [];
  const key = insXKey(),
    sel = insXSel[key] || [];
  if (!sel.length) return [];
  if (!insXCache[key]) insXLoad(key);
  return (insXCache[key] || []).filter(o => sel.includes(o.name));
}
const insSelOn = () => insXPicked().length > 0;
// 모두 고름 = 이 달 전체 기안
const insAllOn = () => {
  const n = insXPicked().length;
  return n > 0 && n === (insXCache[insXKey()] || []).length;
};
const insSelLabel = () => (insAllOn() ? '이 달 전체 기안' : `이 기안 + 다른 기안 ${insXPicked().length}개`);
function insSelGroups() {
  const all = insAllOn(),
    name = gianCurName(),
    g = insSkipOf(biz, insAllYm(), name) ? null : insCurGroup(),
    cur = g ? [{ name: all ? name : g.name, people: g.people }] : [],
    others = insXPicked().map(o => ({ name: o.name, people: [...o.amt].map(([n, amt]) => ({ name: n, amt })) }));
  const byName = (a, b) => a.name.localeCompare(b.name, 'ko');
  return insMergeGroups(all ? [...cur, ...others].sort(byName) : [...cur, ...others.sort(byName)]);
}
lsDel('insView'); // 예전 「보기」 설정(이 기안만/이 달 전체 기안) → 목록의 [모두 선택]으로 바뀜
