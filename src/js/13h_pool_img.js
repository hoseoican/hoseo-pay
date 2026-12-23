/* =====================================================================
   공용 강사 명단의 그림(통장 사본 · 서명): 강사마다 한 벌
   - 저장: IndexedDB 'poolImg' = { 사람키: {name, bk, bkW, bkH, bkAt, bkFid, sig, sigW, sigH, sigSrc, sigAt, sigFid, ver} }
     (tutorPool은 자주 다시 저장하므로 큰 그림은 따로 둠) · bkFid/sigFid = 강사서류에서 온 그림의 번호(13i — 바뀌었는지 견줌)
   - 동기화(19b): 강사마다 'pp|@img|사람키' 단위(공용). ver = 고칠 때마다 바뀌는 표시 — 큰 그림을 매번 견주지 않게 함
   - 쓰는 순서: 기안 명부 줄에 넣은 그림 → 없으면 명단의 그림(rosImg · rosImgFor). 기안이 없는 강사도 넣을 수 있음
   ===================================================================== */
const PIMG = { data: {} };
const PIMG_F = { bk: ['bk', 'bkW', 'bkH', 'bkAt', 'bkFid'], sig: ['sig', 'sigW', 'sigH', 'sigSrc', 'sigAt', 'sigFid'] };
function poolImgSet(D) {
  PIMG.data = D;
  return idb.set('poolImg', D).catch(e => console.error(e));
}
// 이름 · 개인식별번호 → 그림이 든 사람키. 번호가 없으면 같은 이름이 한 사람뿐일 때만
function poolImgKey(name, jumin) {
  const D = PIMG.data,
    j = jkey(jumin),
    nm = exactName(dn(name));
  if (j.length === 13 && D['j' + j]) return 'j' + j;
  const raw = 'n' + exactName(name); // 번호 없는 동명이인은 이름 끝에 보이지 않는 표시가 있음(10 dn)
  if (raw !== 'n' + nm) return D[raw] ? raw : '';
  const ids = new Set();
  [...Object.keys(POOL.data).map(k => [k.slice(k.indexOf('|') + 1), POOL.data[k]]), ...Object.entries(D)].forEach(
    ([k, v]) => k[0] === 'j' && v && exactName(dn(v.name)) === nm && ids.add(k)
  );
  if (ids.size > 1) return '';
  if (D['n' + nm]) return 'n' + nm;
  const only = [...ids][0];
  return j.length !== 13 && only && D[only] ? only : '';
}
function poolImgAt(k, f) {
  const v = k && PIMG.data[k];
  return v && v[f] ? { url: v[f], w: v[f + 'W'], h: v[f + 'H'], at: v[f + 'At'], src: v.sigSrc, fid: v[f + 'Fid'] || '', pool: true } : null;
}
const poolImgOf = (f, name, jumin) => (Object.keys(PIMG.data).length ? poolImgAt(poolImgKey(name, jumin), f) : null);
// 명부 줄의 그림: 그 줄에 넣은 것 → 공용 강사 명단의 것
const rosImg = (r, f) =>
  r[f] ? { url: r[f], w: r[f + 'W'], h: r[f + 'H'], at: r[f + 'At'], src: r.sigSrc } : hasName(r.name) ? poolImgOf(f, r.name, r.jumin) : null;
// 명단의 한 사람(poolPeople)이 가진 그림
const poolImgP = (p, f) => poolImgAt(p.key, f) || poolImgOf(f, p.name, p.best.jumin);
// 여러 명을 한 번에: list = [{key, name, f: 'bk' | 'sig', v: {url, w, h, at, src, fid} 또는 null(지움)}]
function poolImgPut(list) {
  const D = { ...PIMG.data };
  list.forEach(({ key, name, f, v }) => {
    const o = { ...(D[key] || {}), name, ver: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) };
    PIMG_F[f].forEach(x => delete o[x]);
    if (v) {
      Object.assign(o, { [f]: v.url, [f + 'W']: v.w, [f + 'H']: v.h, [f + 'At']: v.at });
      if (v.src) o.sigSrc = v.src;
      if (v.fid) o[f + 'Fid'] = v.fid;
    }
    if (o.bk || o.sig) D[key] = o;
    else delete D[key];
  });
  return poolImgSet(D);
}
// 사람키가 바뀌면(개인식별번호를 넣음) 그림도 새 키로
function poolImgMove(from, to) {
  if (from === to || !PIMG.data[from]) return;
  const D = { ...PIMG.data };
  D[to] = { ...D[from], ...(D[to] || {}) };
  delete D[from];
  poolImgSet(D);
}
// 기안이 없는 강사를 명단에서 고칠 때 쓰는 임시 줄(명부에는 들어가지 않음)
const poolRow = p => (p.refs.length ? p.refs[0].r : { name: p.name, ...p.best, _pool: p.key });
/* 통장 사본 · 서명 창(13e · 13c)이 저장할 곳: 명단에 그림이 있거나 기안이 없는 강사면 명단, 아니면 예전처럼 명부 줄 */
const poolImgHome = (r, f) => {
  if (r._pool) return r._pool;
  const k = poolImgKey(r.name, r.jumin);
  return poolImgAt(k, f) ? k : '';
};
idb
  .get('poolImg')
  .then(async v => {
    PIMG.data = v && typeof v === 'object' ? v : {};
    // 예전 판에서 받은 그림은 tutorPool 안에 '@img|…'로 들어 있음 → 옮김
    const tp = (await idb.get('tutorPool')) || {},
      old = Object.keys(tp).filter(k => k.startsWith('@img|'));
    if (!old.length) return;
    const D = { ...PIMG.data },
      T = { ...tp };
    old.forEach(k => {
      D[k.slice(5)] = D[k.slice(5)] || T[k];
      delete T[k];
    });
    await poolImgSet(D);
    await poolSet(T);
  })
  .catch(() => {});
