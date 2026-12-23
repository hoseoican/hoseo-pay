/* =====================================================================
   그림 다듬기(서명 13c · 통장 사본 13e 공통) + 강사 명부 칸에 파일 바로 놓기
   - imgCanvasOf(파일) → 캔버스(그림 · PDF 첫 쪽)
   - cropBox(자리, {free, find, onChange}): 점 네 개로 남길 부분 고르기. free = 네 모서리를 따로(비스듬한 사진 펴기), 아니면 네모 상자
   - 여백 자동: cropFindSheet(종이 · 통장) / cropFindInk(글씨). 못 찾으면 전체
   - 자르기 전 그림은 저장하지 않음(창을 닫으면 사라짐)
   ===================================================================== */
const CROP = { src: 2800, view: 760, find: 260 };
const CROP_PT = ['왼쪽 위', '오른쪽 위', '오른쪽 아래', '왼쪽 아래'];

/* ---------- 파일 → 캔버스 ---------- */
function newCanvas(w, h, fill) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  if (fill) {
    const x = c.getContext('2d');
    x.fillStyle = fill;
    x.fillRect(0, 0, c.width, c.height);
  }
  return c;
}
const isPdfFile = f => /pdf$/i.test(f.type || '') || /\.pdf$/i.test(f.name || '');
const isImgFile = f => /^image\//.test(f.type || '') || /\.(png|jpe?g|gif|bmp|webp|heic|heif)$/i.test(f.name || '');
function imgLoad(src) {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('그림 파일을 읽지 못했습니다. JPG · PNG로 바꿔 넣어 주세요(아이폰 HEIC 사진은 읽지 못합니다)'));
    i.src = src;
  });
}
function imgToCanvas(im, max) {
  const W = im.naturalWidth || im.width,
    H = im.naturalHeight || im.height,
    k = Math.min(1, max / Math.max(W, H)),
    c = newCanvas(W * k, H * k, '#fff'),
    x = c.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(im, 0, 0, c.width, c.height);
  return c;
}
async function imgCanvasOf(f, max = CROP.src) {
  if (isPdfFile(f)) {
    const lib = await pdfjsLoad(),
      pdf = await lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise,
      pg = await pdf.getPage(1),
      v0 = pg.getViewport({ scale: 1 }),
      viewport = pg.getViewport({ scale: Math.min(4, max / Math.max(v0.width, v0.height)) }),
      c = newCanvas(viewport.width, viewport.height, '#fff');
    await pg.render({ canvasContext: c.getContext('2d'), viewport }).promise;
    return c;
  }
  if (!isImgFile(f)) throw new Error('그림(JPG · PNG) 또는 PDF 파일을 넣어 주세요');
  const url = URL.createObjectURL(f);
  try {
    return imgToCanvas(await imgLoad(url), max);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* ---------- 펴서 자르기 ---------- */
const ptDist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const boxQ = (x0, y0, x1, y1) => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1]
];
// 네모 (0,0)-(w,h) → 그림 위 네 점으로 보내는 투영 변환 8개 값
function quadMap(w, h, q) {
  const A = [],
    B = [];
  boxQ(0, 0, w, h).forEach(([x, y], i) => {
    const [u, v] = q[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]);
    B.push(u, v);
  });
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    [B[c], B[p]] = [B[p], B[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c || !A[r][c]) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
      B[r] -= f * B[c];
    }
  }
  return B.map((b, i) => b / A[i][i]);
}
// 네 점 안쪽만 반듯하게 펴서 새 캔버스로(긴 쪽 max까지, 원본보다 키우지 않음)
function quadCut(src, q, max) {
  const w0 = Math.max(ptDist(q[0], q[1]), ptDist(q[3], q[2])),
    h0 = Math.max(ptDist(q[0], q[3]), ptDist(q[1], q[2])),
    k = Math.min(1, max / Math.max(w0, h0)),
    out = newCanvas(w0 * k, h0 * k, '#fff'),
    W = out.width,
    H = out.height,
    g = out.getContext('2d', { willReadFrequently: true });
  const flat = Math.abs(q[0][1] - q[1][1]) + Math.abs(q[3][1] - q[2][1]) + Math.abs(q[0][0] - q[3][0]) + Math.abs(q[1][0] - q[2][0]) < 0.5;
  if (flat) {
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, q[0][0], q[0][1], w0, h0, 0, 0, W, H);
    return out;
  }
  const sw = src.width,
    sh = src.height,
    S = src.getContext('2d').getImageData(0, 0, sw, sh).data,
    I = g.createImageData(W, H),
    D = I.data,
    m = quadMap(W, H, q);
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i += 4) {
      const d = m[6] * x + m[7] * y + 1,
        u = Math.min(sw - 1.001, Math.max(0, (m[0] * x + m[1] * y + m[2]) / d)),
        v = Math.min(sh - 1.001, Math.max(0, (m[3] * x + m[4] * y + m[5]) / d)),
        x0 = u | 0,
        y0 = v | 0,
        fx = u - x0,
        fy = v - y0,
        a = (y0 * sw + x0) * 4,
        b = a + sw * 4;
      for (let c = 0; c < 3; c++) D[i + c] = (S[a + c] * (1 - fx) + S[a + 4 + c] * fx) * (1 - fy) + (S[b + c] * (1 - fx) + S[b + 4 + c] * fx) * fy;
      D[i + 3] = 255;
    }
  g.putImageData(I, 0, 0);
  return out;
}

/* ---------- 여백 자동 ---------- */
// 작게 줄인 그림의 화소 { c, W, H, D, k: 원본 배율 }
function cropSmall(src, long) {
  const c = imgToCanvas(src, long);
  return {
    W: c.width,
    H: c.height,
    D: c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data,
    kx: src.width / c.width,
    ky: src.height / c.height
  };
}
// 켜진 점들의 테두리 상자 → 원본 좌표 네 점(여백 pad 비율). 한두 점짜리 티끌은 뺌
function maskBox(on, s, pad) {
  const { W, H } = s,
    cx = new Array(W).fill(0),
    cy = new Array(H).fill(0);
  on.forEach((v, i) => v && (cx[i % W]++, cy[(i / W) | 0]++));
  const a = cx.findIndex(n => n > 1),
    b = cx.findLastIndex(n => n > 1),
    t = cy.findIndex(n => n > 1),
    e = cy.findLastIndex(n => n > 1);
  if (a < 0 || t < 0 || b - a < 3 || e - t < 2) return null;
  const p = Math.max(1, Math.max(b - a, e - t) * pad);
  return boxQ(Math.max(0, a - p) * s.kx, Math.max(0, t - p) * s.ky, Math.min(W, b + 1 + p) * s.kx, Math.min(H, e + 1 + p) * s.ky);
}
// 종이 · 통장: 가장자리 색과 다른 부분을 찾아, 한 덩어리 사각형이면 그 네 모서리 / 아니면 내용이 있는 상자
function cropFindSheet(src) {
  const s = cropSmall(src, CROP.find),
    { W, H, D } = s,
    N = W * H,
    edge = [[], [], []];
  for (let i = 0; i < N; i++) {
    const x = i % W,
      y = (i / W) | 0;
    if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) edge.forEach((L, c) => L.push(D[i * 4 + c]));
  }
  const bg = edge.map(L => L.sort((a, b) => a - b)[L.length >> 1]),
    dif = new Uint8Array(N),
    hist = new Array(256).fill(0);
  for (let i = 0; i < N; i++) {
    dif[i] = Math.min(255, Math.max(...bg.map((v, c) => Math.abs(D[i * 4 + c] - v))));
    hist[dif[i]]++;
  }
  // 두 무리로 나누는 값(오츠)
  let sum = 0,
    wB = 0,
    sB = 0,
    best = 0,
    th = 0;
  hist.forEach((n, v) => (sum += n * v));
  hist.forEach((n, v) => {
    wB += n;
    sB += n * v;
    if (!wB || wB === N) return;
    const g = wB * (N - wB) * (sB / wB - (sum - sB) / (N - wB)) ** 2;
    if (g > best) [best, th] = [g, v];
  });
  const cut = Math.min(90, Math.max(26, th)),
    raw = Uint8Array.from(dif, v => (v > cut ? 1 : 0)),
    on = raw.slice();
  // 끊긴 테두리를 잇게 한 점씩 넓힘
  for (let i = 0; i < N; i++) if (raw[i]) [i % W ? i - 1 : i, (i + 1) % W ? i + 1 : i, i - W, i + W].forEach(j => j >= 0 && j < N && (on[j] = 1));
  // 가장 큰 덩어리
  const lab = new Int32Array(N),
    st = [];
  let top = null;
  for (let i = 0, id = 0; i < N; i++) {
    if (!on[i] || lab[i]) continue;
    const pts = [];
    lab[i] = ++id;
    st.push(i);
    while (st.length) {
      const j = st.pop(),
        x = j % W;
      pts.push(j);
      for (const n of [x ? j - 1 : -1, x < W - 1 ? j + 1 : -1, j - W, j + W])
        if (n >= 0 && n < N && on[n] && !lab[n]) {
          lab[n] = id;
          st.push(n);
        }
    }
    if (!top || pts.length > top.length) top = pts;
  }
  const full = boxQ(0, 0, src.width, src.height);
  if (!top) return full;
  const ext = f => top.reduce((a, j) => (f(j % W, (j / W) | 0) > f(a % W, (a / W) | 0) ? j : a)),
    c4 = [ext((x, y) => -x - y), ext((x, y) => x - y), ext((x, y) => x + y), ext((x, y) => y - x)].map(j => [j % W, (j / W) | 0]),
    area = Math.abs(c4.reduce((a, p, i) => a + p[0] * c4[(i + 1) % 4][1] - c4[(i + 1) % 4][0] * p[1], 0)) / 2,
    lo = new Array(H).fill(W),
    hi = new Array(H).fill(-1);
  top.forEach(j => {
    const x = j % W,
      y = (j / W) | 0;
    lo[y] = Math.min(lo[y], x);
    hi[y] = Math.max(hi[y], x);
  });
  const span = hi.reduce((a, h, y) => a + Math.max(0, h - lo[y] + 1), 0);
  let all = 0,
    inside = 0;
  for (let i = 0; i < N; i++) if (raw[i]) (all++, i % W >= lo[(i / W) | 0] && i % W <= hi[(i / W) | 0] && inside++);
  if (area > N * 0.12 && span < area * 1.15 && span > area * 0.86 && inside > all * 0.9 && quadOk(c4, Math.max(W, H)))
    return c4.map(([x, y], i) => [(x + (i === 1 || i === 2 ? 1 : 0)) * s.kx, (y + (i > 1 ? 1 : 0)) * s.ky]);
  return maskBox(raw, s, 0.015) || full;
}
// 바탕 밝기(그늘진 종이도 고르게): 칸마다 밝은 쪽 값 → 부드럽게 이은 함수
function paperLight(D, W, H) {
  const z = Math.max(8, Math.ceil(Math.max(W, H) / 14)),
    gw = Math.ceil(W / z),
    gh = Math.ceil(H / z),
    step = Math.max(1, z >> 4),
    G = [];
  for (let gy = 0; gy < gh; gy++)
    for (let gx = 0; gx < gw; gx++) {
      const L = [];
      for (let y = gy * z; y < Math.min(H, gy * z + z); y += step)
        for (let x = gx * z; x < Math.min(W, gx * z + z); x += step) {
          const j = (y * W + x) * 4;
          L.push(0.299 * D[j] + 0.587 * D[j + 1] + 0.114 * D[j + 2]);
        }
      L.sort((a, b) => a - b);
      G.push(L[Math.floor(L.length * 0.85)]);
    }
  const at = (x, y) => G[Math.min(gh - 1, Math.max(0, y)) * gw + Math.min(gw - 1, Math.max(0, x))],
    M = G.map((v, i) => {
      let m = v;
      for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) m = Math.max(m, at((i % gw) + dx, ((i / gw) | 0) + dy) * 0.96);
      return Math.max(60, m);
    }),
    mt = (x, y) => M[Math.min(gh - 1, Math.max(0, y)) * gw + Math.min(gw - 1, Math.max(0, x))];
  return (x, y) => {
    const u = x / z - 0.5,
      v = y / z - 0.5,
      a = Math.floor(u),
      b = Math.floor(v),
      fx = u - a,
      fy = v - b;
    return (mt(a, b) * (1 - fx) + mt(a + 1, b) * fx) * (1 - fy) + (mt(a, b + 1) * (1 - fx) + mt(a + 1, b + 1) * fx) * fy;
  };
}
// 글씨(서명): 둘레 바탕보다 뚜렷이 어두운 부분의 상자
function cropFindInk(src) {
  const s = cropSmall(src, 420),
    { W, H, D } = s,
    bg = paperLight(D, W, H),
    on = new Uint8Array(W * H);
  for (let i = 0; i < on.length; i++)
    on[i] = (0.299 * D[i * 4] + 0.587 * D[i * 4 + 1] + 0.114 * D[i * 4 + 2]) / bg(i % W, (i / W) | 0) < 0.72 ? 1 : 0;
  return maskBox(on, s, 0.05) || boxQ(0, 0, src.width, src.height);
}

/* ---------- 자르기 판 ---------- */
// 시계 방향으로 볼록하고 너무 좁지 않은 네 점인지
function quadOk(q, long) {
  return q.every((p, i) => {
    const a = q[(i + 1) % 4],
      b = q[(i + 2) % 4];
    return ptDist(p, a) > long * 0.03 && (a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0]) > 0;
  });
}
function cropBox(host, { free, find, onChange }) {
  host.innerHTML = `<div class="cr-stage"><canvas class="cr-cv"></canvas><canvas class="cr-lp" width="112" height="112" hidden aria-hidden="true"></canvas>${CROP_PT.map(
    (t, i) => `<button type="button" class="cr-pt" data-crp="${i}" aria-label="${t} 점 · 화살표 키로 옮김"></button>`
  ).join('')}</div>
    <div class="cr-tools" role="group" aria-label="자르기 도구"><button type="button" class="b-sub sm" data-cr="auto">여백 자동</button><button type="button" class="ghost sm" data-cr="full">전체 쓰기</button><button type="button" class="ghost sm" data-cr="left">왼쪽 돌리기</button><button type="button" class="ghost sm" data-cr="right">오른쪽 돌리기</button></div>`;
  const stage = host.querySelector('.cr-stage'),
    cv = host.querySelector('.cr-cv'),
    lp = host.querySelector('.cr-lp'),
    pts = [...host.querySelectorAll('.cr-pt')];
  let src = null,
    view = null,
    q = null,
    dirty = false,
    raf = 0,
    drag = null;
  const full = () => boxQ(0, 0, src.width, src.height);
  const draw = () => {
    raf = 0;
    if (!src) return;
    const g = cv.getContext('2d'),
      kx = cv.width / src.width,
      ky = cv.height / src.height,
      P = q.map(p => [p[0] * kx, p[1] * ky]),
      path = L => L.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
    g.drawImage(view, 0, 0);
    g.fillStyle = 'rgba(28,16,17,.56)';
    g.beginPath();
    g.rect(0, 0, cv.width, cv.height);
    path([...P].reverse());
    g.closePath();
    g.fill('evenodd');
    g.lineWidth = Math.max(2, cv.width / 380);
    g.strokeStyle = '#fff';
    g.beginPath();
    path(P);
    g.closePath();
    g.stroke();
    pts.forEach((b, i) => {
      b.style.left = (q[i][0] / src.width) * 100 + '%';
      b.style.top = (q[i][1] / src.height) * 100 + '%';
    });
  };
  const changed = mark => {
    if (mark) dirty = true;
    if (!raf) raf = requestAnimationFrame(draw);
    onChange();
  };
  // 점 하나 옮기기: 네모 상자면 이웃 점도 같이
  const setPt = (i, x, y) => {
    x = Math.min(src.width, Math.max(0, x));
    y = Math.min(src.height, Math.max(0, y));
    const n = q.map(p => [...p]);
    n[i] = [x, y];
    if (!free) {
      n[i % 2 ? i - 1 : i + 1][1] = y;
      n[3 - i][0] = x;
    }
    if (!quadOk(n, Math.max(src.width, src.height))) return;
    q = n;
    changed(true);
  };
  const shift = (base, dx, dy) => {
    const X = base.map(p => p[0]),
      Y = base.map(p => p[1]);
    dx = Math.min(src.width - Math.max(...X), Math.max(-Math.min(...X), dx));
    dy = Math.min(src.height - Math.max(...Y), Math.max(-Math.min(...Y), dy));
    q = base.map(p => [p[0] + dx, p[1] + dy]);
    changed(true);
  };
  const rotate = k => {
    const { width: W, height: H } = src,
      c = newCanvas(H, W, '#fff'),
      x = c.getContext('2d');
    x.translate(c.width / 2, c.height / 2);
    x.rotate((k * Math.PI) / 2);
    x.drawImage(src, -W / 2, -H / 2);
    const r = q.map(([a, b]) => (k > 0 ? [H - b, a] : [b, W - a]));
    q = k > 0 ? [r[3], r[0], r[1], r[2]] : [r[1], r[2], r[3], r[0]];
    setSrc(c);
    changed(true);
  };
  const setSrc = c => {
    src = c;
    const k = Math.min(3, CROP.view / c.width, (CROP.view * 0.75) / c.height);
    view = newCanvas(c.width * k, c.height * k);
    const x = view.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(c, 0, 0, view.width, view.height);
    cv.width = view.width;
    cv.height = view.height;
  };
  // 손끝에 가린 모서리를 크게
  const loupe = i => {
    const g = lp.getContext('2d'),
      r = (Math.max(src.width, src.height) / CROP.view) * 20;
    g.fillStyle = '#2b2324';
    g.fillRect(0, 0, 112, 112);
    g.drawImage(src, q[i][0] - r, q[i][1] - r, r * 2, r * 2, 0, 0, 112, 112);
    g.strokeStyle = '#E11D48';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(56, 42);
    g.lineTo(56, 70);
    g.moveTo(42, 56);
    g.lineTo(70, 56);
    g.stroke();
    lp.hidden = false;
    lp.classList.toggle('r', q[i][0] < src.width / 2);
  };
  const posOf = e => {
    const b = cv.getBoundingClientRect();
    return [((e.clientX - b.left) / b.width) * src.width, ((e.clientY - b.top) / b.height) * src.height];
  };
  const inside = p => q.every((a, i) => (q[(i + 1) % 4][0] - a[0]) * (p[1] - a[1]) - (q[(i + 1) % 4][1] - a[1]) * (p[0] - a[0]) >= 0);
  stage.addEventListener('pointerdown', e => {
    if (!src || drag || e.button > 0) return;
    const b = e.target.closest('.cr-pt'),
      p = posOf(e);
    if (b) drag = { i: +b.dataset.crp, off: [q[+b.dataset.crp][0] - p[0], q[+b.dataset.crp][1] - p[1]] };
    else if (inside(p)) drag = { from: p, base: q.map(x => [...x]) };
    else return;
    drag.id = e.pointerId;
    stage.setPointerCapture(e.pointerId);
    e.preventDefault();
    if (b) {
      b.focus({ preventScroll: true });
      loupe(drag.i);
    }
  });
  stage.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = posOf(e);
    if (drag.base) return shift(drag.base, p[0] - drag.from[0], p[1] - drag.from[1]);
    setPt(drag.i, p[0] + drag.off[0], p[1] + drag.off[1]);
    loupe(drag.i);
  });
  const end = e => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    lp.hidden = true;
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  stage.addEventListener('keydown', e => {
    const b = e.target.closest('.cr-pt'),
      d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!b || !d) return;
    e.preventDefault();
    const i = +b.dataset.crp,
      s = (Math.max(src.width, src.height) / 300) * (e.shiftKey ? 6 : 1);
    setPt(i, q[i][0] + d[0] * s, q[i][1] + d[1] * s);
  });
  const act = {
    auto: () => {
      q = find(src);
      changed(true);
    },
    full: () => {
      q = full();
      changed(true);
    },
    left: () => rotate(-1),
    right: () => rotate(1)
  };
  host.querySelector('.cr-tools').addEventListener('click', e => {
    const b = e.target.closest('[data-cr]');
    if (b && src) act[b.dataset.cr]();
  });
  return {
    // fresh: 새 파일(여백 자동을 바로 적용) / 아니면 이미 저장된 그림(전체 그대로, 바뀐 것 없음)
    load(c, fresh) {
      setSrc(c);
      q = fresh ? find(c) : full();
      if (!quadOk(q, Math.max(c.width, c.height))) q = full();
      dirty = !!fresh;
      changed(false);
    },
    cut: max => (src ? quadCut(src, q, max) : null),
    thumb: max =>
      src
        ? quadCut(
            view,
            q.map(p => [(p[0] * view.width) / src.width, (p[1] * view.height) / src.height]),
            max
          )
        : null,
    get on() {
      return !!src;
    },
    get dirty() {
      return dirty;
    }
  };
}

/* ---------- 강사 명부 칸에 파일 바로 놓기 (끌어다 놓기 자체는 02) ---------- */
const DROP_CELL = '#eRos [data-act="sigEdit"], #eRos [data-act="bkEdit"], #eRos [data-act="bkPool"], #eRos [data-act="sigPool"]';
let dropCell = null,
  dropBack = null; // 끄는 동안 옆으로 민 표를 되돌릴 자리
// 끌고 온 것이 모두 그림 · PDF이고 놓을 칸이 있으면 칸을 드러냄 → 화면 위 안내 글(없으면 '')
function rosDragOn(dt) {
  const T = [...(dt.items || [])].filter(x => x.kind === 'file').map(x => x.type);
  if (mode !== 'edit' || editView !== 'ros' || !T.length || !T.every(t => /^image\/|pdf$/.test(t))) return '';
  const cells = [...document.querySelectorAll(DROP_CELL)].filter(e => e.offsetParent);
  if (!cells.length || (typeof poolEditOk === 'function' && !poolEditOk())) return '';
  if (!document.body.classList.contains('drag-ros')) {
    document.body.classList.add('drag-ros');
    const sc = cells[0].closest('.escroll');
    if (sc) {
      dropBack = [sc, sc.scrollLeft];
      const c = cells[0].getBoundingClientRect(),
        s = sc.getBoundingClientRect();
      if (c.right + 100 > s.right) sc.scrollLeft += c.left - s.left - s.width / 2;
    }
  }
  return `그 강사의 칸에 놓으세요${T.every(t => /pdf$/.test(t)) && ROS.view === 'cur' ? ' · 칸 밖에 놓으면 강사 카드(PDF)로 읽습니다' : ''}`;
}
function rosDragOver(e) {
  const c = document.body.classList.contains('drag-ros') ? e.target.closest(DROP_CELL) : null;
  if (c === dropCell) return;
  if (dropCell) dropCell.classList.remove('drop-on');
  dropCell = c;
  if (c) c.classList.add('drop-on');
}
function rosDragOff() {
  if (dropCell) dropCell.classList.remove('drop-on');
  dropCell = null;
  document.body.classList.remove('drag-ros');
  if (dropBack) dropBack[0].scrollLeft = dropBack[1];
  dropBack = null;
}
// 칸에 놓았으면 그 강사의 창을 열고 true
function rosDrop(cell, files) {
  if (!cell) return false;
  if (files.length > 1) {
    showMsg('한 칸에는 파일을 하나씩 놓아 주세요.', '#B42318');
    return true;
  }
  const { act, i } = cell.dataset;
  if (act === 'sigEdit') sigDlg(+i, files[0]);
  else if (act === 'bkEdit') bkDlg(work.roster[+i], files[0]);
  else if (act === 'sigPool') sigPoolOpen(files[0]);
  else bkPoolOpen(files[0]);
  return true;
}
