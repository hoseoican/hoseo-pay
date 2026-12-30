/* =====================================================================
   기안 선택 상자(#gianBar): 엑셀 기안(drafts)과 수기 기안(wsets)을 이름으로 묶은 목록(gianEntries) · 그리기(draftBar) · 열기 · 이름 바꾸기 · 보관 · 지우기
   같은 줄 오른쪽의 검색은 22e. 바깥을 눌러 목록을 닫는 처리도 22e 맨 아래에 있음(검색 목록 닫기 다음에 등록되어야 해서)
   ===================================================================== */
const GIAN_MODES = ['info', 'days', 'ins', 'acq', 'pay', 'app', 'reg'];
// 기안 선택 상자: 엑셀 기안(drafts)과 수기 기안(wsets)을 이름으로 묶어 하나의 목록으로 (검색 · 최근 순 · 보관)
// 화면 상태: open 목록 열림 · q 목록에서 찾는 글 · arch 보관한 기안 펼침 · menu 줄 메뉴를 연 기안
const GB = { open: false, q: '', arch: false, menu: '' };
function gianEntries() {
  const m = new Map();
  const get = n => {
    if (!m.has(n)) m.set(n, { name: n, ex: null, man: null });
    return m.get(n);
  };
  drafts
    .filter(d => d.biz === biz)
    .forEach(d => {
      const e = get(d.name);
      if (!e.ex || (d.at || '') > (e.ex.at || '')) e.ex = d;
    });
  if (typeof wsReady !== 'undefined' && wsReady)
    wsBizList().forEach(w => {
      const e = get(w.name);
      if (!e.man) e.man = w;
    });
  const out = [...m.values()];
  out.forEach(e => {
    e.at = [e.ex && e.ex.at, e.man && e.man.at].filter(Boolean).sort().pop() || '';
    const parts = [e.ex, e.man].filter(Boolean);
    e.archived = parts.length > 0 && parts.every(p => p.archived);
    // 마지막 달 · 수업 수(수기) 또는 인원(기록)
    let ym = '',
      meta = '';
    if (e.man) {
      const ks = Object.keys(e.man.work.lessons || {})
        .filter(k => (e.man.work.lessons[k] || []).some(lesHas))
        .sort();
      if (ks.length) {
        ym = ks[ks.length - 1];
        meta = `수업 ${(e.man.work.lessons[ym] || []).filter(lesHas).length}건`;
      }
    }
    try {
      if (HIST)
        Object.values(HIST.groups).forEach(g => {
          if (g.biz === biz && g.part === 'lec' && g.specs && g.specs[e.name] && g.ym > ym) {
            ym = g.ym;
            meta = `${new Set((g.specs[e.name].rows || []).map(r => r.name)).size}명`;
          }
        });
    } catch (er) {}
    const fm = e.ex && /(\d{1,2})\s*월/.exec(e.ex.fname || '');
    e.ym = ym;
    e.meta = ym ? `${+ym.slice(5)}월 · ${meta}` : fm ? `${+fm[1]}월 파일` : e.ex ? '파일' : '비어 있음';
  });
  return out.sort((a, b) => (b.at || '').localeCompare(a.at || '') || a.name.localeCompare(b.name, 'ko'));
}
function gianCurName() {
  if (mode === 'edit' && typeof wsReady !== 'undefined' && wsReady && wsetNow()) return wsetNow().name; // 수기 입력 화면은 수기 기안
  if (draftOn()) return draftNow().name;
  if ((srcInternal || mode === 'edit') && typeof wsReady !== 'undefined' && wsReady && wsetNow()) return wsetNow().name;
  if (wsetEmptyPick && !wb && typeof wsReady !== 'undefined' && wsReady && wsetNow() && wsetNow().id === wsetEmptyPick) return wsetNow().name;
  return '';
}
const gianTag = e => (e.ex && e.man ? '엑셀·수기' : e.ex ? '엑셀' : '수기');
// 기안 상자 줄의 검색칸(gsQ·srQ)에 입력하는 동안: 칸은 그대로 두고 그 아래 목록만 새로 그림
function barPatch(bar, html) {
  const live = document.activeElement;
  if (!live || !bar.contains(live) || !['gsQ', 'srQ'].includes(live.id)) return false;
  const t = document.createElement('div');
  t.innerHTML = html;
  if (live.id === 'gsQ') {
    const old = bar.querySelector('.gs-dd'),
      nw = t.querySelector('.gs-dd');
    if (!old || !nw || !GB.open) return false;
    [...old.children].forEach(c => {
      if (c !== live) c.remove();
    });
    [...nw.children].forEach(c => {
      if (c.id !== 'gsQ') old.appendChild(c);
    });
  } else {
    const old = bar.querySelector('.sr'),
      nw = t.querySelector('.sr');
    if (!old || !nw) return false;
    old.querySelectorAll('.sr-dd').forEach(x => x.remove());
    const dd = nw.querySelector('.sr-dd');
    if (dd) old.appendChild(dd);
    const gd = bar.querySelector('.gs-dd');
    if (gd && !GB.open) gd.remove();
  }
  return true;
}
function draftBar() {
  const bar = $('gianBar');
  if (!bar) return;
  const show = !isFee() && (GIAN_MODES.includes(mode) || mode === 'edit');
  bar.hidden = !show;
  if (!show) return;
  const all = gianEntries(),
    cur = gianCurName(),
    ce = all.find(e => e.name === cur);
  const curSrc = mode === 'edit' ? '수기' : draftOn() ? '엑셀' : srcInternal && cur ? '수기' : '';
  const curState = !cur
    ? srcHwp
      ? '지금 작업 자료: 지급신청서 자료'
      : '기안을 고르세요'
    : `${curSrc}${mode === 'edit' && wsetNow() ? ` · ${+work.ym.slice(5)}월 입력 중` : ce && ce.meta ? ' · ' + ce.meta : ''}`;
  const act = all.filter(e => !e.archived),
    arch = all.filter(e => e.archived);
  const q = GB.q.trim().toLowerCase(),
    hit = e => !q || e.name.toLowerCase().includes(q);
  const row = e => {
    const on = e.name === cur,
      both = e.ex && e.man;
    return (
      `<div class="gs-row${on ? ' on' : ''}" data-gname="${eAttr(e.name)}"><span class="gs-ck" aria-hidden="true">${on ? '✓' : ''}</span><button type="button" class="gs-n"${on ? ' aria-current="true"' : ''}>${esc(e.name)}</button><span class="gs-tag">${gianTag(e)}</span>${perEnded(gianPeriod(e.name)) ? '<span class="gs-end" title="운영 기간 ' + eAttr(perTxt(gianPeriod(e.name))) + '">종료</span>' : ''}` +
      (both && mode !== 'edit'
        ? `<span class="gs-src"><button type="button" data-gsrc="ex">엑셀</button><button type="button" data-gsrc="man">수기</button></span>`
        : '') +
      `<span class="gs-m">${esc(e.meta)}</span><button type="button" class="gs-dot" data-gmenu="${eAttr(e.name)}" aria-label="기안 메뉴">⋯</button>` +
      (GB.menu === e.name
        ? `<span class="gs-pop"><button type="button" data-gact="ren">이름 고치기</button><button type="button" data-gact="per">운영 기간</button><button type="button" data-gact="arch">${e.archived ? '보관 해제' : '보관'}</button><button type="button" data-gact="del" class="gs-del">삭제</button></span>`
        : '') +
      `</div>`
    );
  };
  const list = act.filter(hit),
    alist = arch.filter(hit);
  const html = `<span class="gb-l">기안</span>
    <div class="gs"><button type="button" class="gs-btn" id="gsBtn" aria-expanded="${GB.open}" title="${eAttr((cur || '선택 안 함') + (curState ? ' — ' + curState : ''))}"><b>${esc(cur || '선택 안 함')}</b><span class="gs-st">${esc(curState)}</span><span class="gs-car">▾</span></button>
    ${
      GB.open
        ? `<div class="gs-dd"><input type="search" id="gsQ" placeholder="기안 이름 찾기…" aria-label="기안 이름 찾기" value="${eAttr(GB.q)}" autocomplete="off">
      <div class="gs-cap">사용 중 · 최근 순</div>${list.map(row).join('') || '<div class="gs-empty">기안이 없습니다</div>'}
      ${arch.length ? `<button type="button" class="gs-ah" id="gsArch">보관한 기안 ${arch.length}개 ${GB.arch || q ? '▴' : '▾'}</button>${GB.arch || q ? alist.map(row).join('') : ''}` : ''}
</div>`
        : ''
    }</div>
    <span class="gs-cnt">사용 중 ${act.length}${arch.length ? ` · 보관 ${arch.length}` : ''}</span>
    <span class="hint tip" tabindex="0"><i class="ti">i</i><span class="tipbody">기안마다 자료와 검토 내용이 따로 보관됩니다. 엑셀로 불러온 기안과 수기 입력 기안은 <b>이름이 같으면 하나</b>로 묶여 「엑셀·수기」로 보이고, 줄의 [엑셀]/[수기]로 어느 자료로 볼지 고릅니다(수기 입력 화면에서는 수기 자료).<br>⋯ 메뉴: 이름 고치기(엑셀·수기 함께), 보관(끝난 기안을 목록 아래로 접어 둠, 지우지 않음), 삭제(파일·명단·수업이 지워짐, 처리 현황 기록은 남음).</span></span>
    <button type="button" class="ghost gadd" id="${mode === 'edit' ? 'wAdd' : 'gianAdd'}" title="${mode === 'edit' ? '새 수기 입력 기안' : '강사료 엑셀 파일로 기안 추가'}">기안 추가</button>
    <span class="sr-sp"></span><div class="sr"><input type="search" id="srQ" placeholder="강사·학교·기관 검색" value="${eAttr(SR.q)}" autocomplete="off" aria-label="강사·학교·기관 검색">${SR.open && SR.q.trim() ? srDrop() : ''}</div>`;
  if (barPatch(bar, html)) return; // 검색칸에 입력 중이면 칸은 두고 목록만 바꿈 (칸을 다시 만들면 한글 조합이 끊겨 자모가 따로 들어감)
  bar.innerHTML = html;
  if (SR.open && !GB.open) {
    const si = $('srQ');
    if (si && document.activeElement !== si) {
      si.focus();
      si.setSelectionRange(si.value.length, si.value.length);
    }
  }
  if (GB.open) {
    const qi = $('gsQ');
    if (qi && document.activeElement !== qi && !GB.menu) {
      qi.focus();
      qi.setSelectionRange(qi.value.length, qi.value.length);
    }
  }
}
function gianOpenEntry(name, src) {
  const e = gianEntries().find(x => x.name === name);
  if (!e) return;
  GB.open = false;
  GB.menu = '';
  GB.q = '';
  let use = src || (mode === 'edit' ? 'man' : e.ex && e.man ? ((e.ex.at || '') >= (e.man.at || '') ? 'ex' : 'man') : e.ex ? 'ex' : 'man');
  if (use === 'man' && !e.man) {
    // 수기 입력 화면에서 엑셀만 있는 기안 → 같은 이름의 빈 수기 기안을 만듦
    const id = 'w' + Date.now().toString(36);
    wsets.list.push({ id, biz, name, work: wsNewWork(name), state: null });
    e.man = wsets.list[wsets.list.length - 1];
  }
  if (use === 'ex') {
    e.ex.at = new Date().toISOString();
    draftOpen(e.ex.id);
  } else {
    e.man.at = new Date().toISOString();
    wsetOpen(e.man.id, mode !== 'edit');
  }
  draftBar();
}
// 처리 현황 기록의 기안 이름 바꾸기(이름 고치기): 달마다 명세·만든 파일·완료 표시·운영 기간·별칭·줄 옮기기 기억을 새 이름으로
// 같은 달에 새 이름 기록이 이미 있으면 한 기록으로 합침(둘 다 사용 현황표면 줄 이어 붙임, 아니면 새 이름 쪽 유지 + 지출 표시 이어 받기)
async function histRenameGian(from, to) {
  const H = await histLoad();
  let n = 0;
  Object.values(H.groups)
    .filter(g => g.biz === biz && g.part === 'lec')
    .forEach(g => {
      const a = g.specs && g.specs[from];
      if (a) {
        const b = g.specs[to];
        if (!b) g.specs[to] = a;
        else if (a.src === 'ledger' && b.src === 'ledger') b.rows = [...(b.rows || []), ...(a.rows || [])];
        else {
          const pm = new Map((a.rows || []).filter(r => rowPaid(a, r)).map(r => [r.name, r]));
          (b.rows || []).forEach(r => {
            const o = pm.get(r.name);
            if (o && !rowPaid(b, r)) {
              r.paid = true;
              r.payDate = rowPd(a, o) || r.payDate || '';
            }
          });
          specPaySync(b);
        }
        delete g.specs[from];
        n++;
      }
      (g.files || []).forEach(f => {
        if ((f.gian || '') === from) {
          f.gian = to;
          n += a ? 0 : 1;
        }
      });
      if (g.done && g.done[from]) {
        g.done[to] = { ...g.done[from], ...(g.done[to] || {}) };
        delete g.done[from];
      }
      insSkipMove(g, from, to);
      termMove(g, from, to);
    });
  const PB = H.period && H.period[biz];
  if (PB && PB[from]) {
    if (!PB[to]) PB[to] = PB[from];
    delete PB[from];
  }
  H.alias = H.alias || {};
  const AL = (H.alias[biz] = H.alias[biz] || {}); // 사용 현황표를 다시 불러와도 새 이름으로 묶임 (내보내기 비고는 원래대로)
  AL[from] = to;
  Object.keys(AL).forEach(o => {
    if (AL[o] === from) AL[o] = to;
  });
  delete AL[to];
  const MV = H.rowMove && H.rowMove[biz];
  if (MV)
    Object.keys(MV).forEach(k => {
      if (MV[k] === from) MV[k] = to;
    });
  await histSave();
  return n;
}
async function gianRename(name) {
  const e = gianEntries().find(x => x.name === name);
  if (!e) return;
  const v = prompt('기안 이름', name);
  if (!v || !v.trim() || v.trim() === name) return;
  const nv = v.trim();
  if (
    gianEntries().some(x => x.name === nv) &&
    !confirm(`「${nv}」 기안이 이미 있습니다. 하나로 합쳐 보이게 할까요?\n처리 현황 기록도 「${nv}」(으)로 합쳐집니다.`)
  )
    return;
  drafts
    .filter(d => d.biz === biz && d.name === name)
    .forEach(d => {
      d.name = nv;
    });
  if (e.man) {
    if ((e.man.work.proj || '') === name) e.man.work.proj = nv;
    e.man.name = nv;
    if (e.man.id === wsets.cur) saveWork();
  }
  draftsPersist();
  wsetsPersist();
  GB.menu = '';
  let n = 0;
  try {
    n = await histRenameGian(name, nv);
  } catch (er) {
    console.error(er);
  }
  if (STAT.openG.has(name)) {
    STAT.openG.delete(name);
    STAT.openG.add(nv);
  }
  render();
  showMsg(`기안 이름을 「${name}」 → 「${nv}」(으)로 바꿨습니다` + (n ? ` · 처리 현황 기록 ${n}건도 함께 바꿈` : ''));
}
function gianArchive(name) {
  const e = gianEntries().find(x => x.name === name);
  if (!e) return;
  const to = !e.archived;
  if (to && !confirm(`기안 「${name}」을(를) 보관할까요?\n목록 아래 「보관한 기안」으로 옮겨지고, 자료는 그대로 남습니다.`)) return;
  drafts
    .filter(d => d.biz === biz && d.name === name)
    .forEach(d => {
      d.archived = to;
    });
  if (e.man) e.man.archived = to;
  draftsPersist();
  wsetsPersist();
  GB.menu = '';
  draftBar();
}
function gianDelete(name) {
  const e = gianEntries().find(x => x.name === name);
  if (!e) return;
  const parts = [e.ex && '엑셀 파일과 검토 내용', e.man && `수기 입력 명단 ${(e.man.work.roster || []).length}명·수업`].filter(Boolean).join(', ');
  if (!confirm(`기안 「${name}」을(를) 삭제할까요?\n${parts}이(가) 지워집니다. (처리 현황의 기록은 그대로)`)) return;
  if (!confirm(`정말 삭제할까요? 되돌릴 수 없습니다.`)) return;
  drafts
    .filter(d => d.biz === biz && d.name === name)
    .forEach(d => {
      const wasOn = d.id === draftCur && draftOn();
      draftRemove(d.id);
      if (wasOn) {
        wb = null;
        lastSig = '';
        singleText = '';
        loadedFname = '';
        noteMemo = {};
        excluded = new Set();
        linkedOff = new Set();
        forcedOn = new Set();
        $('sheet').innerHTML = '';
        $('note').value = '';
        clearAutoFname();
        updateDropText();
      }
    });
  if (e.man) wsetDelete(e.man.id, true);
  GB.menu = '';
  render();
}

/* --- 눌림 · 입력 처리 --- */
$('gianBar').addEventListener('click', e => {
  e.stopPropagation(); // 목록을 다시 그려도 바깥 클릭으로 보아 닫히지 않게
  const x = e.target.closest('#gsBtn,#gsArch,[data-gsrc],[data-gmenu],[data-gact],.gs-row,#gianAdd,#wAdd,#gsQ');
  if (!x) return;
  if (x.id === 'gsQ') return;
  if (x.id === 'wAdd') {
    GB.open = false;
    wsetAdd();
    return;
  }
  if (x.id === 'gianAdd') {
    GB.open = false;
    draftBar();
    $('file').click();
    return;
  }
  if (x.id === 'gsBtn') {
    GB.open = !GB.open;
    GB.menu = '';
    if (GB.open && !HIST)
      histLoad()
        .then(() => draftBar())
        .catch(() => {});
    draftBar();
    return;
  }
  if (x.id === 'gsArch') {
    GB.arch = !GB.arch;
    draftBar();
    return;
  }
  const rowName = x.closest('.gs-row') && x.closest('.gs-row').dataset.gname;
  if (x.dataset.gmenu !== undefined) {
    GB.menu = GB.menu === x.dataset.gmenu ? '' : x.dataset.gmenu;
    draftBar();
    return;
  }
  if (x.dataset.gact) {
    const a = x.dataset.gact;
    if (a === 'ren') gianRename(rowName);
    else if (a === 'per') {
      GB.open = false;
      GB.menu = '';
      draftBar();
      gianPeriodOpen(rowName);
    } else if (a === 'arch') gianArchive(rowName);
    else gianDelete(rowName);
    return;
  }
  if (x.dataset.gsrc) {
    gianOpenEntry(rowName, x.dataset.gsrc);
    return;
  }
  if (x.classList.contains('gs-row')) gianOpenEntry(rowName);
});
$('gianBar').addEventListener('input', e => {
  if (e.target.id === 'gsQ') {
    GB.q = e.target.value;
    const pos = e.target.selectionStart;
    draftBar();
    const qi = $('gsQ');
    if (qi && qi !== e.target) {
      qi.focus();
      qi.setSelectionRange(pos, pos);
    }
  }
});
$('gianBar').addEventListener('keydown', e => {
  if (e.target.id !== 'gsQ') return;
  if (e.key === 'Escape') {
    GB.open = false;
    draftBar();
  }
  if (e.key === 'Enter') {
    const r = $('gianBar').querySelector('.gs-row');
    if (r) gianOpenEntry(r.dataset.gname);
  }
});
