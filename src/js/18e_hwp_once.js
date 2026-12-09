/* =====================================================================
   개인별 지급신청서 「이번만 바꿔 넣기」 — 적은 칸만 모든 사람에게 같은 문구로(1회용)
   - 기안명: 「내용」 칸 첫 줄에 한 줄 더함(기본값 = 지금 기안 이름, 고쳐 적을 수 있음)
   - 내용·장소·일시·시간·산출근거·소속: 적으면 원래 값 대신 그 문구(빈칸은 원래 값). 금액 계산은 바꾸지 않음
   - 저장하지 않음(화면을 다시 열면 비어 있음). 적용 중이면 표시가 뜨고, 파일을 만들기 전에 한 번 더 확인
   ===================================================================== */
const HW_ONCE = [
  ['content', '내용', 'hwOnceContent'],
  ['place', '장소', 'hwOncePlace'],
  ['date', '일시', 'hwOnceDate'],
  ['time', '시간', 'hwOnceTime'],
  ['basis', '산출근거', 'hwOnceBasis'],
  ['org', '소속', 'hwOnceOrg']
];
// 지금 적어 둔 것: { gian, content, place, date, time, basis, org } (없는 칸은 빠짐)
function hwOnceGet() {
  const o = {};
  const g = $('hwOnceGianOn');
  if (g && g.checked && $('hwOnceGian').value.trim()) o.gian = $('hwOnceGian').value.trim();
  HW_ONCE.forEach(([k, , id]) => {
    const el = $(id),
      t = el ? el.value.replace(/\r/g, '').trim() : '';
    if (t) o[k] = t;
  });
  return o;
}
const hwOnceLabels = o => [...(o.gian ? ['기안명'] : []), ...HW_ONCE.filter(([k]) => o[k]).map(x => x[1])];
// 파일을 만들기 전 확인(적은 것이 없으면 그냥 통과)
function hwOnceConfirm(o, nPeople) {
  if (!hwOnceLabels(o).length) return true;
  const cut = t => (t.length > 40 ? t.slice(0, 40) + '…' : t).replace(/\n/g, ' / ');
  const lines = [
    ...(o.gian ? [`· 기안명(내용 첫 줄): ${cut(o.gian)}`] : []),
    ...HW_ONCE.filter(([k]) => o[k]).map(([k, lab]) => `· ${lab}: ${cut(o[k])}`)
  ];
  return confirm(`「이번만 바꿔 넣기」가 켜져 있습니다.\n${nPeople}명 모두에게 아래 문구를 넣습니다.\n\n${lines.join('\n')}\n\n이대로 만들까요?`);
}
// 한 사람의 값에 반영
function hwOnceApply(v, o) {
  if (o.org) v.org = o.org;
  if (o.basis) v.basis = o.basis;
  if (o.date || o.time || o.place) {
    const TM = /\d{1,2}\s*:\s*\d{2}\s*[~∼\-–]\s*\d{1,2}\s*:\s*\d{2}/g;
    const src = v.whenList && v.whenList.length ? v.whenList : [{ when: '', date2: '', time: '', place: '' }];
    const seen = new Set();
    v.whenList = src
      .map(e => {
        // 날짜 칸만 따로 없는 자료는 「날짜 시간」에서 시간을 떼어 냄
        const d0 =
            e.date2 ||
            (o.time
              ? String(e.when || '')
                  .replace(TM, '')
                  .trim()
              : e.when || ''),
          date2 = o.date || d0,
          time = o.time || e.time || '';
        return { ...e, date2, time, when: !o.date && !o.time ? e.when : [date2, time].filter(Boolean).join(' '), place: o.place || e.place || '' };
      })
      .filter(e => {
        const k = [e.when, e.date2, e.time, e.place].join('|'); // 바꾼 뒤 같아진 줄은 하나로
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
  }
  if (o.content) {
    v.content = o.content;
    v.asIs = true; // 양식 문구 대신 적은 그대로
  }
  if (o.gian) v.contentHead = o.gian;
}
function hwOnceRefresh() {
  const o = hwOnceGet(),
    L = hwOnceLabels(o),
    b = $('hwOnceBadge');
  if (b) {
    b.hidden = !L.length;
    b.textContent = L.length ? `이번만 적용 중 · ${L.join('·')}` : '';
  }
  HW_ONCE.forEach(([k, , id]) => $(id) && $(id).classList.toggle('on', !!o[k]));
  if ($('hwOnceGian')) {
    $('hwOnceGian').classList.toggle('on', !!o.gian);
    $('hwOnceGian').disabled = !$('hwOnceGianOn').checked;
  }
  if ($('hwOnceClear')) $('hwOnceClear').disabled = !L.length;
}
(function hwOnceInit() {
  const btn = $('hwOnceBtn'),
    box = $('hwOnceBox');
  if (!btn || !box) return;
  btn.addEventListener('click', () => {
    box.hidden = !box.hidden;
    btn.setAttribute('aria-expanded', String(!box.hidden));
    btn.classList.toggle('open', !box.hidden);
  });
  $('hwOnceGianOn').addEventListener('change', () => {
    // 켤 때 문구가 비어 있으면 지금 기안 이름을 넣어 둠
    if ($('hwOnceGianOn').checked && !$('hwOnceGian').value.trim()) {
      let nm = '';
      try {
        nm = histGian(histPart()) || '';
      } catch (e) {}
      $('hwOnceGian').value = nm;
    }
    hwOnceRefresh();
  });
  ['hwOnceGian', ...HW_ONCE.map(x => x[2])].forEach(id => $(id).addEventListener('input', hwOnceRefresh));
  $('hwOnceClear').addEventListener('click', () => {
    const L = hwOnceLabels(hwOnceGet());
    if (!L.length) return;
    if (!confirm(`「이번만 바꿔 넣기」에 적은 내용을 모두 지울까요?\n(${L.join(', ')})`)) return;
    $('hwOnceGianOn').checked = false;
    $('hwOnceGian').value = '';
    HW_ONCE.forEach(([, , id]) => ($(id).value = ''));
    hwOnceRefresh();
    showMsg('「이번만 바꿔 넣기」를 모두 지웠습니다 — 원래 값으로 들어갑니다');
  });
  hwOnceRefresh();
})();
