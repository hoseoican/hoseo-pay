/* =====================================================================
   보험료 집계 「이 달 전체 기안」 보기: 같은 사업·같은 달에 자료가 있는 모든 기안을 기안별 묶음으로 한 화면에
   - 지금 기안은 화면 자료 그대로(insCurGroup), 다른 기안은 「다른 기안 강사료 합산」과 같은 자료(insXCache ← insGianLoad)
   - 여러 기안에 나온 강사는 한 줄로 합쳐 합산 후 원단위 절삭(insMergeGroups → insOf)
   - 보험료 제외로 표시한 기안은 뺌. 묶음은 기안 이름 순(어느 기안을 열어도 연번이 같게)
   - 「보험료 산출서 저장」·「개인별 현황표 저장」은 화면의 묶음(insGroupsNow)을 그대로 씀. 통합 저장은 이 보기와 상관없이 이 기안만(getInsGroups)
   설정: lsGet('insView') = 'all' | 'one'
   ===================================================================== */
var insView = lsGet('insView') === 'all' ? 'all' : 'one';
const insAllOn = () => insView === 'all' && insXAvail();
const insAllYm = () => insXKey().split('|')[1]; // 'YYYY-MM'
// 같은 달 다른 기안들. 아직 읽기 전이면 읽기를 시작하고 null(다 읽으면 화면을 다시 그림)
function insAllOthers() {
  const key = insXKey();
  if (!insXCache[key]) insXLoad(key);
  return insXCache[key] || null;
}
const insAllLabel = () => `이 달 전체 기안${insXCache[insXKey()] ? '' : ' (다른 기안을 찾는 중…)'}`;
function insAllGroups() {
  const name = gianCurName(),
    cur = insSkipOf(biz, insAllYm(), name) ? null : insCurGroup(),
    others = (insAllOthers() || []).map(o => ({ name: o.name, people: [...o.amt].map(([n, amt]) => ({ name: n, amt })) }));
  const groups = [...(cur ? [{ name, people: cur.people }] : []), ...others].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  return insMergeGroups(groups);
}
// 보기 고르는 줄(보험료 집계 옵션): 다른 기안을 볼 수 있을 때만
function insViewDraw() {
  const row = $('insViewRow');
  row.style.display = insXAvail() ? '' : 'none';
  row.querySelectorAll('[name=insView]').forEach(r => (r.checked = r.value === insView));
}
$('insViewRow').addEventListener('change', e => {
  if (e.target.name !== 'insView') return;
  insView = e.target.value === 'all' ? 'all' : 'one';
  lsSet('insView', insView);
  render(); // 상태 줄에는 보험료 집계 요약(이 달 전체 기안 · 묶음·강사 수·보험료 총액)이 나옴
});
