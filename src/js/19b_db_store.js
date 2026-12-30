/* =====================================================================
   작업 자료 동기화 (Supabase 표 pay_store): 수기 입력 기안 · 불러온 기안 · 처리 현황 · 양식
   - 이 PC의 저장 자료(IndexedDB)를 작은 「단위」로 나눠 단위마다 한 행으로 올림 → 서로 다른 기안·달을 고치면 부딪치지 않음
       ws|기안id          수기 입력 기안 하나(수업·강사 명부·서명·검토 상태) — 보고 있던 달(work.ym)은 PC마다 따로라 뺌
       dr|기안id          불러온 기안 하나(이름·검토 상태 + 읽어 들인 시트 내용 buf)
       hg|사업|구분|연월   처리 현황 한 달의 파일 기록 등(기안별 명세를 뺀 나머지)
       hs|사업|구분|연월|기안  그 달 한 기안의 명세(spec)·직접 완료 표시(done)·보험료 제외(noIns)·연수 신청서 학기(term)
       ht|이름|사업        처리 현황의 사업별 설정(alias·period·budget·rowMove), ht|이름 = 그 밖
       tp|pay, tp|hw|사업  직접 등록한 대량청구 양식 · 한글 양식
       pp|사업|사람키     공용 강사 명단의 조각(13d) · pp|@img|사람키 = 그 강사의 통장 사본 · 서명(13h)
       bz|list            사업 설정표(00b) — 사업 구분 '@cfg' = 모든 직원이 읽고 관리자만 씀(19a)
       sg|사업|해시        강사 명부의 서명 그림 하나(기안에는 'sg:해시'만 남김 — 강사가 많은 기안도 한 행에 들어가게, 같은 서명은 한 번만).
                          내용이 같으면 이름도 같아 바뀌는 일이 없으므로 표시 rev = 'sg2', 지우거나 미리 받지 않고 기안을 받을 때 필요한 것만 꺼냄(dbsSigFill)
     월별 지급 이력의 저장 파일 내용('hf:')은 올리지 않음(파일 이름 기록만)
   - 서버 행 = { id: HMAC(단위 이름), rev: 올릴 때마다 바뀌는 표시, biz: 사업 구분('' = 공용), secret: 암호문({k: 단위 이름, v: 내용}) }
     평문은 사업 구분뿐(서버가 직원의 접근 사업으로 막는 데 씀 — 19a). 접근할 수 없는 사업의 단위는 올리지도 받지도 않음(dbsBiz · dbCan)
   - 열람자(dbWriter 아님)는 받기만: 이 PC에서 고친 것은 올리지 않고, 서버와 다르면 서버 내용으로
   - 흐름: dbsLocal(나누기) → dbsPlan(서버와 비교) → dbsAsk(확인 창) → dbsPush(올리기) · 지우기 → dbsApply(받은 것을 IndexedDB에) → 화면 다시 열기
   - 같은 단위를 두 PC가 함께 고친 경우(충돌): 덮어쓰지 않고 물어봄(dbsAsk). 올릴 때도 서버 표시(rev)가 내가 본 그대로일 때만 바꿈(dbUpdateIf) —
     그 사이 다른 PC가 먼저 올렸으면 올리지 않고 곧바로 다시 맞춰 물어봄
     받은 자료는 화면의 여러 변수에 흩어져 있어 하나씩 고치지 않고 IndexedDB에 쓴 뒤 화면을 다시 엶(그동안 idb.frozen으로 다른 저장을 막음)
   ===================================================================== */
const DBS = { askAt: 0, reload: () => location.reload(), max: 6e6, sigMin: 1000 };
const dbsIsSig = key => key.slice(0, 3) === 'sg|';
const DBS_SIG_REV = 'sg2'; // 그림 단위의 고정 표시(예전 'sg'는 사업 구분을 바로잡아 다시 올림)
const dbsWatch = k => /^(workSets|drafts|payHist|payTemplate|hwpOutTpl|bizList|bizOv|insStd|tutorPool|poolImg)$/.test(k) || /^dbuf:/.test(k);
const dbsId = async key => dbHex(await crypto.subtle.sign('HMAC', DB.mac, dbTE.encode('st|' + key)));
const dbsRev = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
const dbsHash = async o => (o && o.ver && (o.bk || o.sig) ? 'v' + o.ver : dbSha(dbStable(o))); // 강사 그림(13h)은 내용 대신 표시로 견줌

/* --- 내용 ↔ JSON (파일 내용·날짜를 글자로) --- */
async function dbsPack(v) {
  if (v instanceof Blob) return { $b: dbB64(new Uint8Array(await v.arrayBuffer())), t: 'Blob', type: v.type };
  if (v instanceof ArrayBuffer) return { $b: dbB64(new Uint8Array(v)), t: 'ArrayBuffer' };
  if (ArrayBuffer.isView(v)) return { $b: dbB64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)), t: v.constructor.name };
  if (v instanceof Date) return { $d: v.toISOString() };
  if (Array.isArray(v)) {
    const o = [];
    for (const x of v) o.push(await dbsPack(x));
    return o;
  }
  if (v && typeof v === 'object') {
    if (typeof FileSystemHandle !== 'undefined' && v instanceof FileSystemHandle) return null;
    const o = {};
    for (const k of Object.keys(v)) if (v[k] !== undefined && typeof v[k] !== 'function') o[k] = await dbsPack(v[k]);
    return o;
  }
  return v === undefined ? null : v;
}
function dbsUnpack(v) {
  if (Array.isArray(v)) return v.map(dbsUnpack);
  if (v && typeof v === 'object') {
    if ('$d' in v) return new Date(v.$d);
    if ('$b' in v) {
      const u = b64u8(v.$b);
      if (v.t === 'Blob') return new Blob([u], { type: v.type || '' });
      if (v.t === 'ArrayBuffer') return u.buffer;
      const C = self[v.t];
      return C && C !== Uint8Array ? new C(u.buffer) : u;
    }
    const o = {};
    for (const k of Object.keys(v)) o[k] = dbsUnpack(v[k]);
    return o;
  }
  return v;
}

/* --- 나누기: 이 PC의 저장 자료 → Map(단위 이름 → 내용) --- */
const dbsWorkHas = w => !!(w && ((w.roster || []).length || Object.values(w.lessons || {}).some(L => (L || []).length)));
const dbsGk = key => key.split('|').slice(1, 4).join('|'); // 'hs|nb|lec|2026-11|기안' → 'nb|lec|2026-11'
const dbsGian = key => key.split('|').slice(4).join('|');
const DBS_BY_BIZ = ['alias', 'period', 'budget', 'rowMove']; // 처리 현황에서 사업별로 나뉜 설정
// 단위의 사업 구분('' = 공용: 대량청구 양식 · 사업별이 아닌 설정)
function dbsBiz(key, o) {
  const p = key.split('|');
  if (p[0] === 'bz') return p[1] === 'list' || p[1] === 'ins' ? '@cfg' : p[1]; // 사업 설정표 · 보험료 기준 = 관리자, bz|사업 = 그 사업 담당자
  if (p[0] === 'pp') return p[1] === '@adm' ? '@cfg' : ''; // 공용 강사 명단: 누구나 읽음, 활동 사업은 관리자만
  if (p[0] === 'ws' || p[0] === 'dr') return (o && o.biz) || 'nb';
  if (p[0] === 'hg' || p[0] === 'hs' || p[0] === 'sg') return p[1]; // sg|사업|해시 (12.21-7 전에는 해시가 들어가 담당자 계정이 서명을 못 받았음)
  return p[2] || '';
}
async function dbsLocal() {
  const L = new Map(),
    put = async (k, o) => L.has(k) || L.set(k, await dbsPack(o)),
    get = k => idb.get(k).catch(() => null);
  // 수기 입력 기안 (내용이 없는 빈 기안은 올리지 않음)
  const ws = await get('workSets');
  for (const it of (ws && ws.list) || []) {
    if (!dbsWorkHas(it.work)) continue;
    const { sig, work, ...x } = it,
      { ym, ...w } = work;
    await put('ws|' + it.id, { ...x, work: await dbsSigOut(w, it.biz || 'nb', put) });
  }
  // 불러온 기안
  const dr = await get('drafts');
  for (const d of (dr && dr.list) || []) {
    const buf = await get('dbuf:' + d.id);
    if (!buf) continue;
    const { sig, ...x } = d;
    await put('dr|' + d.id, { ...x, buf });
  }
  // 처리 현황
  const H = await get('payHist');
  if (H) {
    for (const k of Object.keys(H)) {
      if (k === 'groups' || H[k] == null) continue;
      if (DBS_BY_BIZ.includes(k)) for (const [b, v] of Object.entries(H[k])) await put('ht|' + k + '|' + b, v);
      else await put('ht|' + k, H[k]);
    }
    for (const [gk, g] of Object.entries(H.groups || {})) {
      const { specs, done, noIns, term, ...rest } = g;
      await put('hg|' + gk, rest);
      for (const gian of new Set([...Object.keys(specs || {}), ...Object.keys(done || {}), ...Object.keys(noIns || {}), ...Object.keys(term || {})]))
        await put('hs|' + gk + '|' + gian, {
          spec: (specs || {})[gian],
          done: (done || {})[gian],
          noIns: (noIns || {})[gian],
          term: (term || {})[gian]
        });
    }
  }
  // 사업 설정표(관리자가 고친 적이 있을 때만)
  const bl = await get('bizList');
  if (Array.isArray(bl) && bl.length) await put('bz|list', bl);
  const ov = await get('bizOv');
  for (const [k, v] of Object.entries(ov && typeof ov === 'object' ? ov : {})) if (v) await put('bz|' + k, v);
  const ist = await get('insStd');
  if (ist && ist.years) await put('bz|ins', ist);
  // 공용 강사 명단(13d): 사람 · 사업마다 한 단위
  const tp = await get('tutorPool');
  for (const [k, v] of Object.entries(tp && typeof tp === 'object' ? tp : {})) await put('pp|' + k, v);
  // 공용 강사 명단의 통장 사본 · 서명(13h): 강사마다 한 단위
  const pi = await get('poolImg');
  for (const [k, v] of Object.entries(pi && typeof pi === 'object' ? pi : {})) await put('pp|@img|' + k, v);
  // 양식
  const pt = await get('payTemplate');
  if (pt && pt.buf) await put('tp|pay', pt);
  const hw = await get('hwpOutTpl');
  for (const [b, t] of Object.entries(hw && typeof hw === 'object' ? hw : {})) if (t && t.buf) await put('tp|hw|' + b, t);
  return L;
}
// 명부의 서명 그림을 따로 떼어 냄: 명부에는 'sg:해시', 그림은 sg|사업|해시 단위로
const DBS_IMG = ['sig', 'bk']; // 명부 줄의 그림: 서명 · 통장 사본(13e)
async function dbsSigOut(w, b, put) {
  const roster = [];
  for (const r of w.roster || []) {
    const o = { ...r };
    for (const f of DBS_IMG)
      if (typeof r[f] === 'string' && r[f].length > DBS.sigMin) {
        const h = await dbSha(r[f]);
        await put('sg|' + b + '|' + h, r[f]);
        o[f] = 'sg:' + h;
      }
    roster.push(o);
  }
  return { ...w, roster };
}
// 받은 수기 기안의 'sg:해시'를 그림으로 되돌림: 이 PC에 있는 서명 → 없으면 서버에서 그 서명만 받아 옴
async function dbsSigFill(items, loc) {
  const have = new Map(),
    need = new Map(),
    refs = [];
  for (const l of loc.values()) if (dbsIsSig(l.key)) have.set(l.key, l.obj);
  for (const it of items)
    for (const r of (it.obj && it.obj.work && it.obj.work.roster) || [])
      for (const f of DBS_IMG)
        if (typeof r[f] === 'string' && r[f].startsWith('sg:')) {
          const key = 'sg|' + (it.obj.biz || 'nb') + '|' + r[f].slice(3);
          refs.push([r, key, f]);
          if (!have.has(key)) need.set(await dbsId(key), key);
        }
  for (const row of await dbRows('pay_store', [...need.keys()])) {
    const o = await dbDec(row.secret);
    have.set(o.k, o.v);
  }
  refs.forEach(([r, key, f]) => {
    if (have.has(key)) r[f] = have.get(key);
  });
}
// 확인 창에 보일 이름
function dbsLabel(key, o) {
  const kind = key.split('|')[0];
  if (kind === 'ws') return `수기 입력 기안 「${(o && o.name) || ''}」`;
  if (kind === 'dr') return `불러온 기안 「${(o && o.name) || ''}」`;
  if (kind === 'hg') return `처리 현황 ${dbsGk(key).split('|')[2]} 파일 기록`;
  if (kind === 'hs') return `처리 현황 ${dbsGk(key).split('|')[2]} 「${dbsGian(key) || '기안 이름 없음'}」`;
  if (kind === 'sg') return '강사 서명 · 통장 사본';
  if (kind === 'bz') {
    const k = key.split('|')[1];
    return k === 'list' ? '사업 설정표' : k === 'ins' ? '보험료 기준' : `사업 설정(${bizOk(k) ? bizCfg(k).name : k})`;
  }
  if (kind === 'pp' && key.startsWith('pp|@img|')) return `강사 통장 사본 · 서명 「${(o && o.name) || ''}」`;
  if (kind === 'pp') return key.split('|')[1] === '@adm' ? '공용 강사 명단(활동 사업)' : `공용 강사 명단 「${(o && o.name) || ''}」`;
  if (kind === 'ht')
    return (
      '처리 현황 설정(' +
      ({ budget: '예산', period: '운영 기간', alias: '기안 이름', rowMove: '줄 옮김', payDays: '지출일' }[key.split('|')[1]] || key.split('|')[1]) +
      ')'
    );
  return key === 'tp|pay' ? '대량청구 양식' : '한글 양식';
}
const dbsNames = (list, n = 6) =>
  list
    .slice(0, n)
    .map(x => ' · ' + dbsLabel(x.key, x.obj))
    .join('\n') + (list.length > n ? `\n … 외 ${list.length - n}건` : '');

/* --- 비교: 서버의 표시(rev)와 이 PC의 내용(h)을 지난 동기화 기록(prev)과 견줌 --- */
// '@…' 단위(사업 설정표 · 보험료 기준 · 명단의 활동 사업)는 모든 직원이 읽고 관리자만 씀(19a)
// → 관리자가 아닌 PC도 견줄 때는 넣되(안 넣으면 「지운 자료」로 보고 받기를 되풀이함), 올리거나 지우지 않고 서버 내용만 받음
const dbsCfg = (key, obj) => String(dbsBiz(key, obj) || '')[0] === '@';
const dbsSees = (key, obj) => dbsCfg(key, obj) || dbCan(dbsBiz(key, obj));
const dbsTakeOnly = (key, obj) => dbsCfg(key, obj) && !(DB.me && DB.me.role === 'admin');
async function dbsPlan(loc, prev) {
  const P = { up: [], del: [], take: [], drop: [], clash: [], next: {}, rev: {} }, // rev = 지금 서버의 표시(올릴 때 견줌)
    need = [],
    seen = new Set();
  for (const r of await dbMeta('pay_store')) {
    seen.add(r.id);
    if (r.rev === DBS_SIG_REV) {
      const l = loc.get(r.id);
      if (l) P.next[r.id] = { h: l.h, rev: r.rev, key: l.key };
      continue;
    } // 서명 · 통장 사본: 서버에 있으면 그만(지우지도 받지도 않음)
    if (r.rev === 'sg') {
      // 예전 표시(사업 구분이 잘못 들어간 행) → 이 PC에 그림이 있으면 바른 사업 구분으로 다시 올림
      if (loc.get(r.id)) {
        P.rev[r.id] = r.rev;
        P.up.push(r.id);
      }
      continue;
    }
    P.rev[r.id] = r.rev;
    const l = loc.get(r.id),
      s = prev[r.id],
      rCh = !s || s.rev !== r.rev,
      lCh = !!l && (!s || s.h !== l.h),
      key = (l && l.key) || (s && s.key) || '';
    if (key && dbsTakeOnly(key, l && l.obj)) {
      if (!rCh && l && !lCh) P.next[r.id] = s;
      else need.push(r); // 서버 것이 바뀌었거나 이 PC 것이 다름 → 서버 내용을 받음
      continue;
    }
    if (!rCh && !l)
      P.del.push({ id: r.id, key: s.key || '', obj: null }); // 이 PC에서 지움
    else if (!rCh && !lCh) P.next[r.id] = s;
    else if (!rCh) P.up.push(r.id);
    else need.push(r); // 다른 PC에서 바뀜 → 내용을 받아서 판단
  }
  for (const [id, l] of loc) {
    if (seen.has(id) || dbsTakeOnly(l.key, l.obj)) continue; // 관리자만 쓰는 단위는 이 PC에서 올리지도 지우지도 않음
    prev[id] && !dbsIsSig(l.key) ? P.drop.push({ id, key: l.key, obj: l.obj }) : P.up.push(id);
  }
  for (const r of await dbRows(
    'pay_store',
    need.map(r => r.id)
  )) {
    let o;
    try {
      o = await dbDec(r.secret);
    } catch (e) {
      throw new Error('데이터베이스의 자료를 풀지 못했습니다 — 암호 문구가 다른 PC와 같은지 확인하세요');
    }
    const l = loc.get(r.id),
      s = prev[r.id],
      it = { id: r.id, key: o.k, obj: o.v, h: await dbsHash(o.v), rev: r.rev, by: r.updated_by || '' };
    if (l && l.h === it.h) P.next[r.id] = { h: it.h, rev: r.rev, key: o.k };
    else if (!l || (s && s.h === l.h) || dbsTakeOnly(o.k, o.v)) P.take.push(it);
    else P.clash.push(it); // 양쪽에서 바뀜(또는 처음 맞추는 PC인데 서로 다름) → 덮어쓰지 않고 물어봄
  }
  return P;
}
// 열람자: 올리거나 지우지 않고, 서버와 다른 것은 서버 내용으로
function dbsReadOnly(P) {
  if (dbWriter()) return P;
  P.take.push(...P.clash);
  P.back = P.del;
  P.clash = [];
  P.up = [];
  P.del = [];
  return P;
}
/* --- 확인 창: 처음 맞출 때 서로 다른 항목 · 다른 PC에서 지운 것 · 한꺼번에 많이 지우는 것 · 받을 자료 --- */
function dbsAsk(P, loc, auto) {
  // 같은 항목을 양쪽에서 고침: 하나씩 물어봄(어느 쪽을 골라도 다른 쪽 내용은 사라지므로)
  for (const it of P.clash) {
    const db = confirm(
      `${dbsLabel(it.key, it.obj)}\n이 PC와 다른 PC${it.by ? `(${it.by})` : ''}에서 함께 고쳐 내용이 서로 다릅니다.\n\n[확인] 다른 PC가 올린 내용을 받음 — 이 PC에서 고친 내용은 사라집니다\n[취소] 이 PC 내용을 올림 — 다른 PC가 올린 내용은 사라집니다`
    );
    if (db) {
      P.take.push(it);
      P.must = true; // 받기로 했으니 아래에서 다시 묻지 않음
    } else P.up.push(it.id);
  }
  if (
    P.drop.length &&
    !confirm(
      `다른 PC에서 지운 자료 ${P.drop.length}건이 있습니다.\n${dbsNames(P.drop)}\n\n[확인] 이 PC에서도 지움\n[취소] 이 PC 내용을 데이터베이스에 다시 올림`
    )
  ) {
    P.drop.forEach(it => P.up.push(it.id));
    P.drop = [];
  }
  if (
    P.del.length >= 5 &&
    !confirm(
      `이 PC에 없는 자료 ${P.del.length}건을 데이터베이스에서도 지웁니다(다른 PC에서도 지워집니다).\n\n[확인] 지움\n[취소] 지우지 않고 데이터베이스 내용을 이 PC로 다시 받음`
    )
  ) {
    P.back = P.del;
    P.del = [];
  }
  // 받을 자료: 반영하려면 화면을 다시 열어야 함 → 시작·연결·[지금 동기화]가 아니면 물어봄(취소하면 5분 뒤 다시)
  P.pend = P.take.length + P.drop.length;
  P.apply = !!P.pend && dbsReloads() < 3;
  if (P.apply && !auto && !P.must) {
    if (Date.now() < DBS.askAt) P.apply = false;
    else if (
      !confirm(
        `다른 PC에서 바뀐 자료 ${P.pend}건이 있습니다.\n${dbsNames([...P.take, ...P.drop])}\n\n지금 받아서 화면을 다시 열까요?\n(취소하면 나중에 [지금 동기화]로 받을 수 있습니다)`
      )
    ) {
      DBS.askAt = Date.now() + 300000;
      P.apply = false;
    }
  }
  return P;
}
/* --- 받은 것을 이 PC의 저장 자료에 반영 (list = [{key, obj 또는 null(지움)}]) --- */
async function dbsApply(list) {
  const get = k => idb.get(k).catch(() => null),
    ws = (await get('workSets')) || { cur: '', curBy: {}, list: [] },
    dr = (await get('drafts')) || { cur: '', list: [] },
    H = (await get('payHist')) || {},
    hw = { ...((await get('hwpOutTpl')) || {}) },
    touched = new Set(),
    bufs = [];
  let bzList = null,
    pool = null,
    pimg = null,
    ov = null,
    insStd = null;
  let pt;
  H.groups = H.groups || {};
  const grp = gk => {
    const [b, part, ym] = gk.split('|');
    return (H.groups[gk] = H.groups[gk] || { biz: b, part, ym, files: [], specs: {} });
  };
  const setOrDel = (g, f, k, v) => {
    if (v == null) {
      if (g[f]) delete g[f][k];
    } else (g[f] = g[f] || {})[k] = v;
  };
  for (const { key, obj } of list) {
    const kind = key.split('|')[0],
      id = key.slice(3),
      v = obj == null ? null : dbsUnpack(obj);
    touched.add(kind[0] === 'h' ? 'h' : kind === 'tp' ? key : kind);
    if (kind === 'ws') {
      const i = ws.list.findIndex(x => x.id === id);
      if (v && i >= 0 && ws.list[i].work && ws.list[i].work.ym) v.work.ym = ws.list[i].work.ym;
      if (!v) i >= 0 && ws.list.splice(i, 1);
      else if (i >= 0) ws.list[i] = v;
      else ws.list.push(v);
      if (!v && ws.cur === id) ws.cur = '';
    } else if (kind === 'dr') {
      const i = dr.list.findIndex(x => x.id === id);
      if (!v) {
        if (i >= 0) dr.list.splice(i, 1);
        if (dr.cur === id) dr.cur = '';
        bufs.push([id, null]);
      } else {
        const { buf, ...d } = v;
        if (i >= 0) dr.list[i] = d;
        else dr.list.push(d);
        bufs.push([id, buf]);
      }
    } else if (kind === 'ht') {
      const [, name, b] = key.split('|');
      if (b === undefined) {
        if (v == null) delete H[name];
        else H[name] = v;
      } else setOrDel(H, name, b, v);
    } else if (kind === 'hg') {
      const g = grp(dbsGk(key)),
        keep = { specs: g.specs, done: g.done, noIns: g.noIns, term: g.term };
      Object.keys(g).forEach(k => delete g[k]);
      Object.assign(g, v || { ...keep, files: [] }, keep);
      if (!v) Object.assign(g, { biz: dbsGk(key).split('|')[0], part: dbsGk(key).split('|')[1], ym: dbsGk(key).split('|')[2] });
    } else if (kind === 'hs') {
      const g = grp(dbsGk(key)),
        gian = dbsGian(key);
      ['spec', 'done', 'noIns', 'term'].forEach(f => setOrDel(g, f === 'spec' ? 'specs' : f, gian, v ? v[f] : null));
    } else if (key.startsWith('pp|@img|')) {
      pimg = pimg || { ...((await get('poolImg')) || {}) };
      if (v) pimg[key.slice(8)] = v;
      else delete pimg[key.slice(8)];
    } else if (kind === 'pp') {
      pool = pool || { ...((await get('tutorPool')) || {}) };
      if (v) pool[id] = v;
      else delete pool[id];
    } else if (kind === 'bz') {
      const k = key.split('|')[1];
      if (k === 'list') {
        if (v) bzList = v;
      } else if (k === 'ins') {
        if (v) insStd = v;
      } else {
        ov = ov || { ...((await get('bizOv')) || {}) };
        if (v) ov[k] = v;
        else delete ov[k];
      }
    } else if (key === 'tp|pay') pt = v;
    else if (kind === 'tp') {
      if (v) hw[key.slice(6)] = v;
      else delete hw[key.slice(6)];
    }
  }
  // 받은 수기 기안이 있으면 이 PC의 빈 기본 기안은 치움, 지금 기안의 내용은 workData에도
  if (touched.has('ws')) {
    if (ws.list.some(x => dbsWorkHas(x.work))) ws.list = ws.list.filter(x => dbsWorkHas(x.work) || x.name !== '수기 입력');
    if (!ws.list.some(x => x.id === ws.cur)) ws.cur = '';
    Object.keys(ws.curBy || {}).forEach(b => {
      if (!ws.list.some(x => x.id === ws.curBy[b])) delete ws.curBy[b];
    });
    const cur = ws.list.find(x => x.id === ws.cur);
    await idb.set('workSets', ws, true);
    if (cur) await idb.set('workData', cur.work, true);
  }
  if (touched.has('dr')) {
    for (const [id, buf] of bufs) await (buf ? idb.set('dbuf:' + id, buf, true) : idb.del('dbuf:' + id, true));
    await idb.set('drafts', dr, true);
  }
  if (touched.has('h')) {
    // 파일 기록도 명세도 남지 않은 달은 치움
    const some = o => o && Object.keys(o).length;
    Object.entries(H.groups).forEach(([gk, g]) => {
      if (!(g.files || []).length && !some(g.specs) && !some(g.done) && !some(g.noIns) && !some(g.term) && !g.spec) delete H.groups[gk];
    });
    await idb.set('payHist', H, true);
  }
  if (pool) {
    await idb.set('tutorPool', pool, true);
    POOL.data = pool;
  }
  if (pimg) {
    await idb.set('poolImg', pimg, true);
    PIMG.data = pimg;
  }
  if (bzList) {
    await idb.set('bizList', bzList, true);
    bizSetList(bzList, false);
  }
  if (ov) {
    await idb.set('bizOv', ov, true);
    bizSetOvAll(ov, false);
  }
  if (insStd) {
    await idb.set('insStd', insStd, true);
    insStdSet(insStd, false);
  }
  if (touched.has('tp|pay')) await (pt ? idb.set('payTemplate', pt, true) : idb.del('payTemplate', true));
  if ([...touched].some(k => /^tp\|hw/.test(k))) await idb.set('hwpOutTpl', hw, true);
}
/* --- 올리기: 새 단위는 넣고, 있던 단위는 서버 표시(rev)가 내가 본 그대로일 때만 바꿈. 돌려주는 값 = {n: 올린 수, lost: 다른 PC가 먼저 바꿔 못 올린 수} --- */
async function dbsPush(P, loc, next, now, by, big) {
  const fresh = [],
    out = { n: 0, lost: 0 },
    done = (r, l) => {
      next[r.id] = { h: l.h, rev: r.rev, key: l.key };
      out.n++;
    };
  for (const id of P.up) {
    const l = loc.get(id),
      row = {
        id,
        rev: dbsIsSig(l.key) ? DBS_SIG_REV : dbsRev(),
        biz: dbsBiz(l.key, l.obj),
        secret: await dbEnc({ k: l.key, v: l.obj }),
        updated_at: now,
        updated_by: by
      };
    if (row.secret.length > DBS.max) big.push(l);
    else if (!(id in P.rev)) fresh.push(row);
    else if (await dbUpdateIf('pay_store', row, P.rev[id])) done(row, l);
    else out.lost++;
  }
  const ok = new Set(await dbInsertNew('pay_store', fresh));
  fresh.forEach(r => (ok.has(r.id) || r.rev === DBS_SIG_REV ? done(r, loc.get(r.id)) : out.lost++)); // 서명은 다른 PC가 먼저 넣었어도 같은 내용
  return out;
}
/* --- 동기화 한 번: S = 지난 동기화 기록(dbSynced), auto = 받을 자료를 묻지 않고 반영 --- */
async function dbsSync(S, now, by, auto) {
  const loc = new Map(); // 행 id → {key, obj, h}
  for (const [key, obj] of await dbsLocal()) if (dbsSees(key, obj)) loc.set(await dbsId(key), { key, obj, h: await dbsHash(obj) });
  const prev = S.store || {},
    P = dbsAsk(dbsReadOnly(await dbsPlan(loc, prev)), loc, auto),
    next = P.next,
    big = [];
  // 지우지 않기로 한 것은 다시 받음
  if (P.back && P.back.length) {
    for (const r of await dbRows(
      'pay_store',
      P.back.map(x => x.id)
    )) {
      const o = await dbDec(r.secret);
      P.take.push({ id: r.id, key: o.k, obj: o.v, h: await dbsHash(o.v), rev: r.rev });
    }
    P.apply = true;
  }
  const sent = await dbsPush(P, loc, next, now, by, big);
  await dbDelete(
    'pay_store',
    P.del.map(x => x.id)
  );
  const res = { next, sent: sent.n + P.del.length, got: 0, wait: 0, reload: false, big, again: sent.lost > 0 };
  if (P.apply) {
    await dbsSigFill(
      P.take.filter(it => it.key.slice(0, 3) === 'ws|'),
      loc
    );
    idb.frozen = true; // 화면의 예전 내용이 받은 자료를 덮어쓰지 않게(화면을 다시 열 때까지)
    await dbsApply([...P.take, ...P.drop.map(x => ({ key: x.key, obj: null }))]);
    P.take.forEach(it => (next[it.id] = { h: it.h, rev: it.rev, key: it.key }));
    res.got = P.take.length + P.drop.length;
    res.reload = true;
  } else {
    // 받지 않고 미룬 것: 기록을 그대로 둬서 다음에 다시 받을 자료로 잡히게
    [...P.take, ...P.drop].forEach(it => {
      if (prev[it.id]) next[it.id] = prev[it.id];
    });
    res.wait = P.pend;
  }
  return res;
}
// 받은 자료를 반영한 뒤 화면 다시 열기. 되풀이해서 열리는 일이 없게 1분 안에 3번까지만 — 넘으면 받기를 미룸(dbsAsk)
function dbsReloads(add) {
  let a = [];
  try {
    a = JSON.parse(sessionStorage.getItem('dbsReload') || '[]').filter(t => Date.now() - t < 60000);
    if (add) sessionStorage.setItem('dbsReload', JSON.stringify([...a, Date.now()]));
  } catch (e) {}
  return a.length;
}
function dbsReload() {
  dbsReloads(true);
  setTimeout(() => DBS.reload(), 900);
}
// 창으로 돌아오면 다른 PC에서 바뀐 것이 있는지 확인(1분에 한 번까지)
addEventListener('focus', () => {
  if (dbOn() && !DB.busy && Date.now() - (DB.at || 0) > 60000) dbSync();
});
