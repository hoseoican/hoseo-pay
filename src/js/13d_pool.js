/* =====================================================================
   공용 강사 명단(예전 「전체 명부」를 합침): 모든 사업의 강사를 한 사람 한 줄로
   - 저장: IndexedDB 'tutorPool' = { '사업|사람키': 조각, '@edit|사람키': 명단에서 고친 값, '@adm|사람키': 활동 사업 더하기 · 빼기 }
     조각 = { key, name, f: {jumin, org, tel, bank, acct, addr}, at } — 그 사업의 수기 기안 명부에서 만듦(poolRefresh)
   - 동기화(19b): 항목마다 'pp|…' 단위. 사업 조각 · 고친 값은 공용(biz ''), 활동 사업(@adm)은 관리자만 씀('@cfg')
   - 값 = 가장 최근(at)에 바뀐 값. 활동 사업 = 명부에 있는 사업 + 관리자가 더한 사업 − 뺀 사업
   - 보기: 기본 「내 사업 강사」(접근할 수 있는 사업에서 활동), [전체], 사업별 거르기
   - 명단에서 고치면 이 PC의 기안 명부에 함께 반영. 다른 사업 담당자 PC에는 「명단에서 고친 정보 반영」 단추
   ===================================================================== */
const POOL = { data: {}, view: lsGet('poolView', 'mine') === 'all' ? 'all' : 'mine', fb: '', timer: 0 };
const poolMe = () => {
  try {
    return DB.me || null;
  } catch (e) {
    return null; // 19c를 읽기 전
  }
};
const poolCan = b => !poolMe() || dbCan(b);
const poolEditOk = () => !poolMe() || poolMe().role !== 'viewer';
const poolAdmOk = () => !poolMe() || poolMe().role === 'admin';
const poolSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const poolLocalWs = () => (typeof wsReady !== 'undefined' && wsReady ? wsets.list.filter(w => poolCan(w.biz || 'nb')) : []);
const poolBizName = b => (bizOk(b) ? bizCfg(b).name : b);
function poolSet(D) {
  POOL.data = D;
  return idb.set('tutorPool', D).catch(e => console.error(e));
}
// 이 PC 수기 기안 명부 → 사업 조각. 그 사업 기안(명부 있음)이 이 PC에 없으면 남이 올린 조각을 건드리지 않음
function poolRefresh() {
  if (typeof wsReady === 'undefined' || !wsReady) return;
  const D = { ...POOL.data },
    now = Date.now();
  BIZ.forEach(({ key: b }) => {
    if (!poolCan(b)) return;
    const list = wsets.list.filter(
      w => (w.biz || 'nb') === b && (((w.id === wsets.cur ? work : w.work) || {}).roster || []).some(r => hasName(r.name))
    );
    if (!list.length) return;
    const seen = new Set();
    rosAgg(list).forEach(p => {
      const k = b + '|' + p.key,
        old = D[k],
        f = {};
      ROS_F.forEach(([x]) => (f[x] = p.best[x] || ''));
      seen.add(k);
      if (!old || old.name !== p.name || !poolSame(old.f, f)) D[k] = { key: p.key, name: p.name, f, at: now };
    });
    Object.keys(D).forEach(k => {
      if (k.startsWith(b + '|') && !seen.has(k)) delete D[k];
    });
  });
  if (!poolSame(D, POOL.data)) poolSet(D);
}
function poolRefreshSoon() {
  clearTimeout(POOL.timer);
  POOL.timer = setTimeout(poolRefresh, 1200);
}
// 한 사람 한 줄: 조각 · 고친 값 · 활동 사업 + 이 PC 명부 줄(고칠 때 함께 바꿈)
function poolPeople() {
  const m = new Map(),
    get = k => {
      if (!m.has(k)) m.set(k, { key: k, name: '', sl: [], edit: null, adm: null, refs: [] });
      return m.get(k);
    };
  Object.entries(POOL.data).forEach(([k, v]) => {
    const i = k.indexOf('|'),
      s = k.slice(0, i),
      p = get(k.slice(i + 1));
    if (s === '@adm') p.adm = v;
    else {
      if (s === '@edit') p.edit = v;
      else p.sl.push({ ...v, b: s.startsWith('imp:') ? s.slice(4) : s }); // imp:사업 = 인력 명단에서 불러온 조각(13f)
      p.name = p.name || v.name || '';
    }
  });
  rosAgg(poolLocalWs()).forEach(q => {
    const p = get(q.key);
    p.name = p.name || q.name;
    p.refs.push(...q.refs);
  });
  // 개인식별번호 없는 줄 → 같은 이름의 번호 있는 사람이 한 명뿐이면 그 사람에 붙임
  [...m.values()]
    .filter(p => p.key[0] === 'n')
    .forEach(p => {
      const hit = [...m.values()].filter(x => x.key[0] === 'j' && x.name === p.name);
      if (hit.length !== 1) return;
      const t = hit[0];
      t.sl.push(...p.sl);
      t.refs.push(...p.refs);
      if (p.edit && (!t.edit || p.edit.at > t.edit.at)) t.edit = p.edit;
      if (p.adm)
        t.adm = {
          add: [...new Set([...((t.adm || {}).add || []), ...(p.adm.add || [])])],
          del: [...new Set([...((t.adm || {}).del || []), ...(p.adm.del || [])])]
        };
      m.delete(p.key);
    });
  const order = BIZ.map(x => x.key);
  const out = [...m.values()].filter(p => hasName(p.name));
  out.forEach(p => {
    const src = [...p.sl, ...(p.edit ? [p.edit] : [])].sort((a, b) => (b.at || 0) - (a.at || 0));
    p.best = {};
    p.vals = {};
    p.diff = [];
    ROS_F.forEach(([f]) => {
      const vs = new Set(p.sl.map(s => exactName((s.f || {})[f])).filter(Boolean));
      p.refs.forEach(({ r }) => exactName(r[f]) && vs.add(exactName(r[f])));
      const hit = src.find(s => s.f && exactName(s.f[f]));
      p.best[f] = hit ? exactName(hit.f[f]) : [...vs][0] || '';
      if (p.best[f]) vs.add(p.best[f]);
      p.vals[f] = [...vs];
      if (vs.size > 1) p.diff.push(f);
    });
    p.auto = new Set([...p.sl.map(s => s.b), ...p.refs.map(x => x.w.biz || 'nb')]);
    const add = (p.adm && p.adm.add) || [],
      del = (p.adm && p.adm.del) || [];
    p.biz = order.filter(b => (p.auto.has(b) || add.includes(b)) && !del.includes(b));
    p.gians = [...new Set(p.refs.map(x => x.w.name))];
    p.blank = ['jumin', 'tel', 'bank', 'acct'].filter(f => !p.best[f]);
    // 다른 PC에서 명단으로 고친 값이 이 PC 명부보다 새로우면 반영할 줄
    const sAt = b => (p.sl.find(s => s.b === b) || {}).at || 0;
    p.pend = p.edit
      ? p.refs.filter(
          ({ w, r }) => p.edit.at > sAt(w.biz || 'nb') && ROS_F.some(([f]) => exactName(p.edit.f[f]) && exactName(r[f]) !== exactName(p.edit.f[f]))
        )
      : [];
  });
  return out.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}
const poolMine = p => !poolMe() || p.biz.some(poolCan);
function poolHtml() {
  const all = poolPeople(),
    mask = $('eSec').checked,
    q = ROS.q.trim(),
    mine = all.filter(poolMine),
    base = POOL.view === 'all' ? all : mine,
    bizUsed = BIZ.filter(x => all.some(p => p.biz.includes(x.key)));
  if (POOL.fb && !bizUsed.some(x => x.key === POOL.fb)) POOL.fb = '';
  const list = base.filter(
    p => (!POOL.fb || p.biz.includes(POOL.fb)) && (!q || p.name.includes(q) || (p.best.org || '').includes(q) || p.gians.some(g => g.includes(q)))
  );
  const nBlank = base.filter(p => p.blank.length).length,
    nDiff = base.filter(p => p.diff.length).length,
    pend = all.filter(p => p.pend.length);
  docWatch(); // 강사서류에 새 자료가 있는지(13i)
  const mAcct = v => (mask && v ? v.replace(/\d(?=[\d-]{4})/g, '*') : v);
  const none = '<span class="ra-b">없음</span>';
  const tag = b => `<span class="ra-g pl-t${poolCan(b) ? '' : ' x'}">${esc(poolBizName(b))}</span>`;
  const row = p => {
    const stt = p.diff.length
      ? `<span class="ra-w">${p.diff.map(f => ROS_F.find(x => x[0] === f)[1]).join('·')} 다름</span>`
      : p.blank.length
        ? `<span class="ra-b">빈칸 ${p.blank.length}</span>`
        : '<span class="ra-ok">완료</span>';
    return `<tr class="${p.key === ROS.sel ? 'on' : ''}${p.diff.length ? ' diff' : ''}" data-rall="${eAttr(p.key)}" tabindex="0"><td><b>${esc(p.name)}</b></td><td>${p.best.jumin ? esc(showJumin(p.best.jumin.replace(/\D/g, ''), mask)) : none}</td><td>${esc(p.best.org) || none}</td><td>${esc(p.best.tel) || none}</td><td>${p.best.bank || p.best.acct ? esc(`${p.best.bank} ${mAcct(p.best.acct)}`) : none}</td><td class="ra-ad" title="${eAttr(p.best.addr || '')}">${esc(p.best.addr) || none}</td><td title="${eAttr(p.gians.join(', '))}">${p.biz.map(tag).join(' ') || none}</td><td>${stt}</td></tr>`;
  };
  return `<div class="ra-top pl-top">
    <div class="ra-seg pl-seg" role="group" aria-label="보기"><button type="button" data-pv="mine" aria-pressed="${POOL.view !== 'all'}" class="${POOL.view !== 'all' ? 'on' : ''}">내 사업 강사 ${mine.length}</button><button type="button" data-pv="all" aria-pressed="${POOL.view === 'all'}" class="${POOL.view === 'all' ? 'on' : ''}">전체 ${all.length}</button></div>
    <div class="pl-fb" role="group" aria-label="사업 거르기">${bizUsed.map(x => `<button type="button" class="pl-c${POOL.fb === x.key ? ' on' : ''}" data-pfb="${eAttr(x.key)}" aria-pressed="${POOL.fb === x.key}">${esc(x.name)}</button>`).join('')}</div>
    ${poolEditOk() ? '<button type="button" class="ghost pl-imp" data-act="poolImp" title="운영관리 인력 명단 엑셀(.xlsx · .csv)을 넣어 강사를 한꺼번에 추가">인력 명단 불러오기</button><input type="file" id="poolImpFile" accept=".xlsx,.xls,.csv" hidden><button type="button" class="ghost pl-imp2" data-act="docOpen" title="강사서류에 등록된 개인식별번호 · 계좌 · 통장 사본 · 서명을 명단의 빈칸에 채움">강사서류에서 불러오기<b class="dc-n" id="dcNew" role="status"></b></button>' : ''}
    <input type="search" id="raQ" placeholder="이름·소속·기안 찾기" aria-label="이름·소속·기안 찾기" value="${eAttr(ROS.q)}" autocomplete="off"></div>
    <div class="pl-sum"><span class="st-src">${list.length}명 · 빈칸 있음 ${nBlank} · 정보 다름 ${nDiff}</span>${pend.length && poolEditOk() ? `<button type="button" class="ghost" data-act="poolPend">명단에서 고친 정보 반영 (${pend.length}명)</button>` : ''}</div>
    ${poolEdHtml(all.find(p => p.key === ROS.sel))}<div class="escroll"><table class="data ra-t"><thead><tr><th>이름</th><th>개인식별번호</th><th>소속</th><th>연락처</th><th>은행·계좌</th><th>주소</th><th>활동 사업</th><th>상태</th></tr></thead><tbody>${list.map(row).join('') || `<tr><td colspan="8">${all.length ? '조건에 맞는 강사가 없습니다' : '강사가 없습니다 — 수기 입력 기안의 강사 명부에 강사를 넣으면 여기에 모입니다'}</td></tr>`}</tbody></table></div>`;
}
function poolEdHtml(sp) {
  if (!sp) return '';
  const ro = !poolEditOk(),
    hasImg = f => sp.refs.some(x => x.r[f]) || !!poolImgP(sp, f);
  const fld = ([f, l]) => {
    const opts = sp.vals[f] || [];
    return `<label>${l}${opts.length > 1 && !ro ? ` <select data-rpick="${f}" aria-label="${l} 값 고르기">${opts.map(v => `<option${v === sp.best[f] ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>` : ''}<input data-rf="${f}" value="${eAttr(sp.best[f])}"${f === 'addr' ? ' class="ra-addr"' : ''} autocomplete="off"${ro ? ' readonly' : ''}></label>`;
  };
  const bz = poolAdmOk()
    ? `<fieldset class="pl-bz"><legend>활동 사업</legend>${BIZ.map(x => `<label><input type="checkbox" data-pb="${eAttr(x.key)}"${sp.biz.includes(x.key) ? ' checked' : ''}>${esc(x.name)}${sp.biz.includes(x.key) && !sp.auto.has(x.key) ? ' <small>(직접 더함)</small>' : ''}</label>`).join('')}</fieldset>`
    : `<div class="pl-bz"><b>활동 사업</b> ${sp.biz.map(b => `<span class="ra-g">${esc(poolBizName(b))}</span>`).join(' ') || '없음'} <small>관리자만 바꿀 수 있습니다</small></div>`;
  const where = sp.gians.length
    ? `저장하면 이 PC의 기안 ${sp.gians.length}곳(${esc(sp.gians.join(', '))}) 명부에 함께 반영`
    : '이 PC에는 이 강사가 든 기안이 없습니다 — 명단 값만 바뀌고, 그 사업 담당자 화면에 반영 안내가 뜹니다';
  return `<div class="ra-ed"><div class="ra-eh"><b>${esc(sp.name)} ${ro ? '정보' : '고치기'}</b><span class="st-src">${ro ? '열람 전용 계정입니다' : where}</span><span style="flex:1"></span>${ro && !hasImg('bk') ? '' : `<button type="button" class="ghost" data-act="bkPool">통장 사본 ${hasImg('bk') ? '보기' : '넣기'}</button>`}${ro ? '' : `<button type="button" class="ghost" data-act="sigPool">서명 ${hasImg('sig') ? '보기' : '넣기'}</button>`}<button type="button" class="ghost" data-rclose="1">닫기</button>${ro ? '' : '<button type="button" data-rsave="1">저장</button>'}</div>
    <div class="ra-ef">${ROS_F.map(fld).join('')}</div>${bz}${sp.diff.length && !ro ? '<div class="st-src" style="margin-top:6px">값이 다른 칸은 목록에서 맞는 값을 고르면 입력 칸에 들어갑니다.</div>' : ''}</div>`;
}
// 개인식별번호를 넣거나 고쳐 사람키가 바뀜: 활동 사업 · 불러온 조각 · 그림을 새 키로(고친 값 @edit은 부른 쪽이 새로 씀)
function poolRekey(D, from, to) {
  if (from === to) return;
  Object.keys(D).forEach(k => {
    const s = k.slice(0, k.indexOf('|'));
    if (k.slice(s.length + 1) !== from) return;
    if (s === '@adm') D[s + '|' + to] = D[k];
    else if (s.startsWith('imp:')) D[s + '|' + to] = { ...D[k], key: to };
    else if (s !== '@edit') return; // 사업 조각은 그 사업 PC의 명부에서 다시 만들어짐(poolRefresh)
    delete D[k];
  });
  poolImgMove(from, to);
}
// 저장: 확인 → 이 PC 명부에 반영 + 고친 값(@edit) · 활동 사업(@adm) 기록 → 동기화
function poolSave() {
  const p = poolPeople().find(x => x.key === ROS.sel);
  if (!p || !poolEditOk()) return;
  const v = {};
  document.querySelectorAll('#paper input[data-rf]').forEach(i => (v[i.dataset.rf] = exactName(i.value)));
  const ch = ROS_F.filter(([f]) => (v[f] || '') !== (p.best[f] || '') || p.diff.includes(f));
  let adm = null;
  const box = [...document.querySelectorAll('#paper input[data-pb]')];
  if (poolAdmOk() && box.length) {
    const on = box.filter(i => i.checked).map(i => i.dataset.pb);
    if (!poolSame(on, p.biz)) adm = { add: on.filter(b => !p.auto.has(b)), del: [...p.auto].filter(b => !on.includes(b)) };
  }
  if (!ch.length && !adm) {
    showMsg('바뀐 내용이 없습니다.');
    return;
  }
  const lines = [];
  if (ch.length)
    lines.push(
      `${ch.map(x => x[1]).join('·')} → ` +
        (p.gians.length
          ? `이 PC의 기안 ${p.gians.length}곳(${p.gians.join(', ')}) 명부에 함께 반영`
          : '명단 값만 바뀜(이 PC에 이 강사가 든 기안 없음)')
    );
  if (adm)
    lines.push(
      `활동 사업 → ${
        BIZ.filter(x => box.some(i => i.checked && i.dataset.pb === x.key))
          .map(x => x.name)
          .join(', ') || '없음'
      }`
    );
  if (!confirm(`${p.name} 강사 정보를 저장할까요?\n\n${lines.join('\n')}`)) return;
  const btn = document.querySelector('#paper [data-rsave]');
  if (btn) busyBtn(btn);
  const D = { ...POOL.data },
    at = Date.now(),
    nk = ch.length && (jkey(v.jumin).length === 13 || p.key[0] === 'j') ? rosKey({ jumin: v.jumin, name: p.name }) : p.key;
  poolRekey(D, p.key, nk);
  if (ch.length) {
    const f = {};
    ROS_F.forEach(([x]) => (f[x] = v[x] || ''));
    D['@edit|' + nk] = { key: nk, name: p.name, f, at };
    p.refs.forEach(({ r }) => ch.forEach(([x]) => (r[x] = v[x] || '')));
  }
  if (adm) D['@adm|' + nk] = { ...adm, at };
  POOL.data = D;
  ROS.sel = nk;
  if (ch.length && p.refs.length) {
    saveWork();
    wsetsPersist();
    poolRefresh(); // 이 PC 사업 조각도 바로 새 값으로(그래야 「다름」이 바로 풀림)
  }
  if (poolSame(D, POOL.data)) poolSet(D);
  setTimeout(() => {
    render();
    showMsg(`${p.name} 강사 정보를 저장했습니다` + (p.gians.length && ch.length ? ` · 기안 ${p.gians.length}곳에 반영` : ''));
  }, 250);
}
// 다른 PC에서 명단으로 고친 값을 이 PC 명부에 반영(확인 창)
function poolApplyPend(btn) {
  const P = poolPeople().filter(p => p.pend.length);
  if (!P.length) return;
  if (
    !confirm(
      `다른 PC에서 공용 강사 명단으로 고친 정보 ${P.length}명을 이 PC의 기안 명부에 반영할까요?\n\n` +
        P.slice(0, 8)
          .map(p => `· ${p.name}: 기안 ${[...new Set(p.pend.map(x => x.w.name))].join(', ')}`)
          .join('\n') +
        (P.length > 8 ? `\n· 외 ${P.length - 8}명` : '')
    )
  )
    return;
  busyBtn(btn, '반영 중…');
  P.forEach(p =>
    p.pend.forEach(({ r }) =>
      ROS_F.forEach(([f]) => {
        if (exactName(p.edit.f[f])) r[f] = p.edit.f[f];
      })
    )
  );
  saveWork();
  wsetsPersist();
  poolRefresh();
  setTimeout(() => {
    render();
    showMsg(`공용 강사 명단의 고친 정보 ${P.length}명을 반영했습니다`);
  }, 250);
}
onPaper('click', '[data-pv],[data-pfb],[data-act="poolPend"]', 'edit', t => {
  if (t.dataset.act === 'poolPend') return poolApplyPend(t);
  if (t.dataset.pv) {
    POOL.view = t.dataset.pv;
    lsSet('poolView', POOL.view);
  } else POOL.fb = POOL.fb === t.dataset.pfb ? '' : t.dataset.pfb;
  render();
});
// 키보드: 목록 줄에서 Enter · Space = 누르기
$('paper').addEventListener('keydown', e => {
  const tr = e.target.closest && e.target.closest('tr[data-rall]');
  if (tr && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    tr.click();
  }
});
idb
  .get('tutorPool')
  .then(v => {
    POOL.data = v && typeof v === 'object' ? v : {};
    poolRefreshSoon();
  })
  .catch(() => {});
