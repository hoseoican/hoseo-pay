/* =====================================================================
   보험료 제외 기안 — 산재·고용보험을 공제하지 않고 기타소득세만 공제하는 기안(지급 청구 화면의 「보험료 제외」 체크)
   - 기안마다·달마다 기억: payHist 그룹(사업|lec|연월)의 noIns[기안 이름] = 표시한 때 (직접 완료 표시 done과 같은 자리)
   - insOn() 하나로 판단 → 일괄등록 표·저장 파일·인력 등록·처리 현황 기록이 모두 따라감
   - 같은 달 다른 기안의 보험료 합산(보험료 집계 「합산」·처리 현황 명세)에서도 이 기안 금액은 뺌
   ===================================================================== */
const insBiz = () => bizCfg().ins; // 사업 자체가 산재·고용보험 공제 대상인가 (사업 설정표 00b — AISW는 아님, 연수 · 강의 모양은 늘 아님)
function insSkipOf(b, ym, gk) {
  const g = HIST && HIST.groups && HIST.groups[histKey(b, 'lec', ym)];
  return !!(g && g.noIns && g.noIns[gk || '']);
}
// 지금 보고 있는 기안·달이 보험료 제외인가
function insSkipNow() {
  try {
    return insBiz() && histPart() === 'lec' && insSkipOf(biz, histYM(), histGian('lec'));
  } catch (e) {
    return false;
  }
}
// 산재·고용보험을 공제하는가
function insOn() {
  return insBiz() && !insSkipNow();
}
async function insSkipSet(on) {
  const H = await histLoad(),
    ym = histYM(),
    gk = histGian('lec'),
    key = histKey(biz, 'lec', ym);
  const g = H.groups[key] || (H.groups[key] = { biz, part: 'lec', ym, specs: {}, files: [] });
  g.noIns = g.noIns || {};
  if (on) g.noIns[gk] = new Date().toISOString();
  else delete g.noIns[gk];
  await histSave();
  return { ym, gk, recorded: !!(g.specs[gk] && (g.specs[gk].rows || []).some(r => +r.ins1 || +r.ins2)) };
}
// 기안 이름 바꾸기·합치기 때 표시도 옮김 (done과 같은 규칙)
function insSkipMove(g, from, to) {
  if (!g.noIns || !g.noIns[from]) return;
  if (!g.noIns[to]) g.noIns[to] = g.noIns[from];
  delete g.noIns[from];
}
// 알림 띠 (지급 청구 · 보험료 집계 · 취득신고 화면)
const insSkipBand = where =>
  `<div class="ins-skip">이 기안은 <b>보험료 제외</b> — 산재·고용보험을 공제하지 않고 기타소득세만 공제합니다${where ? ` · ${where}` : ''}</div>`;
// 보험료 집계·취득신고 화면: 제외 기안이면 맨 위에 알림 띠(인쇄에는 안 나옴)
function insSkipNote() {
  const paper = $('paper');
  if (!insSkipNow() || !paper.firstElementChild || paper.querySelector('.ins-skip')) return;
  paper.insertAdjacentHTML('afterbegin', insSkipBand('보험료 집계·취득신고는 하지 않습니다 (「지급 청구」 화면에서 풀 수 있습니다)'));
}
// 화면 맞춤: 체크 칸, 통합 저장의 보험료·취득신고 선택(제외 기안이 되거나 풀릴 때만 바꿈 — 그 밖에는 사용자가 고른 대로)
let insSkipSeen = null;
function insSkipSync() {
  const on = insSkipNow(),
    box = $('payNoIns');
  if (box) {
    box.checked = on;
    box.closest('label').hidden = !insBiz() || isFee();
  }
  const none = !revOk('ins'); // 연수 · 강의 모양(00b): 하지 않는 단계는 통합 저장에서 고르는 칸도 숨김
  ['allIns', 'allAcq'].forEach(id => ($(id).closest('label').hidden = none));
  $('allInsNote').hidden = none;
  if (on === insSkipSeen) return;
  const first = insSkipSeen === null;
  insSkipSeen = on;
  if (insBiz() && !(first && !on)) $('allIns').checked = $('allAcq').checked = !on;
}
(function insSkipInit() {
  const box = $('payNoIns');
  if (!box) return;
  box.addEventListener('change', async () => {
    const on = box.checked,
      gk = gianLabel(histGian('lec')),
      ymT = ymText(histYM());
    const ask = on
      ? `${ymT} 「${gk}」 기안을 보험료 제외로 바꿀까요?\n\n· 산재·고용보험을 공제하지 않고 기타소득세만 공제합니다(실지급액이 바뀝니다)\n· 이 기안은 보험료 집계·취득신고 단계를 하지 않습니다\n· 다른 기안에는 적용되지 않습니다`
      : `${ymT} 「${gk}」 기안의 보험료 제외를 풀까요?\n\n다시 산재·고용보험을 공제합니다(실지급액이 바뀝니다).`;
    if (!confirm(ask)) {
      box.checked = !on;
      return;
    }
    box.disabled = true;
    showMsg('저장 중…');
    try {
      const r = await insSkipSet(on);
      render();
      showMsg(
        `${ymT} 「${gk}」 기안: 보험료 제외 ${on ? '적용' : '해제'} — 저장했습니다` +
          (r.recorded && on ? ' · 처리 현황에 이미 기록된 명세는 대량청구 일괄등록 파일을 다시 저장하면 바뀝니다' : '')
      );
    } catch (e) {
      console.error(e);
      box.checked = !on;
      alert('보험료 제외 설정을 저장하지 못했습니다.\n' + (e && e.message ? e.message : e));
    } finally {
      box.disabled = false;
    }
  });
})();
