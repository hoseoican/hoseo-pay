/* =====================================================================
   기안(작업 공간): 불러온 강사료 엑셀마다 기안 하나 — 파일과 검토 상태(체크 해제·안내 문구·제목·파일명)를 따로 보관
   IndexedDB 'drafts' = { cur, list:[{id, biz, name, fname, state:{ex, lo, fo, note, titleUser, fname}, at}] }, 파일 내용은 'dbuf:' + id
   ===================================================================== */
let drafts = [],
  draftCur = '',
  draftTimer = null;
var draftsLoaded = false,
  hwpAutoStart = false,
  draftLastBy = {}; // hwpAutoStart: 시작할 때 신청서 자료를 자동으로 적용했는지
const draftNow = () => drafts.find(d => d.id === draftCur) || null;
function draftOn() {
  try {
    return !!(wb && !srcInternal && !srcHwp && draftNow());
  } catch (e) {
    return false;
  }
}
function gianName(fname) {
  // 파일 이름에서 연·월·「강사료」를 뺀 나머지
  const b = String(fname || '').replace(/\.(xlsx|xlsm|xls)$/i, '');
  const t = b
    .replace(/20\d\d\s*년?/g, ' ')
    .replace(/(^|[\s_\-(])\d{1,2}\s*월/g, '$1')
    .replace(/강사료|정산|청구|증빙|최종|수정본?/g, ' ')
    .replace(/[_\-()\[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return t || b;
}
function draftsPersist() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => idb.set('drafts', { cur: draftCur, list: drafts.map(({ sig, ...d }) => d) }).catch(e => console.error(e)), 500);
}
function draftSnap() {
  return { ex: [...excluded], lo: [...linkedOff], fo: [...forcedOn], note: noteMemo, titleUser, fname: $('fname').value };
}
function draftTrack() {
  // render 때 지금 기안의 검토 상태를 기억
  if (typeof histSyncing !== 'undefined' && histSyncing) return;
  if (srcInternal && wsReady) {
    const it = wsetNow();
    if (it) {
      const st = draftSnap(),
        sig = JSON.stringify(st);
      if (sig !== it.sig) {
        it.state = st;
        it.sig = sig;
        wsetsPersist();
      }
    }
  }
  if (draftCur && (srcInternal || (srcHwp && !hwpAutoStart))) {
    draftCur = '';
    draftsPersist();
    return;
  } // 수기 입력·지급신청서 자료로 바꾸면 다음에 열 때 기안을 자동으로 열지 않음
  if (!draftOn()) return;
  const d = draftNow(),
    st = draftSnap(),
    sig = JSON.stringify(st);
  if (sig === d.sig) return;
  d.state = st;
  d.sig = sig;
  d.at = new Date().toISOString();
  draftsPersist();
}
function applyLoadedWb(w2, fname, st) {
  st = st || {};
  noteMemo = st.note || {};
  excluded = new Set(st.ex || []);
  linkedOff = new Set(st.lo || []);
  forcedOn = new Set(st.fo || []);
  loadedFname = fname;
  wb = w2;
  srcInternal = false;
  srcHwp = false;
  lastSig = '';
  setAutoFname(cleanFname(fname.replace(/\.(xlsx|xlsm|xls)$/i, '')));
  if (typeof st.fname === 'string') $('fname').value = st.fname;
  $('sheet').innerHTML = wb.SheetNames.map(n => `<option>${esc(n)}</option>`).join('');
  let p = pickSheet(mode);
  if (!p && (mode === 'info' || mode === 'days')) {
    const other = mode === 'info' ? 'days' : 'info',
      q = pickSheet(other);
    if (q) {
      setMode(other);
      p = q;
    }
  }
  if (p) $('sheet').value = p;
  titleSrc = '';
  defaultTitles();
  if (st.titleUser) titleUser = st.titleUser;
  if (mode === 'info' || mode === 'days') $('title').value = curTitle();
  singleText = `${fname} — 업로드 완료`;
  updateDropText();
  loadNote();
  render();
  draftBar();
}
function draftAdd(w2, fname, buf) {
  let d = drafts.find(x => x.biz === biz && x.fname === fname);
  const re = !!d;
  if (!d) {
    d = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), biz, name: gianName(fname), fname };
    drafts.push(d);
  }
  d.state = null;
  d.sig = '';
  d.at = new Date().toISOString();
  draftCur = d.id;
  idb.set('dbuf:' + d.id, buf).catch(e => console.error(e));
  try {
    rosXlsCache.delete(d.id);
  } catch (e) {} // 강사 명부 빈칸 채우기용 읽은 결과 지우기
  draftsPersist();
  applyLoadedWb(w2, fname, null);
  if (re) {
    showMsg(`기안 「${d.name}」의 파일을 새로 불러온 「${fname}」(으)로 바꿨습니다. 체크 해제한 내용은 처음부터 다시 합니다.`);
  }
}
async function draftOpen(id) {
  const d = drafts.find(x => x.id === id);
  if (!d) return;
  if (d.id === draftCur && draftOn()) return;
  const buf = await idb.get('dbuf:' + id).catch(() => null);
  if (!buf) {
    alert(`기안 「${d.name}」의 파일 내용을 찾지 못했습니다. 파일을 다시 불러오세요.`);
    return;
  }
  let w2;
  try {
    w2 = XLSX.read(new Uint8Array(buf), { type: 'array' });
  } catch (e) {
    alert('파일을 읽지 못했습니다.');
    return;
  }
  draftCur = id;
  hwpAutoStart = false;
  wsetEmptyPick = '';
  draftsPersist();
  applyLoadedWb(w2, d.fname, d.state);
  showMsg(`기안 「${d.name}」을(를) 열었습니다 (${d.fname}).`);
}
function draftRemove(id) {
  const d = drafts.find(x => x.id === id);
  if (!d) return;
  drafts = drafts.filter(x => x !== d);
  idb.del('dbuf:' + id).catch(() => {});
  if (draftCur === id) draftCur = '';
  draftsPersist();
  draftBar();
}
const GIAN_MODES = ['info', 'days', 'ins', 'acq', 'pay', 'app', 'reg'];
// 기안 선택 상자: 엑셀 기안(drafts)과 수기 기안(wsets)을 이름으로 묶어 하나의 목록으로 (검색 · 최근 순 · 보관)
var gbOpen = false,
  gbQ = '',
  gbArch = false,
  gbMenu = '';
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
    if (!old || !nw || !gbOpen) return false;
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
    if (gd && !gbOpen) gd.remove();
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
  const q = gbQ.trim().toLowerCase(),
    hit = e => !q || e.name.toLowerCase().includes(q);
  const row = e => {
    const on = e.name === cur,
      both = e.ex && e.man;
    return (
      `<div class="gs-row${on ? ' on' : ''}" data-gname="${eAttr(e.name)}"><span class="gs-ck">${on ? '✓' : ''}</span><span class="gs-n">${esc(e.name)}</span><span class="gs-tag">${gianTag(e)}</span>${perEnded(gianPeriod(e.name)) ? '<span class="gs-end" title="운영 기간 ' + eAttr(perTxt(gianPeriod(e.name))) + '">종료</span>' : ''}` +
      (both && mode !== 'edit'
        ? `<span class="gs-src"><button type="button" data-gsrc="ex">엑셀</button><button type="button" data-gsrc="man">수기</button></span>`
        : '') +
      `<span class="gs-m">${esc(e.meta)}</span><button type="button" class="gs-dot" data-gmenu="${eAttr(e.name)}" aria-label="기안 메뉴">⋯</button>` +
      (gbMenu === e.name
        ? `<span class="gs-pop"><button type="button" data-gact="ren">이름 고치기</button><button type="button" data-gact="per">운영 기간</button><button type="button" data-gact="arch">${e.archived ? '보관 해제' : '보관'}</button><button type="button" data-gact="del" class="gs-del">삭제</button></span>`
        : '') +
      `</div>`
    );
  };
  const list = act.filter(hit),
    alist = arch.filter(hit);
  const html = `<span class="gb-l">기안</span>
    <div class="gs"><button type="button" class="gs-btn" id="gsBtn" aria-expanded="${gbOpen}"><b>${esc(cur || '선택 안 함')}</b><span class="gs-st">${esc(curState)}</span><span class="gs-car">▾</span></button>
    ${
      gbOpen
        ? `<div class="gs-dd"><input type="search" id="gsQ" placeholder="기안 이름 찾기" value="${eAttr(gbQ)}" autocomplete="off">
      <div class="gs-cap">사용 중 · 최근 순</div>${list.map(row).join('') || '<div class="gs-empty">기안이 없습니다</div>'}
      ${arch.length ? `<button type="button" class="gs-ah" id="gsArch">보관한 기안 ${arch.length}개 ${gbArch || q ? '▴' : '▾'}</button>${gbArch || q ? alist.map(row).join('') : ''}` : ''}
      ${isFee() ? '' : `<div class="gs-foot"><button type="button" class="ghost" id="gsTidy">기안 정리</button><span>이름만 다른 기안을 하나로 합치기</span></div>`}</div>`
        : ''
    }</div>
    <span class="gs-cnt">사용 중 ${act.length}${arch.length ? ` · 보관 ${arch.length}` : ''}</span>
    <span class="hint tip" tabindex="0"><i class="ti">i</i><span class="tipbody">기안마다 자료와 검토 내용이 따로 보관됩니다. 엑셀로 불러온 기안과 수기 입력 기안은 <b>이름이 같으면 하나</b>로 묶여 「엑셀·수기」로 보이고, 줄의 [엑셀]/[수기]로 어느 자료로 볼지 고릅니다(수기 입력 화면에서는 수기 자료).<br>⋯ 메뉴: 이름 고치기(엑셀·수기 함께), 보관(끝난 기안을 목록 아래로 접어 둠, 지우지 않음), 삭제(파일·명단·수업이 지워짐, 처리 현황 기록은 남음).<br>기안 이름을 사용 현황표의 비고와 같게 하면 처리 현황에서 같은 기안으로 이어집니다.</span></span>
    <button type="button" class="ghost gadd" id="${mode === 'edit' ? 'wAdd' : 'gianAdd'}" title="${mode === 'edit' ? '새 수기 입력 기안' : '강사료 엑셀 파일로 기안 추가'}">기안 추가</button>
    <span class="sr-sp"></span><div class="sr"><input type="search" id="srQ" placeholder="강사·학교·기관 검색" value="${eAttr(srQ)}" autocomplete="off" aria-label="강사·학교·기관 검색">${srOpen && srQ.trim() ? srDrop() : ''}</div>`;
  if (barPatch(bar, html)) return; // 검색칸에 입력 중이면 칸은 두고 목록만 바꿈 (칸을 다시 만들면 한글 조합이 끊겨 자모가 따로 들어감)
  bar.innerHTML = html;
  if (srOpen && !gbOpen) {
    const si = $('srQ');
    if (si && document.activeElement !== si) {
      si.focus();
      si.setSelectionRange(si.value.length, si.value.length);
    }
  }
  if (gbOpen) {
    const qi = $('gsQ');
    if (qi && document.activeElement !== qi && !gbMenu) {
      qi.focus();
      qi.setSelectionRange(qi.value.length, qi.value.length);
    }
  }
}
function gianOpenEntry(name, src) {
  const e = gianEntries().find(x => x.name === name);
  if (!e) return;
  gbOpen = false;
  gbMenu = '';
  gbQ = '';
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
// 같은 달에 새 이름 기록이 이미 있으면 기안 정리와 같은 규칙(둘 다 사용 현황표면 줄 이어 붙임, 아니면 새 이름 쪽 유지 + 지출 표시 이어 받기)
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
  const v = prompt('기안 이름 (사용 현황표의 비고와 같게 하면 같은 기안으로 이어집니다)', name);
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
  gbMenu = '';
  let n = 0;
  try {
    n = await histRenameGian(name, nv);
  } catch (er) {
    console.error(er);
  }
  if (statOpenG.has(name)) {
    statOpenG.delete(name);
    statOpenG.add(nv);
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
  gbMenu = '';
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
  gbMenu = '';
  render();
}

// 기안 합치기: 학기마다 비고 이름이 바뀐 기안(예: 아산시가족센터 본원 → 아산시_본원)을 하나로. 처리 현황 기록·파일 기록·엑셀/수기 기안 이름을 옮기고,
// 별칭을 기억해 사용 현황표를 다시 불러와도 같은 기안으로 묶음. 내보낼 때 비고는 원래 이름 그대로
function gianAlias() {
  try {
    const H = HIST || {};
    return (H.alias || {})[biz] || {};
  } catch (e) {
    return {};
  }
}
// 기안 정리: 지금 사업 구분(강사료)의 기안을 모두 보여 주고, 이름만 다른 기안을 체크해 남길 이름 하나로 합침
// 합치는 것: 처리 현황 기록(달마다 · 지출 표시 이어 받기) · 파일 기록 · 별칭(다음 사용 현황표도 묶임) · 엑셀 기안 이름 · 수기 기안(명부는 이름 기준, 같은 달 수업은 이어 붙임)
async function gianTidyInfo() {
  const H = await histLoad(),
    info = new Map();
  const get = k => {
    let o = info.get(k);
    if (!o) info.set(k, (o = { name: k, src: new Set(), yms: new Set(), ppl: new Set(), archived: false }));
    return o;
  };
  Object.values(H.groups)
    .filter(g => g.biz === biz && g.part === 'lec')
    .forEach(g =>
      Object.entries(g.specs || {}).forEach(([k, sp]) => {
        if (!k) return;
        const o = get(k);
        o.src.add('기록');
        o.yms.add(g.ym);
        (sp.rows || []).forEach(r => {
          if (hasName(r.name)) o.ppl.add(exactName(r.name));
        });
      })
    );
  if (typeof wsReady !== 'undefined' && wsReady) {
    wsetSync();
    wsBizList().forEach(w => {
      const o = get(w.name),
        W = w.work || {};
      o.src.add('수기');
      if (w.archived) o.archived = true;
      (W.roster || []).forEach(r => {
        if (hasName(r.name)) o.ppl.add(exactName(r.name));
      });
      Object.entries(W.lessons || {}).forEach(([ym, L]) => {
        if ((L || []).some(lesHas)) o.yms.add(ym);
        (L || []).forEach(x => {
          if (hasName(x.name)) o.ppl.add(exactName(x.name));
          if (hasName(x.sName)) o.ppl.add(exactName(x.sName));
        });
      });
    });
  }
  drafts
    .filter(d => d.biz === biz)
    .forEach(d => {
      const o = get(d.name);
      o.src.add('엑셀');
      if (d.archived) o.archived = true;
    });
  info.forEach(o => {
    if (o.src.has('수기') || o.src.has('엑셀')) {
      const e = gianEntries().find(x => x.name === o.name);
      o.archived = !!(e && e.archived);
    }
  });
  return { H, list: [...info.values()].sort((a, b) => a.name.localeCompare(b.name, 'ko')) };
}
async function gianTidyOpen(preset) {
  if (isFee()) return;
  const { H, list } = await gianTidyInfo();
  if (list.length < 2) {
    alert('합칠 기안이 없습니다. (기안이 하나뿐입니다)');
    return;
  }
  const ymsTxt = o => (o.yms.size ? srMonths([...o.yms]) : '–');
  const d = dlgGet('tmDlg');
  d.classList.add('tidy');
  const bizName = biz === 'aisw' ? 'AISW교육센터' : '초등돌봄·교육';
  d.innerHTML = `<h3>기안 정리 <small>${esc(bizName)} · 강사료</small></h3>
    <p class="td-sub">같은 기안을 체크하고 남길 이름을 고르면 처리 현황 기록·수기 수업·강사 명부·엑셀 파일이 한 기안으로 합쳐집니다.</p>
    <input type="search" id="tdQ" placeholder="기안 이름 찾기 (예: 월봉, 여름방학)" autocomplete="off">
    <div class="td-list"><div class="td-hd"><span></span><span>기안 이름</span><span>자료</span><span>기록 있는 달</span><span class="r">강사</span></div>
      ${list.map((o, i) => `<label class="td-row" data-i="${i}" data-n="${eAttr(o.name.toLowerCase())}"><input type="checkbox" value="${i}"${o.name === preset ? ' checked' : ''}><span class="td-n">${esc(o.name)}${o.archived ? ' <em class="td-ar">보관</em>' : ''}<b class="td-keep" hidden>남길 이름</b></span><span class="td-s">${[...o.src].join('·')}</span><span>${ymsTxt(o)}</span><span class="r">${o.ppl.size ? o.ppl.size + '명' : '–'}</span></label>`).join('')}</div>
    <div class="td-act"><span>남길 이름</span><select id="tdT"></select><input type="text" id="tdNew" placeholder="새 이름" hidden><span id="tdSum" class="st-src"></span><span style="flex:1"></span><button type="button" class="ghost" id="tmNo">닫기</button><button type="button" id="tmOk" disabled>합치기</button></div>`;
  d.showModal();
  const picked = () => [...d.querySelectorAll('.td-row input:checked')].map(x => list[+x.value]);
  let tSel = preset || '';
  const refresh = () => {
    const P = picked(),
      sel = d.querySelector('#tdT'),
      nw = d.querySelector('#tdNew');
    if (!P.some(o => o.name === tSel) && tSel !== '__new__')
      tSel = P.length ? [...P].sort((a, b) => b.yms.size - a.yms.size || b.ppl.size - a.ppl.size)[0].name : '';
    sel.innerHTML =
      P.map(o => `<option value="${eAttr(o.name)}"${o.name === tSel ? ' selected' : ''}>${esc(o.name)}</option>`).join('') +
      `<option value="__new__"${tSel === '__new__' ? ' selected' : ''}>새 이름 입력…</option>`;
    nw.hidden = tSel !== '__new__';
    d.querySelectorAll('.td-row').forEach(r => {
      const o = list[+r.dataset.i];
      r.querySelector('.td-keep').hidden = !(o.name === tSel && r.querySelector('input').checked);
      r.classList.toggle('on', r.querySelector('input').checked);
    });
    const cnt = new Map();
    P.forEach(o => o.ppl.forEach(n => cnt.set(n, (cnt.get(n) || 0) + 1)));
    const ov = [...cnt.values()].filter(v => v > 1).length;
    d.querySelector('#tdSum').textContent = P.length ? `${P.length}개 → 1개${ov ? ` · 겹치는 강사 ${ov}명` : ''}` : '합칠 기안을 2개 이상 체크하세요';
    const ok = d.querySelector('#tmOk');
    ok.disabled = P.length < 2 && !(P.length === 1 && tSel === '__new__' && nw.value.trim());
    ok.textContent = P.length >= 2 ? `${P.length}개 합치기` : P.length === 1 && tSel === '__new__' ? '이름 바꾸기' : '합치기';
  };
  refresh();
  d.querySelector('.td-list').addEventListener('change', refresh);
  d.querySelector('#tdT').onchange = e => {
    tSel = e.target.value;
    refresh();
    if (tSel === '__new__') d.querySelector('#tdNew').focus();
  };
  d.querySelector('#tdNew').oninput = refresh;
  const filt = () => {
    const q = d.querySelector('#tdQ').value.trim().toLowerCase();
    d.querySelectorAll('.td-row').forEach(r => {
      r.hidden = !!q && !r.dataset.n.includes(q) && !r.querySelector('input').checked;
    });
  };
  d.querySelector('#tdQ').addEventListener('input', e => {
    if (!e.isComposing) filt();
  });
  d.querySelector('#tdQ').addEventListener('compositionend', filt);
  d.querySelector('#tmNo').onclick = () => d.close();
  d.querySelector('#tmOk').onclick = async () => {
    const P = picked().map(o => o.name);
    const target = tSel === '__new__' ? d.querySelector('#tdNew').value.trim() : tSel;
    if (!target) {
      alert('남길 이름을 넣으세요.');
      return;
    }
    if (tSel === '__new__' && !P.includes(target) && list.some(o => o.name === target)) {
      if (!confirm(`「${target}」 기안이 이미 있습니다(체크하지 않음). 그 기안에도 함께 합칠까요?`)) return;
      P.push(target);
    }
    const pick = P.filter(k => k !== target);
    if (!pick.length) {
      d.close();
      return;
    }
    const G = Object.values(H.groups).filter(g => g.biz === biz && g.part === 'lec'),
      clash = [];
    G.forEach(g => {
      const have = [...P].filter(k => g.specs && g.specs[k]);
      if (have.length > 1 && !have.every(k => g.specs[k].src === 'ledger')) clash.push(ymText(g.ym));
    });
    if (
      !confirm(
        `${pick.map(k => `「${k}」`).join(', ')}을(를) 「${target}」(으)로 합칠까요?\n처리 현황 기록·파일 기록·수기 수업과 강사 명부·엑셀 기안이 「${target}」 하나로 모이고, 다음에 사용 현황표를 불러올 때도 하나로 묶입니다.` +
          (clash.length
            ? `\n\n※ 같은 달에 기록이 둘 이상 있는 달: ${[...new Set(clash)].join(', ')}\n그 달은 「${target}」 기록(없으면 먼저 것)을 남기고, 나머지 기록의 지출 표시·지출일자는 같은 이름에 이어 받습니다.`
            : '')
      )
    )
      return;
    const ok = d.querySelector('#tmOk');
    busyBtn(ok, '합치는 중…');
    await new Promise(r => setTimeout(r, 30));
    // 1) 처리 현황 기록
    G.forEach(g => {
      pick.forEach(k => {
        const a = g.specs && g.specs[k];
        if (!a) return;
        const b = g.specs[target];
        if (!b) g.specs[target] = a;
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
        delete g.specs[k];
      });
      (g.files || []).forEach(f => {
        if (pick.includes(f.gian || '')) f.gian = target;
      });
      if (g.done)
        pick.forEach(k => {
          if (g.done[k]) {
            g.done[target] = { ...g.done[k], ...(g.done[target] || {}) };
            delete g.done[k];
          }
        });
      if (g.noIns) pick.forEach(k => delete g.noIns[k]); // 합친 기안은 대상 기안의 설정을 따름
    });
    H.alias = H.alias || {};
    const AL = (H.alias[biz] = H.alias[biz] || {});
    pick.forEach(k => {
      AL[k] = target;
      Object.keys(AL).forEach(o => {
        if (AL[o] === k) AL[o] = target;
      });
    });
    delete AL[target];
    if (H.period && H.period[biz]) {
      const PB = H.period[biz];
      pick.forEach(k => {
        if (PB[k] && !PB[target]) PB[target] = PB[k];
        delete PB[k];
      });
    }
    await histSave();
    // 2) 엑셀 기안: 이름만 바꿈
    let nEx = 0;
    drafts.forEach(x => {
      if (x.biz === biz && pick.includes(x.name)) {
        x.name = target;
        nEx++;
      }
    });
    // 3) 수기 기안: 하나로 (남길 이름 기안 → 없으면 처음 것), 명부는 이름 기준으로 합치고 같은 달 수업은 이어 붙임
    let nMan = 0;
    if (typeof wsReady !== 'undefined' && wsReady) {
      wsetSync();
      const W = wsBizList().filter(w => w.name === target || pick.includes(w.name));
      if (W.length) {
        const base = W.find(w => w.name === target) || W[0],
          others = W.filter(w => w !== base);
        const bw = (base.work = base.work || wsNewWork(target));
        bw.roster = bw.roster || [];
        bw.lessons = bw.lessons || {};
        others.forEach(w => {
          const ow = w.work || {};
          (ow.roster || []).forEach(r => {
            const k = exactName(r.name);
            const o = k && bw.roster.find(x => exactName(x.name) === k);
            if (!o) bw.roster.push(r);
            else
              Object.keys(r).forEach(f => {
                if ((o[f] === undefined || o[f] === '') && r[f]) o[f] = r[f];
              });
          });
          Object.entries(ow.lessons || {}).forEach(([ym, L]) => {
            const add = (L || []).filter(x => Object.values(x).some(v => String(v ?? '').trim()));
            if (add.length)
              bw.lessons[ym] = [...(bw.lessons[ym] || []).filter(x => hasName(x.name) || Object.values(x).some(v => String(v ?? '').trim())), ...add];
          });
          nMan++;
        });
        base.name = target;
        if (!bw.proj || pick.includes(bw.proj)) bw.proj = target;
        if (base.archived && others.some(w => !w.archived)) base.archived = false;
        const gone = new Set(others.map(w => w.id));
        wsets.list = wsets.list.filter(w => !gone.has(w.id));
        Object.keys(wsets.curBy || {}).forEach(k => {
          if (gone.has(wsets.curBy[k])) wsets.curBy[k] = base.id;
        });
        if (gone.has(wsets.cur) || wsets.cur === base.id) {
          wsets.cur = '';
          wsetOpen(base.id, srcInternal);
        }
      }
    }
    draftsPersist();
    wsetsPersist();
    d.close();
    render();
    showMsg(
      `${pick.map(k => `「${k}」`).join(', ')}을(를) 「${target}」(으)로 합쳤습니다.` +
        (nMan ? ` 수기 기안 ${nMan + 1}개 → 1개.` : '') +
        (nEx ? ` 엑셀 파일 ${nEx}개 이름 바꿈.` : '')
    );
  };
}
/* --- 보험료: 다른 기안 강사료 합산 (취합 파일이 없을 때). 같은 달 다른 기안을 고르면, 이 기안 강사 중 그 기안에도 있는 사람은 강사료를 합해 보여 줌. 보험료 집계는 합산 후 원단위 절삭(insOf), 처리 현황 명세는 기안별(specView) ---
   다른 기안 금액: 수기 기안 그 달 수업 → 없으면 처리 현황 기록 → 없으면 그 달 엑셀 기안 파일(보험료 산출 양식·강사 정보 청구액) */
var insXSel = lsJson('insXSel');
var insXCache = {},
  insXBusy = '';
function insXKey() {
  try {
    const { y, m } = curYM(),
      ym = rvRecOn() ? rvRec.ym : `${y}-${pad2(m)}`;
    return `${biz}|${ym}|${gianCurName() || ''}`;
  } catch (e) {
    return '';
  }
}
// 같은 달 다른 기안을 볼 수 있는가(강사료 · 취합 파일 없음 · 지금 기안이 있음). 시작하는 중에는 false
function insXAvail() {
  try {
    return !isFee() && !insFiles.length && !!gianCurName();
  } catch (e) {
    return false;
  }
}
// 그 달 자료가 있는 기안 이름들(수기 수업·처리 현황 기록·엑셀 기안 파일). cur와 보험료 제외 기안은 뺌
async function insGianNames(b, ym, cur) {
  const names = new Set();
  try {
    const H = await histLoad();
    const g = H.groups[histKey(b, 'lec', ym)];
    Object.keys((g && g.specs) || {}).forEach(k => names.add(k));
  } catch (e) {}
  if (typeof wsReady !== 'undefined' && wsReady) {
    wsetSync();
    wsBizList().forEach(w => {
      if (((w.work || {}).lessons || {})[ym]) names.add(w.name);
    });
  }
  drafts.filter(d => d.biz === b && rvMonthOfDraft(d) === +ym.slice(5)).forEach(d => names.add(d.name));
  names.delete(cur);
  return [...names].filter(n => !insSkipOf(b, ym, n)).sort((x, y) => x.localeCompare(y, 'ko'));
}
// 그 달 기안 하나의 강사별 금액(amt)·번호·역할(extra, insBookExtra와 같은 모양)·수업 줄(les, 22b 출강 내역 덧붙임용): 수기 기안 그 달 수업 → 처리 현황 기록(수업 줄 없음) → 그 달 엑셀 기안 파일
async function insGianLoad(b, ym, nm) {
  const amt = new Map(),
    extra = { jumin: new Map(), main: new Set(), sub: new Set() };
  const add = (n, v, role) => {
    const k = exactName(n);
    if (!k || !v) return;
    amt.set(k, (amt.get(k) || 0) + v);
    if (role) extra[role].add(k);
  };
  const w = typeof wsReady !== 'undefined' && wsReady ? wsBizList().find(x => x.name === nm) : null,
    L = w ? ((w.work || {}).lessons || {})[ym] || [] : [];
  if (L.some(lesHas)) {
    L.filter(lesHas).forEach(x => {
      const c = lesCalc(x);
      if (hasName(x.name)) add(x.name, c.tot, 'main');
      if (c.hasSub) add(x.sName, c.sTot, 'sub');
    });
    ((w.work || {}).roster || []).forEach(r => {
      const k = exactName(r.name),
        j = jkey(r.jumin);
      if (j.length === 13) extra.jumin.set(k, extra.jumin.has(k) && extra.jumin.get(k) !== j ? '' : j); // 동명이인은 비움
    });
    return { name: nm, src: '수기', amt, extra, les: L.filter(lesHas).flatMap(lesLines) };
  }
  const g = HIST && HIST.groups[histKey(b, 'lec', ym)],
    sp = g && g.specs ? g.specs[nm] : null;
  if (sp && (sp.rows || []).length) {
    sp.rows.forEach(r => {
      const kind = r.kind || ''; // 기록의 역할: '주강사' · '보조강사' · '주강사·보조강사'
      add(r.name, +r.amt || 0, /보조/.test(kind) ? 'sub' : 'main');
      if (/보조/.test(kind) && /주강사/.test(kind)) extra.main.add(exactName(r.name));
    });
    return { name: nm, src: '처리 현황 기록', amt, extra, les: [] };
  }
  const d = drafts
    .filter(x => x.biz === b && x.name === nm && rvMonthOfDraft(x) === +ym.slice(5))
    .sort((p, q) => (q.at || '').localeCompare(p.at || ''))[0];
  try {
    const buf = d && (await idb.get('dbuf:' + d.id)),
      wbk = buf && XLSX.read(buf, { type: 'array' }),
      res = wbk && parseInsBook(wbk);
    (res ? res.people : []).forEach(p => add(p.name, p.amt));
    return { name: nm, src: '엑셀', amt, extra: wbk ? insBookExtra(wbk) : extra, les: wbk ? wbDaysLines(wbk) : [] };
  } catch (e) {
    return { name: nm, src: '', amt, extra, les: [] };
  }
}
// 같은 달 다른 기안들을 읽어 insXCache[key]에(「다른 기안 강사료 합산」 목록과 보험료 집계 묶음이 함께 씀)
async function insXLoad(key) {
  if (insXCache[key] || insXBusy === key) return;
  insXBusy = key;
  const [b, ym, cur] = key.split('|'),
    out = [];
  for (const nm of await insGianNames(b, ym, cur)) {
    const g = await insGianLoad(b, ym, nm);
    if (g.amt.size) out.push({ ...g, byKey: insByKey(g.amt) });
  }
  insXCache[key] = out;
  insXBusy = '';
  render(); // 지급 청구 화면도 합산 금액으로 다시 그림
}
// 같은 사람 열쇠(sameName) → 금액(한 기안 안에서 겉보기 같은 이름은 더함)
function insByKey(amt) {
  const m = new Map();
  amt.forEach((v, n) => m.set(sameName(n), (m.get(sameName(n)) || 0) + v));
  return m;
}
// 보험료 집계(이 기안): 고른 다른 기안에 같은 강사가 있으면 금액을 더하고 기안별 세부내역(parts)을 남김
function insXApply(people, gname) {
  if (!insXAvail()) return;
  const key = insXKey(),
    sel = insXSel[key] || [],
    list = insXCache[key];
  if (!sel.length || !list) return;
  people.forEach(p => {
    const k = sameName(p.name);
    p.parts = [{ g: gname, amt: p.amt, self: true }];
    list
      .filter(o => sel.includes(o.name) && o.byKey.has(k) && xgPairOk(o.name, k))
      .forEach(o => {
        const v = o.byKey.get(k);
        p.amt += v;
        p.parts.push({ g: o.name, amt: v });
        if (!p.from.includes(o.name)) p.from.push(o.name);
      });
  });
}
var insXLastMode = '';
const insXModes = ['info', 'days', 'ins', 'acq']; // 목록이 보이는 화면: 강사 인적사항·월별 출강 내역·보험료 집계·취득신고
// 목록 안내(ⓘ)
const insXTip = `<span class="hint tip" tabindex="0">고른 기안과 같은 강사는 한 달 합산 지급<i class="ti">i</i><span class="tipbody">같은 달 다른 기안에 같은 강사가 있으면 한 달 치를 합쳐 한 번에 지급합니다(보험료를 합산 금액으로 계산해야 10원 단위 차이가 나지 않음). 고르면 상대 기안에도 같이 골라지고, 풀면 같이 풀립니다. 각 기안의 수업·금액은 고치지 않습니다.<br><b>강사 인적사항</b>: 같은 강사의 청구액·취득신고 = 한 달 합산(줄 아래 기안별 금액). 대량청구·지급신청서·인력 등록도 합산 금액.<br><b>지급</b>: 먼저 지급 청구를 저장한 기안에서 합산 지급, 나중 기안의 지급 파일에서는 그 강사가 빠집니다(증빙은 합산 그대로). 처리 현황에는 기안별 몫으로 나눠 기록(공제 합 = 실제 공제). 상대 기안에 따로 지급한 기록이 있으면 합치지 않습니다.<br><b>월별 출강 내역·취득신고</b>: 같은 강사의 다른 기안 수업을 목록 안(그 강사 줄 아래)에 넣고 합계에 포함.<br><b>보험료 집계</b>: 합산 후 원단위 절삭 + 이름 아래 기안별 세부내역. <b>개인별 현황표</b>: 고른 기안 강사까지 모두.<br>이름은 띄어쓰기·보이지 않는 글자 차이를 무시하고 비교합니다. 「보험료 제외」로 표시한 기안은 목록에 나오지 않습니다.</span></span>`;
// 「다른 기안 강사료 합산」 목록(강사 인적사항·월별 출강 내역·보험료 집계): 같은 달 다른 기안을 고르면 인적사항·출강 내역은 같은 강사 덧붙임(22b), 보험료 집계는 겹치는 강사 합산(insXApply), 개인별 현황표는 기안별 묶음(insPsGroups). 모두 고르면 이 달 전체 기안
function insXDraw() {
  const el = $('insX');
  if (!el) return;
  if (!printing) {
    // 이 화면들에 들어올 때마다 다른 기안 자료를 새로 읽음(지급 청구 등이 안에서 인적사항을 그릴 때(printing)는 그대로)
    if (insXModes.includes(mode) && !insXModes.includes(insXLastMode)) insXCache = {};
    insXLastMode = mode;
  }
  const show = insXModes.includes(mode) && !printing && insXAvail();
  el.hidden = !show;
  if (!show) {
    el.innerHTML = '';
    return;
  }
  const key = insXKey(),
    list = insXCache[key],
    sel = insXSel[key] || [],
    [, ym] = key.split('|');
  const head = (note, btns) =>
    `<div class="ix-h"><b>다른 기안 강사료 합산</b>${btns ? insXTip : ''}<span>${note}</span>${btns ? `<span class="ix-btns"><button type="button" class="ghost" data-ixall="1">모두 선택</button><button type="button" class="ghost" data-ixall="0">모두 해제</button></span>` : ''}</div>`;
  if (!list) {
    el.innerHTML = head('같은 달 다른 기안을 찾는 중…');
    insXLoad(key);
    return;
  }
  const mine = new Set();
  try {
    const res = rvRecOn() ? { people: (rvRecSpec() || {}).rows || [] } : wb && parseInsBook(wb);
    (res ? res.people : []).forEach(p => mine.add(sameName(p.name)));
  } catch (e) {}
  const picked = list.filter(o => sel.includes(o.name)).length,
    state = !picked ? '' : picked === list.length ? ' · <b class="ix-ov">모두 선택: 이 달 전체 기안</b>' : ` · <b class="ix-ov">${picked}개 선택</b>`;
  el.innerHTML = list.length
    ? head(`${ymText(ym)}${state}`, true) +
      `<div class="ix-l">${list
        .map(o => {
          const ov = [...o.byKey.keys()].filter(k => mine.has(k)).length;
          return `<label><input type="checkbox" data-ix="${eAttr(o.name)}"${sel.includes(o.name) ? ' checked' : ''}>${esc(o.name)}<span class="ix-src">강사 ${o.amt.size}명</span>${ov ? `<span class="ix-ov">겹치는 강사 ${ov}명</span>` : ''}<span class="ix-src">${esc(o.src)}</span></label>`;
        })
        .join('')}</div>`
    : head(ymText(ym)) + `<div class="ix-none">같은 달에 다른 기안 자료가 없습니다.</div>`;
}
// 고른 기안 바꾸기: 두 기안이 서로 고름(한쪽에서 고르거나 풀면 다른 기안의 선택도 같이)
function insXSetSel(names) {
  const key = insXKey(),
    [b, ym, cur] = key.split('|'),
    old = insXSel[key] || [];
  const mate = (g, on) => {
    const k = `${b}|${ym}|${g}`,
      s = new Set(insXSel[k] || []);
    on ? s.add(cur) : s.delete(cur);
    insXSel[k] = [...s];
  };
  names.filter(g => !old.includes(g)).forEach(g => mate(g, true));
  old.filter(g => !names.includes(g)).forEach(g => mate(g, false));
  insXSel[key] = names;
  lsSet('insXSel', JSON.stringify(insXSel));
  render();
  const n = insXPicked().length,
    merged = n ? (getInsGroups().groups || []).flatMap(g => g.people).filter(p => p.from.length > 1).length : 0;
  showMsg(
    !n
      ? '다른 기안과 함께 지급을 풀었습니다(상대 기안도 같이). 이미 지급 청구를 저장한 기록은 그대로입니다.'
      : `다른 기안 ${n}개${insAllOn() ? '(이 달 전체 기안)' : ''}와 함께 지급 · 같은 강사 ${merged}명은 청구액·취득신고·보험료를 한 달 합산으로(상대 기안에서 열어도 같음) · 고른 기안의 강사까지 모두는 「개인별 현황표 저장」에.`
  );
}
$('insX').addEventListener('change', e => {
  const x = e.target.closest('[data-ix]');
  if (!x) return;
  const cur = new Set(insXSel[insXKey()] || []);
  if (
    !x.checked &&
    !confirm(
      `「${x.dataset.ix}」와 함께 지급을 풀까요?\n상대 기안에서도 같이 풀리고, 같은 강사의 청구액이 기안별 금액으로 돌아갑니다.\n이미 지급 청구를 저장한 기록은 그대로입니다.`
    )
  ) {
    x.checked = true;
    return;
  }
  if (x.checked) cur.add(x.dataset.ix);
  else cur.delete(x.dataset.ix);
  insXSetSel([...cur]);
});
$('insX').addEventListener('click', e => {
  const btn = e.target.closest('[data-ixall]');
  if (!btn) return;
  const list = insXCache[insXKey()] || [];
  if (btn.dataset.ixall === '1') return insXSetSel(list.map(o => o.name));
  const n = insXPicked().length;
  if (!n) return;
  if (!confirm(`고른 기안 ${n}개를 모두 해제할까요?\n상대 기안에서도 같이 풀리고, 같은 강사의 청구액이 기안별 금액으로 돌아갑니다.`)) return;
  insXSetSel([]);
});
/* --- 내역 검토 월별: 지금 기안의 학년도 12달 띠. 달을 누르면 아래 4개 탭이 그 달 내역으로 ---
   수기 기안 = 그 달 수업(work.ym), 엑셀 기안 = 같은 이름으로 불러온 그 달 파일(파일 이름의 ○월), 기록만 있는 달 = 처리 현황 그 달 */
var rvYearOff = 0;
function rvMonthOfDraft(d) {
  const m = /(\d{1,2})\s*월/.exec(d.fname || '');
  return m ? +m[1] : 0;
}
function rvData(name, k) {
  const w = typeof wsReady !== 'undefined' && wsReady ? wsBizList().find(x => x.name === name) : null;
  const W = w ? (w.id === wsets.cur ? work : w.work) : null;
  const les = W ? (W.lessons[k] || []).filter(lesHas) : [];
  const M = +k.slice(5),
    ex =
      drafts.filter(d => d.biz === biz && d.name === name && rvMonthOfDraft(d) === M).sort((a, b) => (b.at || '').localeCompare(a.at || ''))[0] ||
      null;
  let sp = null;
  try {
    const g = HIST && HIST.groups[histKey(biz, 'lec', k)];
    sp = g && g.specs ? g.specs[name] || null : null;
  } catch (e) {}
  return { w, les, ex, sp };
}
function rvMonths() {
  try {
    rvDraw();
  } catch (e) {
    const el = $('rvMonths');
    if (el) el.hidden = true;
  }
} // 처음 불러오는 중(아직 정의 전)에는 숨김
function rvDraw() {
  const el = $('rvMonths');
  if (!el) return;
  const name = typeof gianCurName === 'function' ? gianCurName() : '';
  const show = isReview(mode) && !isFee() && !printing && !!name && (draftOn() || srcInternal || (!!wsetEmptyPick && !wb));
  el.hidden = !show;
  if (!show) {
    el.innerHTML = '';
    return;
  }
  const { y, m } = curYM(),
    cur = rvRecOn() ? rvRec.ym : `${y}-${pad2(m)}`,
    today = todayYm();
  const base = syOf(cur) + (rvYearOff || 0),
    months = syMonths(base);
  const cell = k => {
    const { les, ex, sp } = rvData(name, k),
      M = +k.slice(5);
    const kind = k === today ? 'now' : k < today ? 'past' : 'next';
    const lab = k === cur ? '검토 중' : kind === 'now' ? '이번 달' : kind === 'past' ? '지난' : '예정';
    const big = les.length ? `수업 ${les.length}건` : ex ? '엑셀 파일' : sp ? fmtN(sumOf(sp.rows || [], r => r.amt)) : '–';
    const sub = sp ? specPayTxt(sp) : les.length ? `<span>${fmtN(lesTot(les))}원</span>` : ex ? `<span>${esc(ex.fname)}</span>` : '';
    const has = les.length || ex || sp;
    return `<button type="button" class="tl-c tl-${kind}${k === cur ? ' tl-cur' : ''}${has ? '' : ' empty'}${!les.length && ex ? ' rv-file' : ''}" data-rvm="${k}" title="${has ? ymText(k) + ' 내역 보기' : '자료 없음 — 누르면 수기 입력에서 그 달 수업을 넣습니다'}"><span class="tl-l">${M}월 · ${lab}</span><span class="tl-b">${big}</span><span class="tl-s">${sub}</span></button>`;
  };
  const per = gianPeriod(name),
    vis = months.filter(k => {
      if (k === cur || perIn(per, k)) return true;
      const r = rvData(name, k);
      return r.les.length || r.ex || r.sp;
    });
  el.innerHTML = `<div class="tl"><div class="tl-h"><b>${esc(name)}</b><span class="st-src">${base}학년도 · 검토할 달을 고르세요</span>${perHead(name, 'data-rvper')}
      <span class="tl-nav"><button type="button" class="st-lnk" data-rvy="-1" aria-label="이전 학년도">‹ ${base - 1}</button><button type="button" class="st-lnk" data-rvy="1" aria-label="다음 학년도">${base + 1} ›</button></span></div>
    <div class="tl-g">${vis.length ? vis.map(cell).join('') : `<div class="tl-none">${base}학년도는 운영 기간(${perTxt(per)}) 밖입니다</div>`}</div></div>`;
}
/* --- 처리 현황 기록만 있는 달: 내역 검토에 머물며 보여 줌 ---
   rvRec = { key(사업|기안), name, ym }. 보험료 집계는 기록의 청구액으로 계산(getInsGroups가 이 자료를 씀 → 화면·엑셀 저장 같음),
   다른 탭은 「수업 목록이 없습니다」 안내. 내역 검토가 아닌 화면으로 가면 풀림(render) */
var rvRec = null;
const rvRecOn = () => !!(rvRec && rvRec.key === `${biz}|${gianCurName()}`);
function rvRecSpec() {
  const g = HIST && HIST.groups[histKey(biz, 'lec', rvRec.ym)];
  return (g && g.specs && g.specs[rvRec.name]) || null;
}
// 보험료 집계용 묶음(다른 기안 합산 전): 기록의 청구액(같은 이름은 합침), 기록에 보험료가 있으면 rec로 비교
function rvRecGroup() {
  const sp = rvRecSpec(),
    rows = (sp && sp.rows) || [],
    hasIns = rows.some(r => +r.ins1 || +r.ins2),
    m = new Map();
  rows.forEach(r => {
    const k = exactName(r.name);
    if (!k || !+r.amt) return;
    const o = m.get(k) || { name: r.name, amt: 0, from: [rvRec.name], rec: hasIns ? { i: 0, g: 0 } : null };
    o.amt += +r.amt || 0;
    if (o.rec) {
      o.rec.i += +r.ins1 || 0;
      o.rec.g += +r.ins2 || 0;
    }
    m.set(k, o);
  });
  return { name: rvRec.name, src: '처리 현황 기록', people: [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'ko')) };
}
const RV_TAB = { info: '강사 정보', days: '월별 수업 일수', ins: '보험료 집계', acq: '취득신고' };
function rvRecRender() {
  const where = `「${esc(rvRec.name)}」 ${ymText(rvRec.ym)}`;
  const btns = (ins = false) =>
    `${ins ? '<button type="button" data-rvact="ins">보험료 집계 보기</button>' : ''}<button type="button" class="ghost" data-rvact="les">수업 입력하기</button><button type="button" class="ghost" data-rvact="stat">처리 현황에서 보기</button>`;
  if (mode === 'ins') {
    const groups = insGroupsNow(),
      people = groups.flatMap(g => g.people),
      nDiff = people.filter(p => insRecHtml(p, insOf(p))).length;
    if (groups.length) renderIns(groups, '처리 현황 기록');
    else $('paper').innerHTML = '';
    if (!printing)
      $('paper').insertAdjacentHTML(
        'afterbegin',
        `<div class="rv-rec"><b>수업 목록이 없습니다</b><span>${where}은 수업 입력·엑셀 파일 없이 처리 현황 기록만 있어, 기록의 청구액으로 보험료를 계산했습니다.${nDiff ? ` <em>기록 보험료와 계산이 다른 강사 ${nDiff}명</em>` : ''}</span>${btns()}</div>`
      );
    showMsg(`${ymText(rvRec.ym)} 수업 목록이 없어 처리 현황 기록으로 계산했습니다${nDiff ? ` · 기록 보험료와 다른 강사 ${nDiff}명` : ''}`, '#B54708');
    return;
  }
  $('paper').innerHTML =
    `<div class="rv-rec rv-rec-big"><b>수업 목록이 없습니다</b><span>${where}은 처리 현황 기록만 있어 「${RV_TAB[mode] || '이 탭'}」에서 보여 줄 수업·파일이 없습니다.</span>${btns(true)}</div>`;
  showMsg(`${ymText(rvRec.ym)} 수업 목록이 없습니다 — 보험료 집계는 처리 현황 기록으로 볼 수 있습니다`, '#B54708');
}
// 화면 이동 도움: 메뉴 바꾸기 · 처리 현황 · 수기 입력 그 달
function rvMode(m) {
  const r = document.querySelector(`#modes input[value="${m}"]`);
  if (r) {
    r.checked = true;
    r.dispatchEvent(new Event('change'));
  }
}
function rvToStat(name, k) {
  rvRec = null;
  statYm = k;
  statOpenG.add(name);
  rvMode('stat');
  render();
  showMsg(`「${name}」 ${ymText(k)} 처리 현황 기록을 펼쳤습니다.`);
}
function rvToLessons(name, k) {
  rvRec = null;
  editView = 'les';
  lsSet('editView', editView);
  rvMode('edit');
  gianOpenEntry(name, 'man');
  work.ym = k;
  selLes.clear();
  saveWork();
  rvYearOff = 0;
  render();
  showMsg(`「${name}」 ${ymText(k)} 수기 입력 화면을 열었습니다. 수업을 넣은 뒤 「내역 검토」로 돌아오면 그 달 내역이 나옵니다.`);
}
onPaper('click', '[data-rvact]', b => {
  if (!rvRecOn()) return;
  const { name, ym } = rvRec,
    a = b.dataset.rvact;
  if (a === 'stat') rvToStat(name, ym);
  else if (a === 'les') rvToLessons(name, ym);
  else if (a === 'ins') {
    rvMode('ins');
    render();
  }
});
async function rvGo(k) {
  const name = gianCurName(),
    { y, m } = curYM(),
    real = `${y}-${pad2(m)}`;
  if (!name) return;
  if (rvRecOn()) {
    if (k === rvRec.ym) return;
    rvRec = null;
    if (k === real) return render(); // 기록 달 → 원래 검토하던 달로
  } else if (k === real) return;
  const { w, les, ex, sp } = rvData(name, k);
  const toMan = () => {
    // 수기 기안의 그 달 수업으로
    if (!srcInternal || !wsetNow() || wsetNow().id !== w.id) gianOpenEntry(name, 'man');
    work.ym = k;
    selLes.clear();
    saveWork();
    maybeApplyInternal();
    rvYearOff = 0;
    render();
    showMsg(`「${name}」 ${ymText(k)} 수업으로 검토합니다.`);
  };
  if (srcInternal && les.length) return toMan();
  if (ex) {
    rvYearOff = 0;
    await draftOpen(ex.id);
    render();
    showMsg(`「${name}」 ${ymText(k)} 엑셀 파일(${ex.fname})로 검토합니다.`);
    return;
  }
  if (les.length) return toMan();
  if (sp) {
    // 처리 현황 기록만 있는 달: 넘어가지 않고 이 자리에서
    rvRec = { key: `${biz}|${name}`, name, ym: k };
    render();
    return;
  }
  // 자료가 없는 달: 그 기안의 수기 입력 화면을 그 달로 열어 바로 입력하게 함
  if (!w && !gianEntries().find(x => x.name === name)) return showMsg(`${ymText(k)}에는 「${name}」 자료가 없습니다.`);
  rvToLessons(name, k);
}
$('rvMonths').addEventListener('click', e => {
  const b = e.target.closest('[data-rvm],[data-rvy],[data-rvper]');
  if (!b) return;
  if (b.dataset.rvper) {
    gianPeriodOpen(gianCurName());
    return;
  }
  if (b.dataset.rvy) {
    rvYearOff += +b.dataset.rvy;
    rvMonths();
    return;
  }
  rvGo(b.dataset.rvm);
});
$('gianBar').addEventListener('click', e => {
  e.stopPropagation(); // 목록을 다시 그려도 바깥 클릭으로 보아 닫히지 않게
  const x = e.target.closest('#gsBtn,#gsArch,#gsTidy,[data-gsrc],[data-gmenu],[data-gact],.gs-row,#gianAdd,#wAdd,#gsQ');
  if (!x) return;
  if (x.id === 'gsQ') return;
  if (x.id === 'gsTidy') {
    gbOpen = false;
    gbMenu = '';
    draftBar();
    gianTidyOpen();
    return;
  }
  if (x.id === 'wAdd') {
    gbOpen = false;
    wsetAdd();
    return;
  }
  if (x.id === 'gianAdd') {
    gbOpen = false;
    draftBar();
    $('file').click();
    return;
  }
  if (x.id === 'gsBtn') {
    gbOpen = !gbOpen;
    gbMenu = '';
    if (gbOpen && !HIST)
      histLoad()
        .then(() => draftBar())
        .catch(() => {});
    draftBar();
    return;
  }
  if (x.id === 'gsArch') {
    gbArch = !gbArch;
    draftBar();
    return;
  }
  const rowName = x.closest('.gs-row') && x.closest('.gs-row').dataset.gname;
  if (x.dataset.gmenu !== undefined) {
    gbMenu = gbMenu === x.dataset.gmenu ? '' : x.dataset.gmenu;
    draftBar();
    return;
  }
  if (x.dataset.gact) {
    const a = x.dataset.gact;
    if (a === 'ren') gianRename(rowName);
    else if (a === 'per') {
      gbOpen = false;
      gbMenu = '';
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
    gbQ = e.target.value;
    const pos = e.target.selectionStart;
    draftBar();
    const qi = $('gsQ');
    if (qi && qi !== e.target) {
      qi.focus();
      qi.setSelectionRange(pos, pos);
    }
  }
});
$('paper').addEventListener('keydown', e => {
  if (mode === 'stat' && (e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('div[data-kpi]')) {
    e.preventDefault();
    e.target.click();
  }
});
$('gianBar').addEventListener('keydown', e => {
  if (e.target.id !== 'gsQ') return;
  if (e.key === 'Escape') {
    gbOpen = false;
    draftBar();
  }
  if (e.key === 'Enter') {
    const r = $('gianBar').querySelector('.gs-row');
    if (r) gianOpenEntry(r.dataset.gname);
  }
});
// 강사·학교·기관 검색 (기안 상자 줄 오른쪽): 지금 사업 구분의 모든 수기 기안(명부·달별 수업)과 처리 현황 기록(강사료)을 찾아
// 강사 / 학교·기관(수업의 학교명, 기안 이름)으로 나눠 보여 주고, 누르면 그 기안의 명부·그 달 수업(기록만 있으면 처리 현황)으로 이동
var srQ = '',
  srOpen = false;
function srIndex() {
  const P = new Map(),
    S = new Map(),
    nm = v => String(v ?? '').trim();
  const cell = (M, key, gian) => {
    let o = M.get(key);
    if (!o) M.set(key, (o = { key, g: new Map() }));
    let gg = o.g.get(gian);
    if (!gg) o.g.set(gian, (gg = { man: false, ym: new Map() }));
    return gg;
  };
  const ymc = (gg, ym) => {
    let c = gg.ym.get(ym);
    if (!c) gg.ym.set(ym, (c = { mAmt: 0, hAmt: 0, hist: false, cnt: 0 }));
    return c;
  };
  if (typeof wsReady !== 'undefined' && wsReady)
    wsBizList().forEach(w => {
      const W = w.id === wsets.cur ? work : w.work;
      if (!W) return;
      (W.roster || []).forEach(r => {
        if (hasName(r.name)) cell(P, nm(r.name), w.name).man = true;
      });
      Object.entries(W.lessons || {}).forEach(([ym, L]) =>
        (L || []).forEach(x => {
          if (!lesHas(x)) return;
          const c = lesCalc(x);
          if (hasName(x.name)) {
            const a = cell(P, nm(x.name), w.name);
            a.man = true;
            ymc(a, ym).mAmt += c.tot;
          }
          if (c.hasSub) {
            const b = cell(P, nm(x.sName), w.name);
            b.man = true;
            ymc(b, ym).mAmt += c.sTot;
          }
          if (nm(x.school)) {
            const sc = cell(S, nm(x.school), w.name);
            sc.man = true;
            ymc(sc, ym).cnt++;
          }
        })
      );
      const gg = cell(S, w.name, w.name);
      gg.man = true;
      gg.isGian = true;
    });
  try {
    if (HIST)
      Object.values(HIST.groups).forEach(g => {
        if (g.biz !== biz || g.part !== 'lec') return;
        Object.entries(g.specs || {}).forEach(([gn, sp]) => {
          (sp.rows || []).forEach(r => {
            if (!hasName(r.name)) return;
            const c = ymc(cell(P, nm(r.name), gn), g.ym);
            c.hist = true;
            c.hAmt += +r.amt || 0;
          });
          (sp.lines || []).forEach(l => {
            if (nm(l.school)) ymc(cell(S, nm(l.school), gn), g.ym).cnt++;
          });
          const gc = cell(S, gn, gn);
          gc.isGian = true;
          ymc(gc, g.ym);
        });
      });
  } catch (er) {}
  return { P, S };
}
function srMonths(yms) {
  const ms = [...new Set(yms)].sort();
  if (!ms.length) return '';
  const idx = k => +k.slice(0, 4) * 12 + +k.slice(5) - 1,
    run = ms.every((k, i) => !i || idx(k) - idx(ms[i - 1]) === 1);
  return run && ms.length > 2 ? `${+ms[0].slice(5)}~${+ms[ms.length - 1].slice(5)}월` : ms.map(k => +k.slice(5)).join('·') + '월';
}
function srFind() {
  const q = srQ.trim().toLowerCase();
  if (!q) return { P: [], S: [] };
  const { P, S } = srIndex();
  const sum = o => {
    let yms = [],
      amt = 0,
      cnt = 0,
      last = '',
      lastG = '';
    o.g.forEach((gg, gn) =>
      gg.ym.forEach((c, ym) => {
        yms.push(ym);
        amt += c.hist ? c.hAmt : c.mAmt;
        cnt += c.cnt;
        if (ym >= last) {
          last = ym;
          lastG = gn;
        }
      })
    );
    return { ...o, gians: [...o.g.keys()], yms, amt, cnt, last, lastG: lastG || [...o.g.keys()][0] };
  };
  const hit = o => o.key.toLowerCase().includes(q);
  const sortF = (a, b) => (b.last || '').localeCompare(a.last || '') || a.key.localeCompare(b.key, 'ko');
  return { P: [...P.values()].filter(hit).map(sum).sort(sortF), S: [...S.values()].filter(hit).map(sum).sort(sortF) };
}
function srDrop() {
  const { P, S } = srFind(),
    MAX = 8;
  const chips = (o, k) =>
    o.gians
      .map(g => `<button type="button" class="sr-g" data-srk="${k}" data-key="${eAttr(o.key)}" data-srg="${eAttr(g)}">${esc(g)}</button>`)
      .join('');
  const row = (o, k, meta) =>
    `<div class="sr-row" data-srk="${k}" data-key="${eAttr(o.key)}" data-srg="${eAttr(o.lastG)}"><span class="sr-n">${esc(o.key)}</span><span class="sr-gs">${chips(o, k)}</span><span class="sr-m">${meta}</span></div>`;
  const pm = o => [srMonths(o.yms), o.amt ? fmtN(o.amt) + '원' : o.yms.length ? '' : '명부만'].filter(Boolean).join(' · ');
  const sm = o => [srMonths(o.yms), o.cnt ? `수업 ${o.cnt}건` : ''].filter(Boolean).join(' · ') || '기안';
  const more = n => (n > MAX ? `<div class="sr-more">외 ${n - MAX}개 — 검색어를 더 넣어 보세요</div>` : '');
  if (!P.length && !S.length) return `<div class="sr-dd"><div class="sr-empty">「${esc(srQ.trim())}」을(를) 찾지 못했습니다</div></div>`;
  return (
    `<div class="sr-dd">${
      P.length
        ? `<div class="sr-cap">강사 ${P.length}명</div>${P.slice(0, MAX)
            .map(o => row(o, 'p', pm(o)))
            .join('')}${more(P.length)}`
        : ''
    }` +
    `${
      S.length
        ? `<div class="sr-cap">학교·기관 ${S.length}곳</div>${S.slice(0, MAX)
            .map(o => row(o, 's', sm(o)))
            .join('')}${more(S.length)}`
        : ''
    }</div>`
  );
}
function srMark(kind, key) {
  setTimeout(() => {
    const sel = kind === 'ros' ? '#eRos input[data-t="ros"][data-f="name"]' : '#paper input[data-t="les"]';
    const fs = kind === 'ros' ? ['name'] : ['name', 'sName', 'school'];
    const trs = [...document.querySelectorAll(sel)].filter(i => fs.includes(i.dataset.f) && i.value.trim() === key).map(i => i.closest('tr'));
    [...new Set(trs)].forEach(tr => tr && tr.classList.add('sr-hit'));
    if (trs[0]) trs[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, 80);
}
function srGo(k, key, gian) {
  srOpen = false;
  gbOpen = false;
  const { P, S } = srIndex(),
    o = (k === 'p' ? P : S).get(key),
    gg = o && o.g.get(gian);
  const e = gianEntries().find(x => x.name === gian);
  const ymsOf = gg ? [...gg.ym.keys()].sort() : [];
  if (e && e.man && gg && (gg.man || gg.isGian)) {
    // 수기 기안이 있으면 수기 입력 화면으로
    const W = e.man.id === wsets.cur ? work : e.man.work;
    const lesYms = Object.keys(W.lessons || {})
      .filter(ym =>
        (W.lessons[ym] || []).some(x =>
          k === 'p' ? [x.name, x.sName].some(v => String(v ?? '').trim() === key) : String(x.school ?? '').trim() === key
        )
      )
      .sort();
    const view = k === 'p' ? 'ros' : 'les';
    editView = view;
    lsSet('editView', editView);
    if (k === 'p') rosView = 'cur';
    if (mode !== 'edit') {
      const r = document.querySelector('#modes input[value="edit"]');
      if (r) {
        r.checked = true;
        r.dispatchEvent(new Event('change'));
      }
    }
    gianOpenEntry(gian, 'man');
    if (k === 's' && lesYms.length) {
      work.ym = lesYms[lesYms.length - 1];
      saveWork();
    }
    render();
    if (!(gg.isGian && k === 's' && !lesYms.length)) srMark(view, key);
    showMsg(
      k === 'p'
        ? `「${gian}」 강사 명부에서 ${key} 줄을 표시했습니다.`
        : lesYms.length
          ? `「${gian}」 ${+work.ym.slice(5)}월 수업에서 ${key} 줄을 표시했습니다.`
          : `「${gian}」을(를) 열었습니다.`
    );
    return;
  }
  // 처리 현황 기록에만 있으면 그 달 처리 현황에서 기안 명세를 펼침
  const hy = ymsOf.length ? ymsOf[ymsOf.length - 1] : '';
  if (hy) {
    statYm = hy;
    statOpenG.add(gian);
  }
  const r = document.querySelector('#modes input[value="stat"]');
  if (r) {
    r.checked = true;
    r.dispatchEvent(new Event('change'));
  }
  render();
  showMsg(`${key}: 수기 입력 자료가 없어 처리 현황 ${hy ? +hy.slice(5) + '월 ' : ''}「${gian}」 기록을 펼쳤습니다.`);
}
$('gianBar').addEventListener('input', e => {
  if (e.target.id !== 'srQ') return;
  srQ = e.target.value;
  srOpen = true;
  gbOpen = false;
  const pos = e.target.selectionStart;
  draftBar();
  const si = $('srQ');
  if (si && si !== e.target) {
    si.focus();
    si.setSelectionRange(pos, pos);
  }
});
$('gianBar').addEventListener('focusin', e => {
  if (e.target.id !== 'srQ') return;
  if (!HIST)
    histLoad()
      .then(() => {
        if (srOpen) draftBar();
      })
      .catch(() => {});
  if (srQ.trim() && !srOpen) {
    srOpen = true;
    const box = e.target.parentElement;
    box.querySelectorAll('.sr-dd').forEach(x => x.remove());
    box.insertAdjacentHTML('beforeend', srDrop());
  }
}); // 칸은 그대로 두고 목록만 (다시 그리면 입력이 끊김)
$('gianBar').addEventListener('keydown', e => {
  if (e.target.id !== 'srQ') return;
  if (e.key === 'Escape') {
    srOpen = false;
    draftBar();
  }
  if (e.key === 'Enter') {
    const r = $('gianBar').querySelector('.sr-row');
    if (r) srGo(r.dataset.srk, r.dataset.key, r.dataset.srg);
  }
});
$('gianBar').addEventListener('click', e => {
  const x = e.target.closest('.sr-g,.sr-row');
  if (!x) {
    if (srOpen && !e.target.closest('.sr')) {
      srOpen = false;
      draftBar();
    }
    return;
  }
  srGo(x.dataset.srk, x.dataset.key, x.dataset.srg);
});
document.addEventListener('click', e => {
  if (srOpen && !e.target.closest('#gianBar .sr')) {
    srOpen = false;
    draftBar();
  }
});
document.addEventListener('click', e => {
  if (gbOpen && !e.target.closest('#gianBar')) {
    gbOpen = false;
    gbMenu = '';
    draftBar();
  }
});

idb
  .get('drafts')
  .then(v => {
    if (v && Array.isArray(v.list)) {
      drafts = v.list;
      draftCur = v.cur || '';
    }
    draftsLoaded = true;
    const keep = draftCur;
    draftBar();
    setTimeout(() => {
      draftCur = draftCur || keep;
      const d = draftNow();
      if (d && d.biz === biz && !srcInternal && (!wb || (srcHwp && hwpAutoStart))) draftOpen(d.id);
    }, 400);
  })
  .catch(() => {});
