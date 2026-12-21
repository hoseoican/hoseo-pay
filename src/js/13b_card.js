/* =====================================================================
   강사 카드(PDF) → 강사 명부: 인적사항·계좌·서명을 읽어 기안 명부에 넣음
   - 글자는 pdf.js(필요할 때만 불러옴)로 읽음. 강좌명처럼 그림으로 들어간 칸은 PDF 제목·파일 이름에서 읽음
   - 서명: 맨 아래 「(인)·(서명)·(인 서명)」 줄 근처(줄 글자가 없으면 양식의 서명 자리)에서 ① 그림 조각 → ② 펜 손글씨 선(양식 사진·글자는 빼고 그림)
     흰 배경을 지우고 여백을 잘라 명부 sig(PNG data URL). 못 찾으면 확인 창에서 서명 사진을 넣음
   - 사진·손글씨 카드(아이폰 등으로 사진 위에 펜으로 적은 PDF): 글자를 읽을 수 없어 확인 창에서 카드 그림을 보며 직접 입력
     이름·구분·강좌는 파일 이름(「홍길동_강좌_보조강사_2일차」), 작성 월은 PDF를 만든 날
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
    .filter(i => i.s.trim()); // 띄어쓰기만 있는 조각은 버림(다른 글자 위에 겹쳐 놓이는 PDF가 있음) → 글자 사이 간격으로 띄어쓰기
  const lines = [];
  items
    .sort((a, b) => b.y - a.y || a.x - b.x)
    .forEach(it => {
      let L = lines.find(l => Math.abs(l.y - it.y) <= 2.5);
      if (!L) lines.push((L = { y: it.y, items: [] }));
      L.items.push(it);
    });
  lines.forEach(L => {
    L.items.sort((a, b) => a.x - b.x);
    let t = '',
      end = null;
    L.items.forEach(it => {
      if (end !== null && it.x - end > Math.max(1.2, it.h * 0.18)) t += ' ';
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
// 서명란 「(인)」 「(서명)」 「(인 서명)」
const CARD_SIG_RE = /\((?:인|서명)[^)]{0,3}\)/;
// 서명: 서명 자리를 정하고 ① 그 자리에 놓인 그림 조각 → ② 없으면 손글씨(선)만 그려서 잘라냄 → 흰 배경 투명·여백 자르기
// 서명 자리 = 맨 아래 「(인)」 줄 근처, 그 줄 글자가 없으면(사진으로 만든 카드) 강사 카드 양식의 서명 자리(오른쪽 아래)
async function cardSig(page, lines) {
  const W = page.view[2],
    H = page.view[3];
  const sl = lines.filter(l => CARD_SIG_RE.test(l.n)).sort((a, b) => a.y - b.y)[0];
  const reg = sl ? [sl.x0 - 10, sl.y - 30, W, sl.y + 34] : [W * 0.74, H * 0.105, W * 0.995, H * 0.165];
  const inter = r => Math.max(0, Math.min(r[2], reg[2]) - Math.max(r[0], reg[0])) * Math.max(0, Math.min(r[3], reg[3]) - Math.max(r[1], reg[1]));
  const sel = (await pdfPageImages(page)).filter(o => {
    const a = (o.r[2] - o.r[0]) * (o.r[3] - o.r[1]);
    return a > 0 && a < 0.25 * W * H && inter(o.r) > 0.5 * a && o.r[2] - o.r[0] < 260;
  });
  if (sel.length) {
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
    const r = sigClean(c);
    if (r) return r;
  }
  // 손글씨(펜으로 그린 선): 글자가 있는 카드면 「(」 앞쪽부터만(이름 제외)
  let vreg = reg;
  if (sl) {
    const pi = sl.items.filter(i => /\(/.test(i.s)).pop();
    if (pi) vreg = [pi.x - 45, reg[1], reg[2], reg[3]];
  }
  return sigVector(page, vreg, !!sl);
}
// 쪽의 한 부분을 큰 그림(양식 사진) 없이 그려 손글씨만 남김(글자가 있는 카드는 글자도 뺌)
async function sigVector(page, reg, noText) {
  const S = 8, // 펜 선은 크게 그려야 매끈함
    vp = page.getViewport({ scale: S }),
    area = vp.width * vp.height;
  const [vx0, vy0] = vp.convertToViewportPoint(reg[0], reg[3]),
    [vx1, vy1] = vp.convertToViewportPoint(reg[2], reg[1]);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(vx1 - vx0));
  c.height = Math.max(1, Math.ceil(vy1 - vy0));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const px = new Proxy(ctx, {
    get(t, k) {
      if (k === 'drawImage')
        return (...a) => {
          const n = a.length,
            dw = n === 3 ? a[0].width : n === 5 ? a[3] : a[7],
            dh = n === 3 ? a[0].height : n === 5 ? a[4] : a[8],
            m = t.getTransform();
          if ((Math.abs(dw * m.a) + Math.abs(dh * m.c)) * (Math.abs(dw * m.b) + Math.abs(dh * m.d)) > 0.2 * area) return; // 양식 사진
          t.drawImage(...a);
        };
      // 글자가 있는 카드: 글자는 채우기(fill)·fillText로 그려지고 펜 손글씨는 선(stroke) → 채우기·글자를 빼고 그림
      if (noText && (k === 'fill' || k === 'fillText' || k === 'strokeText')) return () => {};
      const v = t[k];
      return typeof v === 'function' ? v.bind(t) : v;
    },
    set(t, k, v) {
      t[k] = v;
      return true;
    }
  });
  await page.render({ canvasContext: px, viewport: vp, transform: [1, 0, 0, 1, -vx0, -vy0] }).promise;
  return sigClean(c);
}
// 쪽 전체 그림(확인 창에서 보고 입력)
async function cardPreview(page) {
  const vp = page.getViewport({ scale: 1400 / page.view[2] }), // 손글씨를 크게 볼 수 있게
    c = document.createElement('canvas');
  c.width = Math.round(vp.width);
  c.height = Math.round(vp.height);
  await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
  return c.toDataURL('image/jpeg', 0.82);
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
  // 이름·구분: 「홍길동(보조강사)」 줄 → 서명 줄 「성 명 : 홍길동 (인)」 → PDF 제목 「(홍길동)_…」
  const nl = lines.find(l => roleRe.test(l.t) && /[가-힣]{2,}\s*\(?\s*(주\s*강\s*사|보\s*조\s*강\s*사)/.test(l.t) && !/일반강사|호봉/.test(l.n));
  if (nl) {
    const m = nl.t.match(/([가-힣]{2,6})\s*\(?\s*(주\s*강\s*사|보\s*조\s*강\s*사)/);
    if (m) {
      c.name = m[1];
      c.role = m[2].replace(/\s/g, '');
    }
  }
  const sl = lines.filter(l => /성명[:：]?[가-힣]{2,6}\((?:인|서명)[^)]{0,3}\)/.test(l.n)).sort((a, b) => a.y - b.y)[0];
  const signer = sl ? (sl.n.match(/성명[:：]?([가-힣]{2,6})\(/) || [])[1] || '' : '';
  const t0 = String(title || '').replace(/\.(hwpx?|pdf|docx?)$/i, ''),
    f0 = String(fname || '').replace(/\.pdf$/i, '');
  const tName = (t0.match(/^\s*\(([가-힣]{2,6})\)/) || [])[1] || '',
    fName = (f0.match(/^\s*\(?([가-힣]{2,4})\)?(?=[_\s])/) || [])[1] || ''; // 파일 이름 「홍길동_강좌_보조강사_2일차」
  if (!c.name) c.name = signer || tName || fName;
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
  // 이메일: 글자마다 띄어 쓴 카드(「h o n g @ n a v e r . c o m」)는 띄어쓰기를 뺀 글자에서
  const em = all.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/) || allN.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/);
  if (em) c.email = em[0];
  // 소속(근무기관명)·주소(도로명 주소)
  c.org = val(lines.find(l => /기관명[:：]/.test(l.n))).replace(/^[-–\s]+/, '');
  c.addr = val(lines.find(l => /(도로명주소|자택주소)[:：]/.test(l.n))).replace(/^[-–\s]+/, '');
  // 은행·계좌·예금주
  // 「은행명」 칸 이름 자리에 은행을 적은 카드(「국민은행( , 계좌번호: …」)도 있음 → 계좌번호 줄에서 은행 이름
  let bi = lines.findIndex(l => /은행명/.test(l.n));
  if (bi < 0) bi = lines.findIndex(l => /계좌번호/.test(l.n));
  if (bi >= 0) {
    const bn = lines[bi].n + (lines[bi + 1] ? lines[bi + 1].n : '');
    c.bank = ((bn.match(/은행명[:：]?([^,，():：]+?)[,，)]/) || [])[1] || '').trim();
    if (!c.bank)
      c.bank =
        (bn.split('계좌번호')[0].match(/(?:필수\*?)?([가-힣]{1,8}(?:은행|뱅크)|농협|축협|수협|우체국|새마을금고|신협|산림조합)/) || [])[1] || '';
    c.acct = ((bn.match(/계좌번호[:：]?([\d-]{6,})/) || [])[1] || '').replace(/^-+|-+$/g, '');
    // 예금주: 「예금주 성명: 홍길동」 「예금주 성명 홍길동:」(쌍점이 뒤에) 「예금주 성(줄바꿈)입금계좌 명: 홍길동」(칸 이름이 두 줄에 걸침)
    const LAB = /입금|계좌|성명|^명|^성/;
    const h1 = (bn.match(/예금주(?:성명)?[:：]?([가-힣]{2,6})/) || [])[1] || '';
    c.holder = h1 && !LAB.test(h1) ? h1 : (bn.match(/예금주[^:：,，]*[:：]([가-힣]{2,6})/) || [])[1] || '';
    if (c.name && bn.slice(bn.indexOf('예금주')).includes(c.name)) c.holder = c.name;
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
  return c;
}
async function cardRead(file) {
  const lib = await pdfjsLoad();
  const doc = await lib.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isOffscreenCanvasSupported: false,
    cMapUrl: PDFJS_URL.replace('build/', 'cmaps/'),
    cMapPacked: true,
    standardFontDataUrl: PDFJS_URL.replace('build/', 'standard_fonts/')
  }).promise;
  try {
    let info = {};
    try {
      info = (await doc.getMetadata()).info || {};
    } catch (e) {}
    const p1 = await doc.getPage(1),
      lines = await cardLines(p1);
    const c = cardParse(lines, info.Title || '', file.name);
    // 작성일을 못 읽으면 PDF를 만든 날(D:20261110…)
    const cd = String(info.CreationDate || '').match(/D:(20\d{2})(\d{2})(\d{2})/);
    if (!c.date && cd) c.date = `${cd[1]}-${cd[2]}-${cd[3]}`;
    // 사진으로 만든 카드(쪽 대부분이 그림 한 장)에 손글씨로 적은 것 → 글자를 읽을 수 없어 직접 입력
    const W = p1.view[2] * p1.view[3];
    const photo = (await pdfPageImages(p1)).some(o => (o.r[2] - o.r[0]) * (o.r[3] - o.r[1]) > 0.5 * W);
    if (photo && !c.jumin) {
      c.manual = true;
      c.warn.push('사진·손글씨 카드라 글자를 읽을 수 없습니다 — 카드 그림을 보고 입력하세요');
    } else if (!c.jumin && !/강사\s*카드/.test(lines.map(l => l.t).join(''))) c.warn.push('강사 카드 양식이 아닌 것 같습니다');
    try {
      c.preview = await cardPreview(p1);
    } catch (e) {}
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
      P.push({ ...c, files: [c.file], courses: c.course ? [c.course] : [], warn: [...c.warn], edit: !!c.manual });
      return;
    }
    p.files.push(c.file);
    if (c.course && !p.courses.includes(c.course)) p.courses.push(c.course);
    ['jumin', 'org', 'addr', 'tel', 'email', 'bank', 'acct', 'role', 'date'].forEach(f => {
      if (!p[f] && c[f]) p[f] = c[f];
    });
    if (!p.sig && c.sig) p.sig = c.sig;
    if (!p.preview && c.preview) p.preview = c.preview;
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
    const bad = [];
    if (p.jumin && p.jumin.length !== 13) bad.push(`개인식별번호 ${p.jumin.length}자리(13자리여야 함)`);
    if (!p.sig) bad.push('서명 없음 — 「서명 그림 넣기」로 넣으세요');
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
    const inp = (f, ph, w) =>
      `<label><span>${lab(f) || f}</span><input data-cdf="${k}|${f}" value="${eAttr(p[f] || '')}" placeholder="${eAttr(ph)}"${w ? ` style="width:${w}px"` : ''} autocomplete="off"></label>`;
    const ed = p.edit
      ? `<tr class="cd-ed"><td colspan="4"><div class="cd-eg">
        <div class="cd-pv">${p.preview ? `<img src="${p.preview}" data-cdz="${k}" alt="${eAttr(p.name)} 강사 카드 그림" title="누르면 크게 봅니다">` : '<span class="ra-b">카드 그림 없음</span>'}<small>카드 그림을 누르면 크게 봅니다</small></div>
        <div class="cd-fm">
          <label><span>이름</span><input data-cdf="${k}|name" value="${eAttr(p.name)}" autocomplete="off"></label>
          <label><span>구분</span><select data-cdf="${k}|role">${['', '주강사', '보조강사'].map(r => `<option value="${r}"${p.role === r ? ' selected' : ''}>${r || '구분 없음'}</option>`).join('')}</select></label>
          ${inp('jumin', '13자리 숫자')}${inp('org', '근무기관명')}${inp('addr', '도로명 주소')}${inp('tel', '010-0000-0000')}
          <label><span>이메일</span><input data-cdf="${k}|email" value="${eAttr(p.email || '')}" autocomplete="off"></label>
          ${inp('bank', '은행')}${inp('acct', '계좌번호')}
          <div class="cd-sgrow"><span>서명</span>${p.sig ? `<img src="${p.sig.url}" alt="서명">` : '<b class="cd-w">없음</b>'}<label class="cd-sgup">${p.sig ? '다른 그림으로' : '서명 그림 넣기'}<input type="file" accept="image/*" data-cds="${k}" hidden></label></div>
        </div></div></td></tr>`
      : '';
    return `<tr${p.edit ? ' class="cd-on"' : ''}><td><b>${esc(p.name)}</b><small>${esc(p.role || '구분 없음')}${p.files.length > 1 ? ` · 카드 ${p.files.length}장` : ''}</small><button type="button" class="ghost cd-edb" data-cde="${k}">${p.edit ? '입력 닫기' : p.manual ? '직접 입력' : '고치기'}</button></td>
      <td><div class="cd-vs">${vals || '<span class="ra-b">읽은 값 없음</span>'}</div>${p.courses.length ? `<div class="cd-c">강좌: ${esc(p.courses.join(', '))}</div>` : ''}${miss.length ? `<div class="cd-w">없음: ${esc(miss.join('·'))}</div>` : ''}${p.warn.length ? `<div class="cd-w">${esc(p.warn.join(' · '))}</div>` : ''}${bad.length ? `<div class="cd-w bad">${esc(bad.join(' · '))}</div>` : ''}${df}</td>
      <td class="cd-sig">${p.sig ? `<img src="${p.sig.url}" alt="${eAttr(p.name)} 서명">` : '<span class="ra-b">없음</span>'}</td><td>${st}</td></tr>${ed}`;
  }).join('');
  d.innerHTML = `<h3>강사 카드 읽기 <small>${s.P.length}명${s.P.reduce((a, p) => a + p.files.length, 0) > s.P.length ? ` (카드 ${s.P.reduce((a, p) => a + p.files.length, 0)}장)` : ''}</small></h3>
    <div class="cd-tg"><label>넣을 기안 <select id="cdTgt">${opts}</select></label>${s.tgt === '__new__' ? `<input id="cdNew" value="${eAttr(s.newName)}" placeholder="새 기안 이름" autocomplete="off">` : ''}
      <span class="hint tip" tabindex="0"><i class="ti">i</i><span class="tipbody">새 기안은 수업 없이 강사 명부만 들어갑니다. 수업(일자·장소·시간)은 그 기안의 수기 입력이나 「엑셀에서 수업 가져오기」로 넣으세요. 같은 이름의 기안이 이미 있으면 그 기안 명부에 넣습니다. 카드를 한 장씩 넣어도 같은 달 기안에 차례로 쌓입니다.</span></span>
      ${exNew ? `<span class="cd-w">「${esc(exNew.name)}」 기안이 이미 있어 그 기안 명부에 넣습니다</span>` : ''}</div>
    <div class="li-tbl"><table class="data cd-t"><thead><tr><th>강사·구분</th><th>읽은 값</th><th>서명</th><th>반영</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${s.bad.length ? `<div class="cd-w" style="margin-top:8px">읽지 못한 파일 ${s.bad.length}개: ${esc(s.bad.join(' · '))}</div>` : ''}
    <div class="cd-zoom" id="cdZoom" hidden><img alt="강사 카드 크게 보기"><span>누르면 닫힘</span></div>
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
  // 직접 입력·고치기
  d.querySelectorAll('[data-cde]').forEach(b => {
    b.onclick = () => {
      const p = s.P[+b.dataset.cde];
      p.edit = !p.edit;
      cardDlg();
    };
  });
  d.querySelectorAll('[data-cdf]').forEach(el => {
    el.onchange = () => {
      const [k, f] = el.dataset.cdf.split('|'),
        p = s.P[+k];
      let v = el.value.trim();
      if (f === 'jumin') v = v.replace(/\D/g, '');
      if (f === 'tel') {
        const m = v.replace(/\D/g, '').match(/^(01\d)(\d{3,4})(\d{4})$/);
        if (m) v = `${m[1]}-${m[2]}-${m[3]}`;
      }
      if (f === 'name') v = v.replace(/\s+/g, '');
      p[f] = v;
      cardDlg();
    };
  });
  d.querySelectorAll('[data-cds]').forEach(el => {
    el.onchange = async () => {
      const p = s.P[+el.dataset.cds],
        f = el.files && el.files[0];
      if (!f) return;
      const r = await sigFromImage(f);
      if (r) {
        p.sig = r;
        p.warn = p.warn.filter(w => w !== '서명을 찾지 못함');
      } else alert('그림에서 서명을 찾지 못했습니다. 흰 바탕에 쓴 서명 사진을 넣어 주세요.');
      cardDlg();
    };
  });
  const zm = d.querySelector('#cdZoom');
  d.querySelectorAll('[data-cdz]').forEach(im => {
    im.onclick = () => {
      zm.querySelector('img').src = im.src;
      zm.hidden = false;
    };
  });
  zm.onclick = () => (zm.hidden = true);
  d.querySelector('#cdOk').onclick = () => cardApply(d);
  if (!d.open) d.showModal();
}
// 서명 사진·그림 파일 → 흰 바탕 지우고 여백 자르기
async function sigFromImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)),
      c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.naturalWidth * k));
    c.height = Math.max(1, Math.round(im.naturalHeight * k));
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(im, 0, 0, c.width, c.height);
    return sigClean(c);
  } catch (e) {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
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
onPaper('click', '[data-act="cardPick"]', 'edit', () => $('cardFile').click());
// 서명 고치기·그리기·지우기는 13c_sig.js 「서명」 창
// 신청서 출력용: 이름·개인식별번호로 서명 찾기(지금 사업 구분의 모든 수기 기안 명부)
// 명부 줄의 그림(f = 'sig' 서명 · 'bk' 통장 사본): 지금 사업 기안 명부에서 개인식별번호 → 같은 이름이 한 그림뿐일 때
function rosImgFor(f, name, jumin) {
  const j = jkey(jumin),
    nm = exactName(dn(name));
  const rs = (wsReady ? wsBizList() : [])
    .flatMap(w => ((w.id === wsets.cur ? work : w.work).roster || []).filter(r => r[f]))
    .concat((work.roster || []).filter(r => r[f]));
  const at = r => ({ url: r[f], w: r[f + 'W'], h: r[f + 'H'] });
  const hit = (j.length === 13 && rs.find(r => jkey(r.jumin) === j)) || null;
  if (hit) return at(hit);
  const byName = [...new Set(rs.filter(r => exactName(dn(r.name)) === nm && (!jkey(r.jumin) || !j || jkey(r.jumin) === j)))];
  const urls = [...new Set(byName.map(r => r[f]))];
  return urls.length === 1 ? at(byName[0]) : null;
}
const sigFor = (name, jumin) => rosImgFor('sig', name, jumin);
