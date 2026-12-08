/* =====================================================================
   강사 카드(PDF) → 강사 명부: 인적사항·계좌·서명을 읽어 기안 명부에 넣음
   - 글자는 pdf.js(필요할 때만 불러옴)로 읽음. 강좌명처럼 그림으로 들어간 칸은 PDF 제목·파일 이름에서 읽음
   - 서명: 맨 아래 「(인)·(서명)」 줄 근처에 놓인 그림만 꺼내 흰 배경을 지움(글자는 섞이지 않음) → 명부 sig(PNG data URL)
   - 넣을 기안: 같은 이름(기본 「○월 집합교육」) 기안이 있으면 그 기안, 없으면 새 기안(수업 없이 명부만)
   ===================================================================== */
const PDFJS_URL = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/';
let pdfjsP = null;
function pdfjsLoad() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (pdfjsP) return pdfjsP;
  pdfjsP = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = PDFJS_URL + 'pdf.min.js';
    s.onload = () => {
      if (!window.pdfjsLib) {
        pdfjsP = null;
        rej(new Error('PDF 라이브러리를 불러오지 못했습니다'));
        return;
      }
      pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_URL + 'pdf.worker.min.js';
      res(pdfjsLib);
    };
    s.onerror = () => {
      pdfjsP = null;
      rej(new Error('PDF 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인하세요.'));
    };
    document.head.appendChild(s);
  });
  return pdfjsP;
}
// 쪽의 글자 → 줄(같은 높이끼리, 왼쪽부터). 글자 사이가 벌어진 곳에만 띄어쓰기
async function cardLines(page) {
  const tc = await page.getTextContent();
  const items = tc.items
    .map(i => ({
      s: String(i.str || '').replace(/\u0000/g, ' '),
      x: i.transform[4],
      y: i.transform[5],
      w: i.width || 0,
      h: Math.abs(i.transform[3]) || 10
    }))
    .filter(i => i.s); // 띄어쓰기만 있는 조각도 남김(단어 사이)
  const lines = [];
  items
    .sort((a, b) => b.y - a.y || a.x - b.x)
    .forEach(it => {
      let L = lines.find(l => Math.abs(l.y - it.y) <= 2.5);
      if (!L) lines.push((L = { y: it.y, items: [] }));
      L.items.push(it);
    });
  lines.forEach(L => {
    L.items.sort((a, b) => a.x - b.x || (a.s.trim() ? 1 : -1));
    let t = '',
      end = null;
    L.items.forEach(it => {
      if (end !== null && it.x - end > Math.max(1.5, it.h * 0.25)) t += ' ';
      t += it.s;
      end = Math.max(end ?? -1e9, it.x + it.w);
    });
    L.t = t.replace(/\s+/g, ' ').trim();
    L.n = L.t.replace(/\s+/g, '');
    L.x0 = L.items[0].x;
  });
  return lines.filter(L => L.t).sort((a, b) => b.y - a.y);
}
// 쪽에 놓인 그림: 위치(PDF 좌표 사각형)와 그림 자료
const pdfMul = (a, b) => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5]
];
async function pdfPageImages(page) {
  const ops = await page.getOperatorList(),
    O = pdfjsLib.OPS,
    st = [],
    out = [];
  let m = [1, 0, 0, 1, 0, 0];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const f = ops.fnArray[i],
      a = ops.argsArray[i];
    if (f === O.save) st.push(m);
    else if (f === O.restore) m = st.pop() || m;
    else if (f === O.transform) m = pdfMul(m, a);
    else if (f === O.paintFormXObjectBegin) {
      st.push(m);
      if (a && a[0]) m = pdfMul(m, a[0]);
    } else if (f === O.paintFormXObjectEnd) m = st.pop() || m;
    else if (f === O.paintImageXObject) out.push({ id: a[0], m });
    else if (f === O.paintInlineImageXObject) out.push({ img: a[0], m });
  }
  for (const o of out) {
    if (!o.img) {
      const src = String(o.id).startsWith('g_') ? page.commonObjs : page.objs;
      o.img = await new Promise(r => src.get(o.id, r));
    }
    const xs = [o.m[4], o.m[4] + o.m[0], o.m[4] + o.m[2], o.m[4] + o.m[0] + o.m[2]],
      ys = [o.m[5], o.m[5] + o.m[1], o.m[5] + o.m[3], o.m[5] + o.m[1] + o.m[3]];
    o.r = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  return out.filter(o => o.img && o.img.width && o.img.height);
}
function pdfImgCanvas(img) {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const x = c.getContext('2d');
  if (img.bitmap) {
    x.drawImage(img.bitmap, 0, 0);
    return c;
  }
  const d = x.createImageData(img.width, img.height),
    s = img.data,
    D = d.data,
    n = img.width * img.height;
  if (img.kind === 3) D.set(s.subarray(0, n * 4));
  else if (img.kind === 2)
    for (let i = 0, j = 0; i < n; i++) {
      D[j++] = s[i * 3];
      D[j++] = s[i * 3 + 1];
      D[j++] = s[i * 3 + 2];
      D[j++] = 255;
    }
  else {
    const rb = (img.width + 7) >> 3;
    for (let y = 0; y < img.height; y++)
      for (let xx = 0; xx < img.width; xx++) {
        const v = (s[y * rb + (xx >> 3)] >> (7 - (xx & 7))) & 1 ? 255 : 0,
          j = (y * img.width + xx) * 4;
        D[j] = D[j + 1] = D[j + 2] = v;
        D[j + 3] = 255;
      }
  }
  x.putImageData(d, 0, 0);
  return c;
}
// 서명: 맨 아래 「(인)」·「(서명)」 줄 근처 그림 → 흰 배경을 투명하게, 여백을 잘라 PNG
async function cardSig(page, lines) {
  const sl = lines.filter(l => /\((인|서명)\)/.test(l.n)).sort((a, b) => a.y - b.y)[0];
  if (!sl) return null;
  const reg = [sl.x0 - 10, sl.y - 30, page.view[2], sl.y + 34];
  const inter = r => Math.max(0, Math.min(r[2], reg[2]) - Math.max(r[0], reg[0])) * Math.max(0, Math.min(r[3], reg[3]) - Math.max(r[1], reg[1]));
  const sel = (await pdfPageImages(page)).filter(o => {
    const a = (o.r[2] - o.r[0]) * (o.r[3] - o.r[1]);
    return a > 0 && inter(o.r) > 0.5 * a && o.r[2] - o.r[0] < 260;
  });
  if (!sel.length) return null;
  const U = [
    Math.min(...sel.map(o => o.r[0])),
    Math.min(...sel.map(o => o.r[1])),
    Math.max(...sel.map(o => o.r[2])),
    Math.max(...sel.map(o => o.r[3]))
  ];
  let S = Math.max(3, ...sel.map(o => o.img.width / Math.max(1, o.r[2] - o.r[0])));
  S = Math.min(S, 1600 / Math.max(1, U[2] - U[0]), 8);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil((U[2] - U[0]) * S));
  c.height = Math.max(1, Math.ceil((U[3] - U[1]) * S));
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  sel.forEach(o => x.drawImage(pdfImgCanvas(o.img), (o.r[0] - U[0]) * S, (U[3] - o.r[3]) * S, (o.r[2] - o.r[0]) * S, (o.r[3] - o.r[1]) * S));
  return sigClean(c);
}
// 흰 배경 → 투명, 잉크만 남기고 여백 자르기 (세로 최대 240px)
function sigClean(c) {
  const x = c.getContext('2d', { willReadFrequently: true }),
    W = c.width,
    H = c.height,
    d = x.getImageData(0, 0, W, H),
    D = d.data;
  let x0 = W,
    y0 = H,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < H; y++)
    for (let xx = 0; xx < W; xx++) {
      const j = (y * W + xx) * 4,
        lum = 0.299 * D[j] + 0.587 * D[j + 1] + 0.114 * D[j + 2],
        a = Math.max(0, Math.min(255, Math.round(((235 - lum) * 255) / 150))) * (D[j + 3] / 255);
      D[j + 3] = a;
      if (a > 40) {
        if (xx < x0) x0 = xx;
        if (xx > x1) x1 = xx;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  if (x1 < 0 || (x1 - x0 + 1) * (y1 - y0 + 1) < 60) return null;
  x.putImageData(d, 0, 0);
  const p = Math.round(Math.max(2, (y1 - y0) * 0.04));
  x0 = Math.max(0, x0 - p);
  y0 = Math.max(0, y0 - p);
  x1 = Math.min(W - 1, x1 + p);
  y1 = Math.min(H - 1, y1 + p);
  const w = x1 - x0 + 1,
    h = y1 - y0 + 1,
    k = Math.min(1, 240 / h),
    o = document.createElement('canvas');
  o.width = Math.max(1, Math.round(w * k));
  o.height = Math.max(1, Math.round(h * k));
  const ox = o.getContext('2d');
  ox.imageSmoothingQuality = 'high';
  ox.drawImage(c, x0, y0, w, h, 0, 0, o.width, o.height);
  return { url: o.toDataURL('image/png'), w: o.width, h: o.height };
}
// 글자 → 강사 카드 값
function cardParse(lines, title, fname) {
  const c = {
    file: fname,
    name: '',
    role: '',
    jumin: '',
    org: '',
    addr: '',
    tel: '',
    email: '',
    bank: '',
    acct: '',
    holder: '',
    date: '',
    course: '',
    warn: []
  };
  const all = lines.map(l => l.t).join('\n'),
    allN = lines.map(l => l.n).join('\n');
  const val = L => (L ? L.t.split(/[:：]/).slice(1).join(':').trim() : '');
  const roleRe = /(주\s*강\s*사|보\s*조\s*강\s*사)/;
  // 이름·구분: 「김대진(보조강사)」 줄 → 서명 줄 「성 명 : 김대진 (인)」 → PDF 제목 「(김대진)_…」
  const nl = lines.find(l => roleRe.test(l.t) && /[가-힣]{2,}\s*\(?\s*(주\s*강\s*사|보\s*조\s*강\s*사)/.test(l.t) && !/일반강사|호봉/.test(l.n));
  if (nl) {
    const m = nl.t.match(/([가-힣]{2,6})\s*\(?\s*(주\s*강\s*사|보\s*조\s*강\s*사)/);
    if (m) {
      c.name = m[1];
      c.role = m[2].replace(/\s/g, '');
    }
  }
  const sl = lines.filter(l => /성명[:：]?[가-힣]{2,6}\((인|서명)\)/.test(l.n)).sort((a, b) => a.y - b.y)[0];
  const signer = sl ? (sl.n.match(/성명[:：]?([가-힣]{2,6})\(/) || [])[1] || '' : '';
  const t0 = String(title || '').replace(/\.(hwpx?|pdf|docx?)$/i, ''),
    f0 = String(fname || '').replace(/\.pdf$/i, '');
  const tName = (t0.match(/^\s*\(([가-힣]{2,6})\)/) || [])[1] || '';
  if (!c.name) c.name = signer || tName;
  if (signer && c.name && signer !== c.name) c.warn.push(`서명란 이름(${signer})이 강사 이름과 다름`);
  if (!c.role) {
    const m = (t0 + ' ' + f0).match(/주강사|보조강사/);
    if (m) c.role = m[0];
  }
  // 개인식별번호
  const jl = lines.find(l => /주민(등록)?번호/.test(l.n) && /\d{6}-?\d{7}/.test(l.n)) || { n: allN };
  const jm = jl.n.match(/(\d{6})[-–]?([1-8]\d{6})/);
  if (jm) c.jumin = jm[1] + jm[2];
  // 연락처·이메일
  const tm = all.replace(/\d{6}\s*-\s*\d{7}/g, '').match(/(01[016789])[\s.-]*(\d{3,4})[\s.-]*(\d{4})(?!\d)/);
  if (tm) c.tel = `${tm[1]}-${tm[2]}-${tm[3]}`;
  const em = all.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/);
  if (em) c.email = em[0];
  // 소속(근무기관명)·주소(도로명 주소)
  c.org = val(lines.find(l => /기관명[:：]/.test(l.n))).replace(/^[-–\s]+/, '');
  c.addr = val(lines.find(l => /(도로명주소|자택주소)[:：]/.test(l.n))).replace(/^[-–\s]+/, '');
  // 은행·계좌·예금주
  const bi = lines.findIndex(l => /은행명/.test(l.n));
  if (bi >= 0) {
    const bn = lines[bi].n + (lines[bi + 1] ? lines[bi + 1].n : '');
    c.bank = ((bn.match(/은행명[:：]?([^,，():：]+?)[,，)]/) || [])[1] || '').trim();
    c.acct = ((bn.match(/계좌번호[:：]?([\d-]{6,})/) || [])[1] || '').replace(/^-+|-+$/g, '');
    c.holder = (bn.match(/예금주[^:：,，]*[:：]([가-힣]{2,6})/) || [])[1] || ''; // 「예금주 성(줄바꿈)명: 홍길동」처럼 칸 이름이 두 줄에 걸쳐도
    if (c.holder && c.name && c.holder !== c.name) c.warn.push(`예금주(${c.holder})가 강사 이름과 다름`);
  }
  // 작성일(맨 아래 날짜)
  const dm = [...all.matchAll(/(20\d{2})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/g)].pop();
  if (dm) c.date = `${dm[1]}-${pad2(+dm[2])}-${pad2(+dm[3])}`;
  // 강좌명: 글자로 적혀 있으면 그대로, 그림이면 PDF 제목(→ 파일 이름)에서 이름·구분·○일차를 뺀 나머지
  const cl = lines.find(l => /^강좌명/.test(l.n));
  const cv = cl
    ? cl.t
        .replace(/^강\s*좌\s*명\s*[:：]?/, '')
        .replace(/[!*]/g, '')
        .trim()
    : '';
  if (/[가-힣A-Za-z]{2,}/.test(cv)) c.course = cv;
  else {
    const strip = (s, sep) =>
      s
        .replace(/^\s*\(([가-힣]{2,6})\)\s*[_\s]?/, '')
        .split(sep)
        .map(x => x.trim())
        .filter(x => x && x !== c.name && !/^(주강사|보조강사)(\s*\d+\s*일차)?$|^\d+\s*일차$/.test(x))
        .map(x => x.replace(/\s*(주강사|보조강사)?\s*\d+\s*일차\s*$/, '').trim())
        .filter(Boolean)
        .join(' ');
    c.course = t0 ? strip(t0, '_') : strip(f0, '_');
  }
  if (!/강사\s*카드/.test(all) && !c.jumin) c.warn.push('강사 카드 양식이 아닌 것 같습니다');
  return c;
}
async function cardRead(file) {
  const lib = await pdfjsLoad();
  const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isOffscreenCanvasSupported: false }).promise;
  try {
    let title = '';
    try {
      title = ((await doc.getMetadata()).info || {}).Title || '';
    } catch (e) {}
    const p1 = await doc.getPage(1),
      lines = await cardLines(p1);
    const c = cardParse(lines, title, file.name);
    let sig = await cardSig(p1, lines);
    if (!sig && doc.numPages > 1) {
      const p2 = await doc.getPage(2);
      sig = await cardSig(p2, await cardLines(p2));
    }
    if (sig) c.sig = sig;
    else c.warn.push('서명을 찾지 못함');
    return c;
  } finally {
    doc.destroy();
  }
}

/* --- 확인 창 --- */
const CARD_F = [...ROS_F, ['sig', '서명']];
const cardNorm = (f, v) =>
  ['jumin', 'tel', 'acct'].includes(f) ? String(v ?? '').replace(/\D/g, '') : f === 'sig' ? String(v ?? '') : exactName(v).replace(/\s+/g, ' ');
// 같은 사람 카드(1일차·2일차 …)는 하나로: 개인식별번호 → 이름
function cardPeople(cards) {
  const P = [];
  cards.forEach(c => {
    if (!hasName(c.name)) return;
    const p = P.find(x => (c.jumin && x.jumin ? x.jumin === c.jumin : x.name === c.name));
    if (!p) {
      P.push({ ...c, files: [c.file], courses: c.course ? [c.course] : [], warn: [...c.warn] });
      return;
    }
    p.files.push(c.file);
    if (c.course && !p.courses.includes(c.course)) p.courses.push(c.course);
    ['jumin', 'org', 'addr', 'tel', 'email', 'bank', 'acct', 'role', 'date'].forEach(f => {
      if (!p[f] && c[f]) p[f] = c[f];
    });
    if (!p.sig && c.sig) p.sig = c.sig;
    if (c.date && c.date > p.date) p.date = c.date;
  });
  P.forEach(p => {
    p.warn = [...new Set(p.warn.filter(w => !(w === '서명을 찾지 못함' && p.sig)))];
  });
  return P;
}
const cardVal = (p, f) => (f === 'sig' ? (p.sig ? p.sig.url : '') : p[f] || '');
// 명부에서 같은 사람: 개인식별번호가 같으면 그 사람, 없으면 이름이 같고 번호가 비었거나 같은 사람
function cardMatch(roster, p) {
  const j = p.jumin;
  return (
    (j && roster.find(r => jkey(r.jumin) === j)) ||
    roster.find(r => exactName(r.name) === p.name && (!jkey(r.jumin) || !j || jkey(r.jumin) === j)) ||
    null
  );
}
function cardPlan(roster, p) {
  const r = cardMatch(roster, p);
  if (!r) return { r: null, fill: CARD_F.map(([f]) => f).filter(f => cardVal(p, f)), diff: [] };
  const fill = [],
    diff = [];
  CARD_F.forEach(([f]) => {
    const cv = cardVal(p, f),
      rv = f === 'sig' ? r.sig || '' : r[f];
    if (!cv) return;
    if (!cardNorm(f, rv)) fill.push(f);
    else if (cardNorm(f, rv) !== cardNorm(f, cv)) diff.push(f);
  });
  return { r, fill, diff };
}
let cardState = null;
async function cardImport(files) {
  const pdfs = Array.from(files || []).filter(f => /\.pdf$/i.test(f.name));
  if (!pdfs.length) return;
  if (!wsReady) {
    alert('저장된 자료를 아직 불러오는 중입니다. 잠시 뒤 다시 넣어 주세요.');
    return;
  }
  const msg = $('msg');
  msg.style.color = '';
  msg.textContent = `강사 카드 ${pdfs.length}장 읽는 중…`;
  const cards = [],
    bad = [];
  for (let i = 0; i < pdfs.length; i++) {
    msg.textContent = `강사 카드 읽는 중… (${i + 1}/${pdfs.length}) ${pdfs[i].name}`;
    try {
      const c = await cardRead(pdfs[i]);
      if (hasName(c.name)) cards.push(c);
      else bad.push(`${pdfs[i].name}: 강사 이름을 찾지 못함`);
    } catch (e) {
      console.error(e);
      bad.push(`${pdfs[i].name}: ${e && e.message ? e.message : '읽지 못함'}`);
      if (/라이브러리/.test(e && e.message)) break;
    }
  }
  msg.textContent = '';
  if (!cards.length) {
    alert('강사 카드를 읽지 못했습니다.\n\n' + bad.join('\n'));
    return;
  }
  // 기본 기안 이름: 카드 작성일 중 가장 많은 달 → 「○월 집합교육」
  const mc = new Map();
  cards.forEach(c => {
    if (c.date) mc.set(c.date.slice(0, 7), (mc.get(c.date.slice(0, 7)) || 0) + 1);
  });
  const ym = [...mc.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || work.ym || prevYM();
  const defName = `${+ym.slice(5, 7)}월 집합교육`;
  const same = wsBizList().find(x => x.name === defName);
  cardState = { P: cardPeople(cards), bad, ym, defName, tgt: same ? same.id : '__new__', newName: defName, keep: {} };
  cardDlg();
}
function cardTgtRoster() {
  const s = cardState;
  if (s.tgt === '__new__') {
    const ex = wsBizList().find(x => x.name === s.newName.trim());
    return ex ? (ex.id === wsets.cur ? work : ex.work).roster || [] : [];
  }
  const it = wsets.list.find(x => x.id === s.tgt);
  return it ? (it.id === wsets.cur ? work : it.work).roster || [] : [];
}
function cardDlg() {
  const s = cardState,
    d = dlgGet('tmDlg', 'tidy cardd'),
    mask = $('eSec').checked,
    roster = cardTgtRoster();
  const lab = f => (CARD_F.find(x => x[0] === f) || [f, f])[1];
  const mAcct = v => (mask && v ? v.replace(/\d(?=[\d-]{4})/g, '*') : v);
  const show = (f, v) => (f === 'jumin' ? showJumin(v, mask) : f === 'acct' ? mAcct(v) : v);
  const gs = wsBizList();
  const opts =
    `<option value="__new__"${s.tgt === '__new__' ? ' selected' : ''}>새 기안 만들기</option>` +
    gs
      .map(
        g => `<option value="${eAttr(g.id)}"${s.tgt === g.id ? ' selected' : ''}>${esc(g.name)}${g.id === wsets.cur ? ' (지금 기안)' : ''}</option>`
      )
      .join('');
  const exNew = s.tgt === '__new__' && gs.find(x => x.name === s.newName.trim());
  let nAdd = 0,
    nUpd = 0,
    nSame = 0;
  const rows = s.P.map((p, k) => {
    const pl = cardPlan(roster, p);
    const vals = ['jumin', 'org', 'tel', 'bank', 'acct', 'addr']
      .filter(f => p[f])
      .map(f => `<span class="cd-v${pl.diff.includes(f) ? ' df' : ''}"><small>${lab(f)}</small>${esc(show(f, p[f]))}</span>`)
      .join('');
    const miss = ['jumin', 'tel', 'bank', 'acct'].filter(f => !p[f]).map(lab);
    let st;
    if (!pl.r) {
      st = '<span class="cd-st nw">새로 추가</span>';
      nAdd++;
    } else {
      const ch = pl.diff.filter(f => !s.keep[k + '|' + f]).length;
      if (!pl.fill.length && !ch) {
        st = `<span class="cd-st ok">명부와 같음</span>${pl.diff.length ? '<small>바꿀 내용 없음</small>' : ''}`;
        nSame++;
      } else {
        st = `<span class="cd-st ok">명부에 있음</span>${pl.fill.length ? `<small>빈칸 ${pl.fill.length}개 채움</small>` : ''}${ch ? `<small>${ch}개 카드 값으로</small>` : ''}`;
        nUpd++;
      }
    }
    const df = pl.diff.length
      ? `<div class="cd-df">${pl.diff
          .map(f => {
            const rv = f === 'sig' ? '' : show(f, pl.r[f] || '');
            return `<div><b>${lab(f)} 다름</b>${f === 'sig' ? '' : `<small>명부 ${esc(rv)}</small>`}<select data-cdk="${k}|${f}"><option value="card">카드 값으로</option><option value="keep"${s.keep[k + '|' + f] ? ' selected' : ''}>명부 값 유지</option></select></div>`;
          })
          .join('')}</div>`
      : '';
    return `<tr><td><b>${esc(p.name)}</b><small>${esc(p.role || '구분 없음')}${p.files.length > 1 ? ` · 카드 ${p.files.length}장` : ''}</small></td>
      <td><div class="cd-vs">${vals || '<span class="ra-b">읽은 값 없음</span>'}</div>${p.courses.length ? `<div class="cd-c">강좌: ${esc(p.courses.join(', '))}</div>` : ''}${miss.length ? `<div class="cd-w">없음: ${esc(miss.join('·'))}</div>` : ''}${p.warn.length ? `<div class="cd-w">${esc(p.warn.join(' · '))}</div>` : ''}${df}</td>
      <td class="cd-sig">${p.sig ? `<img src="${p.sig.url}" alt="${eAttr(p.name)} 서명">` : '<span class="ra-b">없음</span>'}</td><td>${st}</td></tr>`;
  }).join('');
  d.innerHTML = `<h3>강사 카드 읽기 <small>${s.P.length}명${s.P.reduce((a, p) => a + p.files.length, 0) > s.P.length ? ` (카드 ${s.P.reduce((a, p) => a + p.files.length, 0)}장)` : ''}</small></h3>
    <div class="cd-tg"><label>넣을 기안 <select id="cdTgt">${opts}</select></label>${s.tgt === '__new__' ? `<input id="cdNew" value="${eAttr(s.newName)}" placeholder="새 기안 이름" autocomplete="off">` : ''}
      <span class="hint tip" tabindex="0"><i class="ti">i</i><span class="tipbody">새 기안은 수업 없이 강사 명부만 들어갑니다. 수업(일자·장소·시간)은 그 기안의 수기 입력이나 「엑셀에서 수업 가져오기」로 넣으세요. 같은 이름의 기안이 이미 있으면 그 기안 명부에 넣습니다. 카드를 한 장씩 넣어도 같은 달 기안에 차례로 쌓입니다.</span></span>
      ${exNew ? `<span class="cd-w">「${esc(exNew.name)}」 기안이 이미 있어 그 기안 명부에 넣습니다</span>` : ''}</div>
    <div class="li-tbl"><table class="data cd-t"><thead><tr><th>강사·구분</th><th>읽은 값</th><th>서명</th><th>반영</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${s.bad.length ? `<div class="cd-w" style="margin-top:8px">읽지 못한 파일 ${s.bad.length}개: ${esc(s.bad.join(' · '))}</div>` : ''}
    <div class="td-act" style="margin-top:12px"><span class="st-src">새로 추가 ${nAdd} · 고침 ${nUpd} · 같음 ${nSame} · 서명은 신청서 「(인)」 자리에 들어갑니다</span><span style="flex:1"></span><button type="button" class="ghost" id="cdNo">취소</button><button type="button" id="cdOk"${nAdd + nUpd ? '' : ' disabled'}>${nAdd + nUpd ? `${nAdd + nUpd}명 반영` : '반영할 내용 없음'}</button></div>`;
  d.querySelector('#cdNo').onclick = () => {
    d.close();
    cardState = null;
  };
  d.querySelector('#cdTgt').onchange = e => {
    s.tgt = e.target.value;
    cardDlg();
  };
  const nw = d.querySelector('#cdNew');
  if (nw)
    nw.onchange = e => {
      s.newName = e.target.value;
      cardDlg();
    };
  d.querySelectorAll('select[data-cdk]').forEach(sl => {
    sl.onchange = () => {
      s.keep[sl.dataset.cdk] = sl.value === 'keep';
      cardDlg();
    };
  });
  d.querySelector('#cdOk').onclick = () => cardApply(d);
  if (!d.open) d.showModal();
}
async function cardApply(d) {
  const s = cardState,
    ok = d.querySelector('#cdOk');
  const nw = d.querySelector('#cdNew');
  if (nw) s.newName = nw.value;
  let it = null;
  if (s.tgt === '__new__') {
    const name = s.newName.trim();
    if (!name) {
      alert('새 기안 이름을 넣어 주세요.');
      return;
    }
    it = wsBizList().find(x => x.name === name) || null;
    if (it && !confirm(`「${name}」 기안이 이미 있습니다. 그 기안 명부에 넣을까요?`)) return;
  } else it = wsets.list.find(x => x.id === s.tgt) || null;
  const roster0 = it ? (it.id === wsets.cur ? work : it.work).roster || [] : [];
  const plans = s.P.map((p, k) => ({ p, k, pl: cardPlan(roster0, p) }));
  const over = plans.flatMap(({ p, k, pl }) =>
    pl.diff.filter(f => !s.keep[k + '|' + f]).map(f => `${p.name}: ${(CARD_F.find(x => x[0] === f) || [f, f])[1]}`)
  );
  if (
    over.length &&
    !confirm(
      `명부에 이미 있는 값 ${over.length}개를 카드 값으로 바꿉니다.\n\n${over.slice(0, 15).join('\n')}${over.length > 15 ? `\n외 ${over.length - 15}개` : ''}\n\n바꿀까요?`
    )
  )
    return;
  busyBtn(ok, '반영 중…');
  await new Promise(r => setTimeout(r, 30));
  const made = !it;
  if (!it) {
    const id = 'w' + Date.now().toString(36);
    it = { id, biz, name: s.newName.trim(), work: wsNewWork(s.newName.trim(), []), state: null, at: new Date().toISOString() };
    it.work.ym = s.ym;
    it.work.lessons = {};
    wsets.list.push(it);
  }
  wsetOpen(it.id, false);
  let add = 0,
    upd = 0;
  s.P.forEach((p, k) => {
    const pl = cardPlan(work.roster, p);
    let r = pl.r;
    const set = f => {
      if (f === 'sig') {
        r.sig = p.sig.url;
        r.sigW = p.sig.w;
        r.sigH = p.sig.h;
      } else r[f] = p[f];
    };
    if (!r) {
      r = { name: p.name, jumin: '', org: '', tel: '', bank: '', acct: '', addr: '' };
      work.roster.push(r);
      add++;
    } else if (pl.fill.length || pl.diff.some(f => !s.keep[k + '|' + f])) upd++;
    pl.fill.forEach(set);
    pl.diff.filter(f => !s.keep[k + '|' + f]).forEach(set);
    if (p.email && !r.email) r.email = p.email;
    r.card = { files: p.files, date: p.date, role: p.role, course: p.courses.join(', ') };
  });
  saveWork();
  wsetsPersist();
  d.close();
  cardState = null;
  // 강사 명부 화면으로
  editView = 'ros';
  rosView = 'cur';
  lsSet('editView', 'ros');
  if (mode !== 'edit') {
    const r = document.querySelector('#modes input[value="edit"]');
    if (r) {
      r.checked = true;
      r.dispatchEvent(new Event('change'));
    }
  } else modeChrome('edit');
  render();
  showMsg(
    `「${it.name}」 기안 명부에 강사 카드 반영 · 새로 추가 ${add}명 · 고침 ${upd}명${made && add ? ' (새 기안 — 수업은 수기 입력·엑셀에서 넣으세요)' : ''}`
  );
}
$('cardFile').addEventListener('change', e => {
  const fs = e.target.files;
  cardImport(fs).finally(() => {
    e.target.value = '';
  });
});
onPaper('click', '[data-act="cardPick"],[data-act="delSig"]', 'edit', t => {
  if (t.dataset.act === 'cardPick') {
    $('cardFile').click();
    return;
  }
  const r = work.roster[+t.dataset.i];
  if (!r || !r.sig || !confirm(`${dn(r.name)} 강사의 서명 그림을 지울까요?`)) return;
  delete r.sig;
  delete r.sigW;
  delete r.sigH;
  saveWork();
  render();
  showMsg(`${dn(r.name)} 강사의 서명을 지웠습니다`);
});
// 신청서 출력용: 이름·개인식별번호로 서명 찾기(지금 사업 구분의 모든 수기 기안 명부)
function sigFor(name, jumin) {
  const j = jkey(jumin),
    nm = exactName(dn(name));
  const rs = (wsReady ? wsBizList() : [])
    .flatMap(w => ((w.id === wsets.cur ? work : w.work).roster || []).filter(r => r.sig))
    .concat((work.roster || []).filter(r => r.sig));
  const hit = (j.length === 13 && rs.find(r => jkey(r.jumin) === j)) || null;
  if (hit) return { url: hit.sig, w: hit.sigW, h: hit.sigH };
  const byName = [...new Set(rs.filter(r => exactName(dn(r.name)) === nm && (!jkey(r.jumin) || !j || jkey(r.jumin) === j)))];
  const urls = [...new Set(byName.map(r => r.sig))];
  return urls.length === 1 ? { url: byName[0].sig, w: byName[0].sigW, h: byName[0].sigH } : null;
}
