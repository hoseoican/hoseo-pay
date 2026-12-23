/* =====================================================================
   공용 강사 명단 › 강사서류에서 불러오기: 강사서류(공유드라이브)에 등록된 개인식별번호 · 연락처 · 주소 · 계좌 · 통장 사본 · 서명을 명단으로
   순서: 통신(docCall) → 받은 자료 추리기(docPull) → 명단과 짝짓기(docPlan) → 확인 창(docDlg · docDraw) → 저장(docApply) / 새 자료 알림(docWatch)
   - 강사서류 서버(앱스 스크립트): ping · sync(바뀐 강사만, since) · fget(그림 하나). 읽기만 함
   - 접근 코드: 잠긴 비밀 값 'docsCode'(07a). 잠그지 않은 PC에서는 이 창을 닫을 때까지만 기억. 서버 주소는 강사서류의 config.js에서 읽음
   - 'docsLink' = { rev, names, people, seen }: 명단에 있는 이름의 강사만, 쓰는 칸만 남김(백업 · 동기화에서 뺌)
   - 같은 사람: 개인식별번호 → 이름 + 연락처 뒤 4자리. 이름만 같으면 사람이 고른 뒤에만
   - 빈칸만 채움. 계좌가 다르거나 서류의 그림이 새로 바뀌었으면 고르기(기본 = 명단 것 그대로)
   - 저장: 채운 칸 = '@edit' + 이 PC 명부 줄의 빈칸 / 그림 = 명단의 그림(13h). 그림을 모두 받은 뒤 한 번에 저장
   ===================================================================== */
const DC = {
  cfg: 'https://hoseoican.github.io/hoseo_ops/config.js',
  url: '',
  code: '',
  link: null,
  busy: null,
  at: 0,
  every: 600000,
  rows: [],
  tab: 'all',
  opt: { info: true, bk: true, sig: true },
  img: new Map(),
  wait: [],
  run: 0,
  stop: false,
  io: null
};
const docCode = () => (LK.wrapped ? lkSecGet('docsCode') : DC.code);
const docCodePut = v => {
  DC.code = v;
  return LK.wrapped ? lkSecPut('docsCode', v) : null;
};

/* --- 통신 --- */
async function docUrl() {
  if (DC.url) return DC.url;
  let t = '';
  try {
    t = await (await fetch(DC.cfg, { cache: 'no-store' })).text();
  } catch (e) {}
  const m = t.match(/DOCS_API\s*=\s*['"](https:\/\/script\.google\.com\/[^'"]+)['"]/);
  if (!m) throw new Error('강사서류 주소를 읽지 못했습니다. 인터넷 연결을 확인한 뒤 다시 눌러 주세요');
  return (DC.url = m[1]);
}
async function docCall(action, extra) {
  const url = await docUrl();
  let j;
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ code: docCode(), action, ...extra }),
      signal: AbortSignal.timeout(90000)
    });
    j = await r.json();
  } catch (e) {
    throw new Error('강사서류에 연결하지 못했습니다. 잠시 뒤 다시 눌러 주세요');
  }
  if (!j || !j.ok) throw Object.assign(new Error((j && j.message) || '강사서류에서 자료를 받지 못했습니다'), { code: j && j.error });
  return j;
}

/* --- 받은 자료 추리기: 쓰는 칸만 --- */
function docMin(x) {
  const d = x.data,
    g = d.imgs || {},
    j = d.noRrn ? '' : jkey(d.rrn),
    pic = v => (v && v._fid ? { fid: String(v._fid), ext: String(v.ext || 'jpg').toLowerCase() } : null),
    s = v => exactName(v);
  return {
    id: x.id,
    rev: +x.rev || 0,
    up: +new Date(x.updated || 0) || 0,
    name: s(d.name),
    role: s(d.role),
    jumin: j.length === 13 ? fmtJumin(j) : '',
    tel: s(d.phone),
    addr: s(d.address),
    bank: s(d.bankName),
    acct: s(d.acctNo),
    holder: s(d.acctHolder),
    bk: pic(g.bank),
    sig: pic(g.sign),
    agree: !!(d.signAgree && d.signAgree.at)
  };
}
const docNm = v => sameName(dn(v));
async function docLinkLoad() {
  const v = await idb.get('docsLink').catch(() => null);
  return (DC.link = { rev: 0, names: [], people: {}, seen: {}, ...(v || {}) });
}
const docLinkSave = () => idb.set('docsLink', DC.link).catch(e => console.error(e));
// 바뀐 강사만 받음. 명단에 새 이름이 생겼으면 전체를 다시 받음(그 이름은 전에 버렸을 수 있음)
function docPull() {
  if (!DC.busy)
    DC.busy = (async () => {
      const L = DC.link || (await docLinkLoad()),
        names = [...new Set(poolPeople().map(p => docNm(p.name)))].sort(),
        want = new Set(names);
      let full = !L.rev || names.some(n => !L.names.includes(n)),
        r = await docCall('sync', { since: full ? 0 : L.rev });
      if (!full && (+r.rev || 0) < L.rev) {
        full = true; // 강사서류 자료를 되돌린 경우
        r = await docCall('sync', { since: 0 });
      }
      const people = full ? {} : { ...L.people };
      (r.people || []).forEach(x => {
        delete people[x.id];
        if (x.deleted || !x.data) return;
        const m = docMin(x);
        if (want.has(docNm(m.name))) people[x.id] = m;
      });
      DC.link = { ...L, rev: +r.rev || 0, names, people };
      DC.at = Date.now();
      await docLinkSave();
    })().finally(() => (DC.busy = null));
  return DC.busy;
}

/* --- 명단과 짝짓기 --- */
// 같은 개인식별번호로 두 번 등록된 강사(주강사 · 보조강사 따로 등)는 하나로: 최근 것부터 값이 있는 칸
function docMerged() {
  const m = new Map();
  Object.values(DC.link.people)
    .sort((a, b) => b.up - a.up || b.rev - a.rev)
    .forEach(d => {
      const k = d.jumin ? 'j' + jkey(d.jumin) : 'i' + d.id,
        o = m.get(k);
      if (!o) return m.set(k, { ...d, ids: [d.id] });
      o.ids.push(d.id);
      o.rev = Math.max(o.rev, d.rev);
      if (!o.acct && d.acct) Object.assign(o, { bank: d.bank, acct: d.acct, holder: d.holder });
      ['tel', 'addr', 'bk', 'sig'].forEach(f => (o[f] = o[f] || d[f]));
      o.agree = o.agree || d.agree;
    });
  return [...m.values()];
}
const docSeen = d => d.ids.every(id => (DC.link.seen[id] || 0) >= DC.link.people[id].rev);
// 그 강사에게 무엇을 할지. d = 강사서류의 사람(없으면 null)
function docState(r) {
  const { p, d } = r,
    b = p.best;
  Object.assign(r, { fill: [], adiff: false, bk: 'none', sig: 'none' });
  if (!d) return r;
  ['jumin', 'tel', 'addr'].forEach(f => !b[f] && d[f] && r.fill.push(f));
  r.jdiff = !!(b.jumin && d.jumin && jkey(b.jumin) !== jkey(d.jumin));
  if (d.acct) {
    if (b.acct ? jkey(b.acct) !== jkey(d.acct) : !!b.bank && !!d.bank && docNm(b.bank) !== docNm(d.bank)) r.adiff = true;
    else {
      if (!b.acct) r.fill.push('acct');
      if (!b.bank && d.bank) r.fill.push('bank');
    }
  }
  ['bk', 'sig'].forEach(f => {
    const img = poolImgP(p, f),
      row = p.refs.length > 0 && p.refs.every(x => x.r[f]);
    if (img || row) r[f] = img && img.fid && d[f] && img.fid !== d[f].fid ? 'chg' : 'have';
    else if (d[f]) r[f] = 'new';
  });
  r.seen = docSeen(d);
  return r;
}
function docPlan(people) {
  const D = docMerged(),
    byJ = new Map(D.filter(d => d.jumin).map(d => ['j' + jkey(d.jumin), d])),
    P = people.map(p => ({ p, d: (p.best.jumin && byJ.get('j' + jkey(p.best.jumin))) || null })),
    used = new Set(P.filter(x => x.d).map(x => x.d)),
    free = D.filter(d => !used.has(d));
  const rows = P.map(({ p, d }) => {
    const r = { p, d, key: p.key, how: d ? 'j' : '', cand: [], pickAcct: false, pickBk: false, pickSig: false };
    if (!d) {
      const same = free.filter(x => docNm(x.name) === docNm(p.name)),
        j = jkey(p.best.jumin),
        t4 = pimpTel4(p.best.tel),
        tel = same.filter(x => t4 && pimpTel4(x.tel) === t4),
        ok = tel.filter(x => !j || !x.jumin);
      const twin = people.filter(q => q !== p && docNm(q.name) === docNm(p.name) && t4 && pimpTel4(q.best.tel) === t4).length;
      if (ok.length === 1 && tel.length === 1 && !twin) Object.assign(r, { d: ok[0], how: 't' });
      else r.cand = same.filter(x => !j || !x.jumin || tel.includes(x)); // 번호가 서로 다르면 다른 사람(연락처까지 같을 때만 보여 줌)
    }
    return docState(r);
  });
  rows.forEach(r => (r.on = docJob(r).n > 0));
  return rows;
}
// 지금 고른 대로면 이 강사에게 넣을 것
function docJob(r) {
  const o = DC.opt,
    acct = o.info && r.adiff && r.pickAcct,
    J = { f: r.d && o.info ? r.fill : [], acct, bk: false, sig: false };
  if (r.d) {
    // 계좌가 다른데 명단 계좌를 그대로 쓰면, 그 계좌의 통장이 아니므로 통장 사본은 넣지 않음
    J.bk = o.bk && (r.bk === 'new' || (r.bk === 'chg' && r.pickBk)) && (!r.adiff || r.pickAcct);
    J.sig = o.sig && (r.sig === 'new' || (r.sig === 'chg' && r.pickSig));
  }
  J.n = J.f.length + (J.acct ? 1 : 0) + (J.bk ? 1 : 0) + (J.sig ? 1 : 0);
  return J;
}
const docAsk = r => (!r.d && r.cand.length > 0) || r.adiff || r.jdiff || r.bk === 'chg' || r.sig === 'chg';
// 알림에 셀 강사: 바로 채울 것이 있거나, 골라야 하는데 아직 창에서 보지 않은 강사
const docIsNew = r => (r.d && docJob(r).n > 0) || (docAsk(r) && (r.d ? !r.seen : r.cand.some(d => !docSeen(d))));
const docPeople = () => poolPeople().filter(poolMine);

/* --- 그림 받기: 한 번에 3개씩, 받은 것은 창을 닫을 때까지 기억 --- */
function docPump() {
  while (DC.run < 3 && DC.wait.length) {
    const job = DC.wait.shift();
    DC.run++;
    job().finally(() => {
      DC.run--;
      docPump();
    });
  }
}
function docImg(f, ref, first) {
  const k = f + '|' + ref.fid;
  if (!DC.img.has(k))
    DC.img.set(
      k,
      new Promise((res, rej) => {
        const job = async () => {
          try {
            const r = await docCall('fget', { fid: ref.fid }),
              mime = { png: 'image/png', pdf: 'application/pdf', webp: 'image/webp' }[ref.ext] || 'image/jpeg',
              file = new File([b64u8(r.b64)], 'x.' + ref.ext, { type: mime }),
              v = f === 'sig' ? await sigFromImage(file) : bkEncode(await imgCanvasOf(file, BK.max));
            if (!v) throw new Error('그림에서 서명을 찾지 못했습니다');
            res(v);
          } catch (e) {
            DC.img.delete(k); // 다시 누르면 새로 받게
            rej(e);
          }
        };
        DC.wait[first ? 'unshift' : 'push'](job);
        docPump();
      })
    );
  return DC.img.get(k);
}

/* --- 창 --- */
const DC_L = { jumin: '번호', tel: '연락처', addr: '주소', acct: '계좌', bank: '은행' };
const docMaskOn = () => $('eSec').checked;
const docTail = v => (v ? '···' + jkey(v).slice(-4) : '');
const docTag = (t, c) => `<span class="pi-t ${c}">${esc(t)}</span>`;
function docImgCell(r, f) {
  const nm = f === 'bk' ? '통장 사본' : '서명',
    st = r[f];
  if (!r.d) return '';
  if (st === 'none') return '<span class="dc-m">서류에 없음</span>';
  if (st === 'have') return '<span class="dc-m">이미 있음</span>';
  if (f === 'bk' && r.adiff && !r.pickAcct) return '<span class="dc-m">계좌를 서류 값으로 고르면 넣음</span>';
  const pic = docMaskOn()
    ? ''
    : `<button type="button" class="dc-th" data-dcimg="${f}" aria-label="${eAttr(dn(r.p.name))} ${nm} 크게 보기" aria-busy="true"><span>받는 중…</span></button>`;
  return st === 'chg'
    ? `${pic}<select data-dcp="${f === 'bk' ? 'pickBk' : 'pickSig'}" aria-label="${eAttr(dn(r.p.name))} ${nm}"><option value="">명단 것 그대로</option><option value="1"${r[f === 'bk' ? 'pickBk' : 'pickSig'] ? ' selected' : ''}>새 것으로 바꿈</option></select>`
    : pic + docTag('새로 넣음', 'fill');
}
function docRowHtml(r, i) {
  const { p, d } = r,
    J = docJob(r),
    nm = dn(p.name),
    why = [];
  let info = '';
  if (d) {
    const f = r.fill.filter(x => !(x === 'bank' && r.fill.includes('acct')));
    info = f.map(x => docTag(DC_L[x] + ' 채움', 'fill')).join(' ');
    if (r.adiff)
      info += `<select data-dcp="pickAcct" aria-label="${eAttr(nm)} 계좌"><option value="">계좌: 명단 값 그대로</option><option value="1"${r.pickAcct ? ' selected' : ''}>계좌: 서류 값으로</option></select><span class="dc-m">명단 ${esc(p.best.bank)} ${docTail(p.best.acct)}<br>서류 ${esc(d.bank)} ${docTail(d.acct)}</span>`;
    info = info || '<span class="dc-m">채울 것 없음</span>';
    why.push(
      `<span class="dc-m">${r.how === 'j' ? '개인식별번호가 같음' : r.how === 't' ? '이름 · 연락처 뒤 4자리가 같음' : '직접 고른 강사'}</span>`
    );
    if (r.adiff) why.push(docTag('계좌가 다름', 'dif'));
    if (r.jdiff) why.push(docTag('번호가 다름', 'dif') + '<span class="dc-m">명단 번호 그대로</span>');
    if (d.holder && docNm(d.holder) !== docNm(p.name) && (r.adiff || r.fill.includes('acct'))) why.push(docTag('예금주 ' + d.holder, 'dif'));
    if (r.bk === 'chg' || r.sig === 'chg') why.push(docTag('서류의 그림이 바뀜', 'dif'));
    if (r.sig === 'new' && !d.agree) why.push('<span class="dc-m">강사서류에 서명 사용 동의 기록 없음</span>');
  }
  if (r.cand.length)
    why.push(
      (d ? '' : docTag(r.cand.length > 1 ? `같은 이름 ${r.cand.length}명` : '이름만 같음', 'dif')) +
        `<select data-dcp="cand" aria-label="${eAttr(nm)} 강사서류에서 고르기"><option value="">누구인지 고르기</option>${r.cand
          .map(
            (c, k) =>
              `<option value="${k}"${c === d ? ' selected' : ''}>${esc([c.name, c.role, c.jumin ? jkey(c.jumin).slice(0, 6) : '', c.tel ? '연락처 ' + docTail(c.tel) : '연락처 없음'].filter(Boolean).join(' · '))}</option>`
          )
          .join('')}</select>`
    );
  if (!d && !r.cand.length) why.push('<span class="dc-m">강사서류에 없음 · 명단에서 직접 넣기</span>');
  return `<tr data-dci="${i}"${r.on && J.n ? '' : ' class="off"'}><td><input type="checkbox" data-dcp="on"${r.on && J.n ? ' checked' : ''}${J.n ? '' : ' disabled'} aria-label="${eAttr(nm)} 불러오기"></td><td><b>${esc(nm)}</b>${p.best.org ? `<span class="dc-m">${esc(p.best.org)}</span>` : ''}</td><td>${info}</td><td>${docImgCell(r, 'bk')}</td><td>${docImgCell(r, 'sig')}</td><td>${why.join('')}</td></tr>`;
}
const docTabs = () => [
  ['all', '전체', DC.rows.length],
  ['fill', '채울 것', DC.rows.filter(r => docJob(r).n).length],
  ['ask', '확인 필요', DC.rows.filter(docAsk).length]
];
const docShown = r => DC.tab === 'all' || (DC.tab === 'fill' ? docJob(r).n > 0 : docAsk(r));
const docOn = () => DC.rows.filter(r => r.on && docJob(r).n);
// 표 밖(탭 · 모두 고르기 · 단추)만 다시
function docFoot(d) {
  const on = docOn().length,
    can = DC.rows.filter(r => docShown(r) && docJob(r).n),
    all = d.querySelector('#dcAll');
  d.querySelectorAll('[data-dct]').forEach(b => {
    const t = docTabs().find(x => x[0] === b.dataset.dct);
    b.textContent = `${t[1]} ${t[2]}`;
    b.setAttribute('aria-pressed', t[0] === DC.tab);
  });
  all.disabled = !can.length;
  all.checked = can.length > 0 && can.every(r => r.on);
  all.indeterminate = !all.checked && can.some(r => r.on);
  const ok = d.querySelector('#dcOk');
  ok.textContent = on ? `${on}명 불러오기` : '불러올 강사 없음';
  ok.disabled = !on;
}
function docThumbs(d, root) {
  root.querySelectorAll('.dc-th[aria-busy]').forEach(b => DC.io && DC.io.observe(b));
}
async function docThumbLoad(b) {
  const tr = b.closest('tr'),
    r = tr && DC.rows[+tr.dataset.dci],
    f = b.dataset.dcimg;
  if (!r || !r.d || !r.d[f]) return;
  try {
    const v = await docImg(f, r.d[f]);
    b.innerHTML = `<img src="${v.url}" alt="">`;
    b.classList.remove('bad');
  } catch (e) {
    b.innerHTML = '<span>못 받음 · 다시</span>';
    b.classList.add('bad');
    b.title = e.message || '';
  }
  b.removeAttribute('aria-busy');
}
function docDraw(d) {
  const b = d.querySelector('#dcBody'),
    L = DC.rows.map((r, i) => [r, i]).filter(([r]) => docShown(r));
  b.innerHTML =
    L.map(([r, i]) => docRowHtml(r, i)).join('') ||
    `<tr><td colspan="6" class="dc-e">${DC.rows.length ? '여기에 해당하는 강사가 없습니다' : '공용 강사 명단에 강사가 없습니다. 먼저 [인력 명단 불러오기]나 강사 명부에서 강사를 넣어 주세요'}</td></tr>`;
  docThumbs(d, b);
  docFoot(d);
}
function docRedraw(d, i, sel) {
  const tr = d.querySelector(`tr[data-dci="${i}"]`);
  if (!tr) return docDraw(d);
  tr.outerHTML = docRowHtml(DC.rows[i], i);
  const n = d.querySelector(`tr[data-dci="${i}"]`);
  docThumbs(d, n);
  const f = sel && n.querySelector(`[data-dcp="${sel}"]`);
  if (f) f.focus();
  docFoot(d);
}
function docBig(r, f) {
  const nm = f === 'bk' ? '통장 사본' : '서명';
  docImg(f, r.d[f], true).then(
    v => {
      const b = dlgGet('dcBig', 'tidy dcbig');
      b.setAttribute('aria-labelledby', 'dcBigT');
      b.innerHTML = `<h3 id="dcBigT">${nm} <small>${esc(dn(r.p.name))}</small></h3><div class="dc-bigi"><img src="${v.url}" alt="${eAttr(dn(r.p.name))} ${nm}"></div>${f === 'bk' && r.d.acct ? `<p class="dc-note">강사서류의 계좌: <b>${esc([r.d.bank, r.d.acct].filter(Boolean).join(' '))}</b> · 그림 속 계좌와 같은지 확인하세요</p>` : ''}<div class="td-act"><span style="flex:1"></span><button type="button" id="dcBigNo">닫기</button></div>`;
      b.querySelector('#dcBigNo').onclick = () => b.close();
      if (!b.open) b.showModal();
    },
    () => {}
  );
}
function docClose(d) {
  if (DC.io) DC.io.disconnect();
  DC.io = null;
  DC.wait = [];
  DC.img.clear();
  DC.rows = [];
  d.oncancel = null;
  if (d.open) d.close();
}
// 창에서 본 것으로(골라야 할 강사를 계속 새 자료로 세지 않게)
function docMarkSeen() {
  const s = { ...DC.link.seen };
  DC.rows.forEach(r => (r.d ? [r.d] : r.cand).forEach(d => d.ids.forEach(id => DC.link.people[id] && (s[id] = DC.link.people[id].rev))));
  DC.link.seen = s;
  return docLinkSave();
}
// 처음 한 번: 접근 코드
function docConnect(msg) {
  const d = dlgGet('tmDlg', 'tidy docc');
  d.setAttribute('aria-labelledby', 'dcTitle');
  d.innerHTML = `<h3 id="dcTitle">강사서류 연결 <small>${LK.wrapped ? '이 PC에서 처음 한 번' : '접속할 때마다 한 번'}</small></h3>
    <p class="dc-note">강사서류에서 쓰는 접근 코드를 넣으면 등록된 강사 자료를 받아옵니다. ${LK.wrapped ? '코드는 이 PC에 잠가서 보관하고, 서버로 올리지 않습니다.' : '이 PC는 자료 잠금을 쓰지 않아 코드를 보관하지 않습니다.'}</p>
    <form id="dcForm"><label class="dc-in" for="dcCode">접근 코드<input type="password" id="dcCode" name="docs-code" autocomplete="off" spellcheck="false" aria-describedby="dcMsg"></label>
    <p class="bk-msg bad" id="dcMsg" role="alert">${esc(msg || '')}</p>
    <div class="td-act"><span style="flex:1"></span><button type="button" class="ghost" id="dcNo">취소</button><button type="submit" id="dcGo">연결</button></div></form>`;
  const q = s => d.querySelector(s);
  d.oncancel = null;
  q('#dcNo').onclick = () => d.close();
  q('#dcForm').onsubmit = async e => {
    e.preventDefault();
    const v = q('#dcCode').value.trim(),
      old = docCode();
    if (!v) {
      q('#dcMsg').textContent = '접근 코드를 넣어 주세요.';
      return q('#dcCode').focus();
    }
    busyBtn(q('#dcGo'), '연결 중…');
    q('#dcMsg').textContent = '';
    try {
      await docCodePut(v);
      await docCall('ping');
      if (d.open && q('#dcForm')) docOpen(v.length < 8 ? '접근 코드가 짧습니다. 강사서류 관리자에게 8자 이상으로 바꿔 달라고 요청하세요.' : '');
    } catch (x) {
      await docCodePut(old);
      if (!q('#dcForm')) return;
      q('#dcGo').disabled = false;
      q('#dcGo').textContent = '연결';
      q('#dcMsg').textContent = x.code === 'code' ? '접근 코드가 맞지 않습니다. 다시 확인해 주세요.' : x.message;
      q('#dcCode').select();
    }
  };
  if (!d.open) d.showModal();
  q('#dcCode').focus();
}
async function docOpen(note) {
  if (!poolEditOk()) return alert('열람 전용 계정은 불러올 수 없습니다.');
  if (!docCode()) return docConnect();
  const d = dlgGet('tmDlg', 'tidy docd'),
    q = s => d.querySelector(s);
  d.setAttribute('aria-labelledby', 'dcTitle');
  d.innerHTML = `<h3 id="dcTitle">강사서류에서 불러오기</h3><p class="dc-note" role="status">강사서류에 등록된 자료를 확인하는 중…</p><div class="dc-bar run"><i></i></div><div class="td-act"><span style="flex:1"></span><button type="button" class="ghost" id="dcNo">취소</button></div>`;
  d.oncancel = null;
  q('#dcNo').onclick = () => d.close();
  if (!d.open) d.showModal();
  const mine = q('#dcNo');
  try {
    await docPull();
  } catch (e) {
    if (!d.open || q('#dcNo') !== mine) return;
    if (e.code === 'code') {
      await docCodePut('');
      return docConnect('접근 코드가 바뀌었습니다. 새 접근 코드를 넣어 주세요.');
    }
    q('.dc-bar').remove();
    q('.dc-note').textContent = e.message;
    mine.insertAdjacentHTML('afterend', '<button type="button" id="dcRe">다시</button>');
    q('#dcRe').onclick = () => docOpen(note);
    return q('#dcRe').focus();
  }
  if (d.open && q('#dcNo') === mine) docDlg(d, note);
}
function docDlg(d, note) {
  const q = s => d.querySelector(s),
    rank = r => (docJob(r).n ? 0 : docAsk(r) ? 1 : r.d ? 2 : 3);
  DC.opt = { info: true, bk: true, sig: true };
  DC.tab = 'all';
  DC.rows = docPlan(docPeople()).sort((a, b) => rank(a) - rank(b));
  d.innerHTML = `<h3 id="dcTitle">강사서류에서 불러오기 <small>명단 강사 ${DC.rows.length}명 중 강사서류에 있는 강사 ${DC.rows.filter(r => r.d || r.cand.length).length}명</small></h3>
    <div class="dc-top"><fieldset class="dc-opt"><legend>불러올 것</legend><label><input type="checkbox" data-dco="info" checked>개인식별번호 · 계좌</label><label><input type="checkbox" data-dco="bk" checked>통장 사본</label><label><input type="checkbox" data-dco="sig" checked>서명</label></fieldset>
      <div class="dc-seg" role="group" aria-label="보기">${docTabs()
        .map(t => `<button type="button" data-dct="${t[0]}"></button>`)
        .join('')}</div></div>
    <div class="pi-wrap dc-wrap" tabindex="0" role="region" aria-label="강사 목록"><table class="pi-t dc-t"><colgroup><col style="width:40px"><col style="width:112px"><col><col style="width:136px"><col style="width:136px"><col style="width:216px"></colgroup><thead><tr><th><input type="checkbox" id="dcAll" aria-label="보이는 강사 모두 고르기"></th><th>강사</th><th>개인식별번호 · 계좌</th><th>통장 사본</th><th>서명</th><th>확인</th></tr></thead><tbody id="dcBody"></tbody></table></div>
    <p class="bk-msg${note ? ' bad' : ''}" id="dcMsg" role="status">${esc(note || '')}</p>
    <div class="td-act dc-act"><span class="st-src">빈칸만 채웁니다. 연락처 · 주소도 비어 있으면 함께 채웁니다</span><button type="button" class="dc-lnk" id="dcCodeBtn">접근 코드 바꾸기</button><span style="flex:1"></span><button type="button" class="ghost" id="dcNo">취소</button><button type="button" id="dcOk"></button></div>`;
  DC.io = new IntersectionObserver(
    L =>
      L.forEach(x => {
        if (!x.isIntersecting) return;
        DC.io.unobserve(x.target);
        docThumbLoad(x.target);
      }),
    { root: q('.dc-wrap'), rootMargin: '120px' }
  );
  const leave = () => {
    docMarkSeen().then(docBadge);
    docClose(d);
  };
  q('#dcNo').onclick = leave;
  d.oncancel = e => {
    e.preventDefault();
    leave();
  };
  q('#dcCodeBtn').onclick = () => {
    docClose(d);
    docConnect();
  };
  q('.dc-top').onclick = e => {
    const t = e.target.closest('[data-dct]');
    if (!t) return;
    DC.tab = t.dataset.dct;
    docDraw(d);
  };
  q('.dc-opt').onchange = e => {
    const had = new Set(DC.rows.filter(r => docJob(r).n));
    DC.opt[e.target.dataset.dco] = e.target.checked;
    DC.rows.forEach(r => !had.has(r) && docJob(r).n && (r.on = true)); // 새로 넣을 것이 생긴 강사는 켬
    docDraw(d);
  };
  q('#dcAll').onchange = e => {
    DC.rows.forEach(r => docShown(r) && docJob(r).n && (r.on = e.target.checked));
    docDraw(d);
  };
  q('#dcBody').onchange = e => {
    const tr = e.target.closest('tr'),
      f = e.target.dataset.dcp,
      i = +tr.dataset.dci,
      r = DC.rows[i];
    if (f === 'on') r.on = e.target.checked;
    else {
      if (f === 'cand') Object.assign(r, { d: r.cand[+(e.target.value || -1)] || null, pickAcct: false, pickBk: false, pickSig: false });
      else r[f] = !!e.target.value;
      docState(r);
      r.on = docJob(r).n > 0;
    }
    docRedraw(d, i, f);
  };
  q('#dcBody').onclick = e => {
    const b = e.target.closest('.dc-th');
    if (!b) return;
    if (b.classList.contains('bad')) {
      b.innerHTML = '<span>받는 중…</span>';
      return docThumbLoad(b);
    }
    docBig(DC.rows[+b.closest('tr').dataset.dci], b.dataset.dcimg);
  };
  q('#dcOk').onclick = () => docSave(d);
  docDraw(d);
}

/* --- 저장: 확인 → 그림 받기(n/m) → 한 번에 저장 --- */
async function docSave(d) {
  const jobs = docOn().map(r => ({ r, J: docJob(r) })),
    n = f => jobs.filter(f).length,
    names = L =>
      L.slice(0, 8)
        .map(x => dn(x.r.p.name))
        .join(', ') + (L.length > 8 ? ` 외 ${L.length - 8}명` : ''),
    twice = new Map();
  jobs.forEach(x => twice.set(x.r.d, [...(twice.get(x.r.d) || []), x]));
  const dup = [...twice.values()].find(L => L.length > 1);
  if (dup)
    return alert(
      `강사서류의 같은 강사를 명단의 ${dup.length}명(${names(dup)})에게 골랐습니다.\n한 명만 남기고 나머지는 「누구인지 고르기」로 되돌려 주세요.`
    );
  const over = jobs.filter(x => x.J.acct || (x.J.bk && x.r.bk === 'chg') || (x.J.sig && x.r.sig === 'chg')),
    lines = [
      n(x => x.J.f.length) && `빈칸 채움 ${n(x => x.J.f.length)}명`,
      n(x => x.J.bk) && `통장 사본 ${n(x => x.J.bk)}명`,
      n(x => x.J.sig) && `서명 ${n(x => x.J.sig)}명 — 지급신청서 서명 사용에 동의한 강사만 불러오세요`,
      over.length && `지금 명단 값을 바꿈 ${over.length}명: ${names(over)}`
    ].filter(Boolean);
  if (!confirm(`강사서류에서 ${jobs.length}명을 불러와 공용 강사 명단에 저장할까요?\n\n· ${lines.join('\n· ')}`)) return;
  // 진행 화면
  const pics = jobs.flatMap(x => ['bk', 'sig'].filter(f => x.J[f]).map(f => ({ x, f })));
  if (DC.io) DC.io.disconnect();
  DC.stop = false;
  d.className = 'tidy docc';
  d.innerHTML = `<h3 id="dcTitle">강사서류에서 불러오기</h3><div class="dc-bar" role="progressbar" aria-label="그림 받기" aria-valuemin="0" aria-valuemax="${pics.length}" aria-valuenow="0"><i></i></div>
    <p class="dc-note" id="dcProg" role="status"></p><div class="td-act"><span class="st-src">다 받을 때까지는 아무것도 저장하지 않습니다</span><span style="flex:1"></span><button type="button" class="ghost" id="dcStop">그만두기</button></div>`;
  const q = s => d.querySelector(s),
    halt = () => {
      if (!confirm('불러오기를 그만둘까요?\n아직 아무것도 저장하지 않았습니다.')) return;
      DC.stop = true;
      docClose(d);
      showMsg('강사서류 불러오기를 그만두었습니다. 저장된 것은 없습니다.');
    };
  d.oncancel = e => {
    e.preventDefault();
    if (q('#dcStop')) halt();
  };
  q('#dcStop').onclick = halt;
  let done = 0;
  const lost = [],
    prog = () => {
      if (DC.stop) return;
      q('.dc-bar i').style.transform = `scaleX(${pics.length ? done / pics.length : 1})`;
      q('.dc-bar').setAttribute('aria-valuenow', done);
      q('#dcProg').innerHTML = `<b>그림 받는 중… ${done} / ${pics.length}</b>`;
    };
  prog();
  await Promise.all(
    pics.map(async ({ x, f }) => {
      try {
        x[f] = await docImg(f, x.r.d[f], true);
      } catch (e) {
        lost.push(`${dn(x.r.p.name)} ${f === 'bk' ? '통장 사본' : '서명'}`);
      }
      done++;
      prog();
    })
  );
  if (DC.stop) return;
  q('#dcStop').remove();
  q('#dcProg').innerHTML = '<b>저장 중…</b>';
  await new Promise(z => setTimeout(z, 60));
  try {
    await docMarkSeen();
    await docApply(jobs);
  } catch (e) {
    docClose(d);
    return alert('저장하지 못했습니다: ' + (e.message || e));
  }
  docClose(d);
  render();
  showMsg(
    `강사서류에서 ${jobs.length}명을 불러와 공용 강사 명단에 저장했습니다` +
      (lost.length
        ? ` · 받지 못한 그림 ${lost.length}장(${lost.slice(0, 5).join(', ')}${lost.length > 5 ? ' 외' : ''}) — 다시 불러오면 이것만 받습니다`
        : ''),
    lost.length ? '#B42318' : ''
  );
}
async function docApply(jobs) {
  const D = { ...POOL.data },
    at = Date.now(),
    day = sigYmd(new Date()),
    pics = [];
  let rows = false;
  jobs.forEach(x => {
    const { r, J } = x,
      { p, d } = r,
      put = {};
    J.f.forEach(f => (put[f] = d[f]));
    if (J.acct) Object.assign(put, { acct: d.acct, bank: d.bank || p.best.bank });
    const nk = put.jumin ? 'j' + jkey(put.jumin) : p.key;
    poolRekey(D, p.key, nk);
    if (Object.keys(put).length) {
      // 고친 값에는 이번에 채운 칸과, 전에 명단에서 고쳐 지금도 쓰는 값만(명부에서 나중에 바뀐 값을 되돌리지 않게)
      const f = {},
        old = (p.edit && p.edit.f) || {};
      ROS_F.forEach(([k]) => (f[k] = put[k] || (old[k] && exactName(old[k]) === p.best[k] ? old[k] : '')));
      D['@edit|' + nk] = { key: nk, name: p.name, f, at };
      p.refs.forEach(({ r: row }) =>
        Object.keys(put).forEach(k => {
          if (exactName(row[k]) && !(J.acct && (k === 'acct' || k === 'bank'))) return;
          row[k] = put[k];
          rows = true;
        })
      );
    } else if (nk !== p.key) D['@edit|' + nk] = { ...p.edit, key: nk, at };
    ['bk', 'sig'].forEach(
      f => x[f] && pics.push({ key: nk, name: exactName(dn(p.name)), f, v: { ...x[f], at: day, src: f === 'sig' ? 'docs' : '', fid: d[f].fid } })
    );
  });
  await poolSet(D);
  if (rows) {
    saveWork();
    wsetsPersist();
    poolRefresh();
  }
  if (pics.length) await poolImgPut(pics);
}

/* --- 새 자료 알림: 명단을 열어 두면 10분에 한 번 바뀐 강사만 확인 → 단추에 「새 자료 n명」 --- */
function docBadge() {
  const b = $('dcNew');
  if (!b || !DC.link || !docCode()) return;
  const keep = DC.opt;
  DC.opt = { info: true, bk: true, sig: true };
  const n = docPlan(docPeople()).filter(docIsNew).length;
  DC.opt = keep;
  b.textContent = n ? `새 자료 ${n}명` : '';
  b.hidden = !n;
}
function docWatch() {
  if (!poolEditOk()) return;
  setTimeout(async () => {
    if (!docCode()) return;
    if (!DC.link) await docLinkLoad();
    docBadge();
    if (DC.busy || Date.now() - DC.at < DC.every || !navigator.onLine || (typeof DB !== 'undefined' && DB.offline)) return;
    DC.at = Date.now(); // 실패해도 10분 뒤에 다시
    docPull().then(docBadge, () => {});
  }, 0);
}
onPaper('click', '[data-act="docOpen"]', 'edit', () => docOpen());
