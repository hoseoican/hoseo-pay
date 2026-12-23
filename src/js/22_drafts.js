/* =====================================================================
   기안(작업 공간): 불러온 강사료 엑셀마다 기안 하나 — 파일과 검토 상태(체크 해제·안내 문구·제목·파일명)를 따로 보관
   IndexedDB 'drafts' = { cur, list:[{id, biz, name, fname, state:{ex, lo, fo, note, titleUser, fname}, at}] }, 파일 내용은 'dbuf:' + id
   22  기안 자료(저장 · 열기 · 추가 · 지우기 · 시작할 때 읽기)   22a 다른 기안 강사료 합산 목록   22b 합산을 화면 · 지급에 반영
   22c 기안 선택 상자   22d 내역 검토 월별 띠   22e 강사 · 학교 · 기관 검색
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
  return { ex: [...excluded], lo: [...linkedOff], fo: [...forcedOn], note: noteMemo, titleUser };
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

// 시작할 때: 저장된 기안 목록을 읽고, 마지막에 보던 기안을 다시 엶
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
