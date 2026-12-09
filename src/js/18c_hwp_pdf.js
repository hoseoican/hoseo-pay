/* =====================================================================
   개인별 지급신청서 PDF — 채운 한글(HWPX) 구역을 화면에 그려 쪽마다 그림으로 찍어 PDF로
   - 한글 프로그램 없이 브라우저가 그리므로 한글 인쇄와 줄 간격·글자 위치가 조금 다를 수 있음(글꼴은 PC에 있는 것)
   - 쪽 나눔: 쪽 나눔 표시 · 구역 · 양식에 저장된 줄 위치(lineseg vertpos)가 다시 위로 올라가는 곳(한글이 나눈 쪽)
     내용이 늘어 쪽을 넘치면 그 쪽만 줄여서 맞춤
   - 단위: HWPUNIT(1/7200인치) → 화면 px = /75, PDF pt = /100
   ===================================================================== */
const HU = u => (+u || 0) / 75; // HWPUNIT → px
const hpKid = (e, nm) => (e ? [...e.children].find(c => c.localName === nm) : null);
const hpKids = (e, nm) => (e ? [...e.children].filter(c => c.localName === nm) : []);
const hpAt = (e, a, d = '') => (e && e.getAttribute(a) != null ? e.getAttribute(a) : d);
// header.xml → 글자 모양·문단 모양·테두리·글꼴
function hpStyles(head) {
  const doc = new DOMParser().parseFromString(head || '<x/>', 'application/xml');
  const all = n => byLocalName(doc, n);
  const fonts = {};
  const ff = all('fontface').find(f => hpAt(f, 'lang') === 'HANGUL');
  hpKids(ff, 'font').forEach(f => (fonts[hpAt(f, 'id')] = hpAt(f, 'face')));
  const fam = face => {
    const serif = /명조|바탕|신명|궁서|Batang|Myeongjo/i.test(face);
    return `'${face.replace(/'/g, '')}', ${serif ? "'Batang', '바탕', 'Noto Serif CJK KR', serif" : "'Malgun Gothic', '맑은 고딕', 'Noto Sans CJK KR', sans-serif"}`;
  };
  const char = {};
  all('charPr').forEach(c => {
    const fr = hpKid(c, 'fontRef'),
      sp = hpKid(c, 'spacing'),
      u = hpKid(c, 'underline'),
      col = hpAt(c, 'textColor', '#000000');
    char[hpAt(c, 'id')] = {
      pt: +hpAt(c, 'height', 1000) / 100,
      color: /^#[0-9a-f]{6}$/i.test(col) ? col : '#000',
      bold: !!hpKid(c, 'bold'),
      italic: !!hpKid(c, 'italic'),
      under: u && hpAt(u, 'type', 'NONE') !== 'NONE',
      ls: sp ? +hpAt(sp, 'hangul', 0) / 100 : 0,
      font: fam(fonts[fr ? hpAt(fr, 'hangul', '0') : '0'] || '바탕')
    };
  });
  const para = {};
  all('paraPr').forEach(p => {
    const al = hpKid(p, 'align'),
      mg = byLocalName(p, 'margin')[0], // hp:switch 의 첫 경우(HwpUnitChar)가 한글 2016 이후 값
      ls = byLocalName(p, 'lineSpacing')[0],
      bs = hpKid(p, 'breakSetting');
    const v = n => +hpAt(mg && [...mg.children].find(c => c.localName === n), 'value', 0);
    para[hpAt(p, 'id')] = {
      align: hpAt(al, 'horizontal', 'JUSTIFY'),
      left: v('left'),
      right: v('right'),
      indent: v('intent'),
      prev: v('prev'),
      next: v('next'),
      lsType: hpAt(ls, 'type', 'PERCENT'),
      ls: +hpAt(ls, 'value', 160),
      breakBefore: hpAt(bs, 'pageBreakBefore') === '1'
    };
  });
  const bf = {};
  all('borderFill').forEach(b => {
    const side = n => {
      const e = hpKid(b, n);
      const t = hpAt(e, 'type', 'NONE');
      if (!e || t === 'NONE') return 'none';
      const mm = parseFloat(hpAt(e, 'width', '0.12')) || 0.12,
        px = Math.max(0.6, (mm * 96) / 25.4).toFixed(2);
      const st = /DOUBLE/.test(t) ? 'double' : /DASH/.test(t) ? 'dashed' : /DOT/.test(t) ? 'dotted' : 'solid';
      return `${st === 'double' ? Math.max(2.5, px) : px}px ${st} ${hpAt(e, 'color', '#000')}`;
    };
    const wb = byLocalName(b, 'winBrush')[0],
      fc = hpAt(wb, 'faceColor', 'none');
    bf[hpAt(b, 'id')] = { l: side('leftBorder'), r: side('rightBorder'), t: side('topBorder'), b: side('bottomBorder'), fill: /^#[0-9a-f]{6}$/i.test(fc) ? fc : '' };
  });
  return { char, para, bf };
}
// 그림 자료: 바이너리 id → data URL (서명은 bins, 양식 그림은 BinData)
async function hpImages(P, bins) {
  const m = {};
  (bins || []).forEach(b => (m[b.id] = b.url));
  const hpf = new DOMParser().parseFromString(P.hpf || '<x/>', 'application/xml');
  for (const it of byLocalName(hpf, 'item')) {
    const id = hpAt(it, 'id'),
      href = hpAt(it, 'href');
    if (m[id] || !/^BinData\//.test(href) || !P.zip.file(href)) continue;
    const ext = (href.match(/\.(\w+)$/) || [, 'png'])[1].toLowerCase();
    if (!/^(png|jpe?g|gif|bmp)$/.test(ext)) continue;
    m[id] = `data:image/${ext === 'jpg' ? 'jpeg' : ext};base64,` + (await P.zip.file(href).async('base64'));
  }
  return m;
}
// 문단 → HTML 요소
function hpPara(p, S, ctx) {
  const pp = S.para[hpAt(p, 'paraPrIDRef')] || S.para['0'] || { align: 'JUSTIFY', left: 0, right: 0, indent: 0, prev: 0, next: 0, lsType: 'PERCENT', ls: 160 };
  const d = document.createElement('div');
  const al = { LEFT: 'left', RIGHT: 'right', CENTER: 'center', DISTRIBUTE: 'justify', DISTRIBUTE_SPACE: 'justify' }[pp.align] || 'justify';
  const neg = Math.min(0, pp.indent);
  d.style.cssText =
    `position:relative;text-align:${al};${pp.align.startsWith('DISTRIBUTE') ? 'text-align-last:justify;' : ''}` +
    `padding:0 ${HU(pp.right)}px 0 ${HU(pp.left - neg)}px;text-indent:${HU(pp.indent)}px;` +
    `margin:${HU(pp.prev)}px 0 ${HU(pp.next)}px;white-space:pre-wrap;overflow-wrap:break-word;`;
  let maxPt = 0;
  const runs = hpKids(p, 'run');
  runs.forEach(r => {
    const c = S.char[hpAt(r, 'charPrIDRef')] || S.char['0'] || { pt: 10, color: '#000', font: 'serif', ls: 0 };
    const cs = `font-family:${c.font};font-size:${c.pt}pt;color:${c.color};${c.bold ? 'font-weight:bold;' : ''}${c.italic ? 'font-style:italic;' : ''}${c.under ? 'text-decoration:underline;' : ''}${c.ls ? `letter-spacing:${c.ls}em;` : ''}`;
    [...r.children].forEach(n => {
      if (n.localName === 't') {
        maxPt = Math.max(maxPt, c.pt);
        const sp = document.createElement('span');
        sp.style.cssText = cs;
        [...n.childNodes].forEach(x => {
          if (x.nodeType === 3) sp.appendChild(document.createTextNode(x.nodeValue));
          else if (x.localName === 'lineBreak') sp.appendChild(document.createElement('br'));
          else if (x.localName === 'tab') {
            const t = document.createElement('span');
            t.style.cssText = `display:inline-block;width:${hpAt(x, 'width') ? HU(hpAt(x, 'width')) : c.pt * 2.6}px`;
            sp.appendChild(t);
          } else if (x.localName === 'fwSpace') sp.appendChild(document.createTextNode(' '));
          else if (x.localName === 'nbSpace') sp.appendChild(document.createTextNode(' '));
          else if (x.localName === 'hyphen') sp.appendChild(document.createTextNode('-'));
        });
        d.appendChild(sp);
      } else if (n.localName === 'tbl') {
        maxPt = Math.max(maxPt, c.pt);
        d.appendChild(hpTable(n, S, ctx));
      } else if (n.localName === 'pic') {
        const pic = hpPic(n, ctx);
        if (pic) d.appendChild(pic);
      }
    });
    if (!maxPt) maxPt = c.pt;
  });
  if (!maxPt) maxPt = 10;
  // 빈 문단도 한 줄 높이
  if (!d.textContent && !d.querySelector('table,img')) {
    const sp = document.createElement('span');
    sp.style.cssText = `font-size:${maxPt}pt`;
    sp.textContent = '​';
    d.appendChild(sp);
  }
  const nl = hpKids(hpKid(p, 'linesegarray'), 'lineseg').length;
  if (nl) d.dataset.n = nl;
  const lh = pp.lsType === 'FIXED' ? `${HU(pp.ls)}px` : pp.lsType === 'BETWEEN_LINES' ? `${maxPt * 1.333 + HU(pp.ls)}px` : String(Math.max(0.8, pp.ls / 100));
  d.style.lineHeight = lh;
  return d;
}
function hpTable(t, S, ctx) {
  const pos = hpKid(t, 'pos'),
    sz = hpKid(t, 'sz'),
    om = hpKid(t, 'outMargin'),
    im = hpKid(t, 'inMargin');
  const cells = hpKids(t, 'tr').flatMap((tr, ri) =>
    hpKids(tr, 'tc').map(tc => {
      const ad = hpKid(tc, 'cellAddr'),
        sp = hpKid(tc, 'cellSpan'),
        cz = hpKid(tc, 'cellSz');
      return { tc, tr: ri, c: +hpAt(ad, 'colAddr', 0), r: +hpAt(ad, 'rowAddr', ri), cs: +hpAt(sp, 'colSpan', 1) || 1, rs: +hpAt(sp, 'rowSpan', 1) || 1, w: +hpAt(cz, 'width', 0), h: +hpAt(cz, 'height', 0) };
    })
  );
  const nC = Math.max(+hpAt(t, 'colCnt', 0), ...cells.map(c => c.c + c.cs)),
    nR = Math.max(+hpAt(t, 'rowCnt', 0), ...cells.map(c => c.r + c.rs));
  // 열 경계: 칸 너비로 왼쪽부터 채움
  const X = Array(nC + 1).fill(null);
  X[0] = 0;
  for (let it = 0; it < nC + 2; it++)
    cells.forEach(c => {
      if (X[c.c] != null && X[c.c + c.cs] == null) X[c.c + c.cs] = X[c.c] + c.w;
      else if (X[c.c + c.cs] != null && X[c.c] == null) X[c.c] = X[c.c + c.cs] - c.w;
    });
  const tw = +hpAt(sz, 'width', 0) || X[nC] || 0;
  for (let i = 1; i <= nC; i++) if (X[i] == null) X[i] = X[i - 1] + (tw - X[i - 1]) / (nC - i + 1);
  const rowH = Array(nR).fill(0);
  cells.forEach(c => {
    if (c.rs === 1) rowH[c.r] = Math.max(rowH[c.r], c.h);
  });
  const tb = document.createElement('table');
  const B = S.bf[hpAt(t, 'borderFillIDRef')] || {};
  const inl = hpAt(pos, 'treatAsChar') === '1',
    ha = hpAt(pos, 'horzAlign', 'LEFT'),
    ho = HU(hpAt(pos, 'horzOffset', 0));
  tb.style.cssText =
    `border-collapse:collapse;table-layout:fixed;width:${HU(X[nC])}px;text-indent:0;` +
    (inl ? 'display:inline-table;vertical-align:bottom;' : `margin:${HU(hpAt(om, 'top', 0))}px ${ha === 'LEFT' ? 'auto' : '0'} ${HU(hpAt(om, 'bottom', 0))}px ${ha === 'RIGHT' ? 'auto' : ha === 'CENTER' ? 'auto' : ho + 'px'};`) +
    (B.fill ? `background:${B.fill};` : '');
  const cg = document.createElement('colgroup');
  for (let i = 0; i < nC; i++) {
    const col = document.createElement('col');
    col.style.width = HU(X[i + 1] - X[i]) + 'px';
    cg.appendChild(col);
  }
  tb.appendChild(cg);
  const body = document.createElement('tbody');
  for (let r = 0; r < nR; r++) {
    const tr = document.createElement('tr');
    tr.style.height = HU(rowH[r]) + 'px';
    cells
      .filter(c => c.r === r)
      .sort((a, b) => a.c - b.c)
      .forEach(c => {
        const td = document.createElement('td');
        if (c.cs > 1) td.colSpan = c.cs;
        if (c.rs > 1) td.rowSpan = c.rs;
        const b = S.bf[hpAt(c.tc, 'borderFillIDRef')] || {},
          cm = hpAt(c.tc, 'hasMargin') === '1' ? hpKid(c.tc, 'cellMargin') : im || hpKid(c.tc, 'cellMargin'),
          sl = hpKid(c.tc, 'subList'),
          va = { TOP: 'top', CENTER: 'middle', BOTTOM: 'bottom' }[hpAt(sl, 'vertAlign', 'CENTER')] || 'middle';
        td.style.cssText =
          `border-left:${b.l || 'none'};border-right:${b.r || 'none'};border-top:${b.t || 'none'};border-bottom:${b.b || 'none'};` +
          `${b.fill ? `background:${b.fill};` : ''}vertical-align:${va};overflow:hidden;` +
          `padding:${HU(hpAt(cm, 'top', 141))}px ${HU(hpAt(cm, 'right', 510))}px ${HU(hpAt(cm, 'bottom', 141))}px ${HU(hpAt(cm, 'left', 510))}px;`;
        hpKids(sl, 'p').forEach(p => td.appendChild(hpPara(p, S, ctx)));
        tr.appendChild(td);
      });
    body.appendChild(tr);
  }
  tb.appendChild(body);
  return tb;
}
// 그림: 글자처럼 취급이면 줄 안에, 아니면 문단(또는 종이) 기준 위치에 띄움 — 위치는 쪽을 그린 뒤 맞춤(hpPlacePics)
function hpPic(n, ctx) {
  const img = byLocalName(n, 'img')[0],
    src = ctx.img[hpAt(img, 'binaryItemIDRef')];
  if (!src) return null;
  const cs = hpKid(n, 'curSz') || hpKid(n, 'sz'),
    pos = hpKid(n, 'pos'),
    e = document.createElement('img');
  e.src = src;
  e.style.cssText = `width:${HU(hpAt(cs, 'width'))}px;height:${HU(hpAt(cs, 'height'))}px;`;
  if (hpAt(pos, 'treatAsChar') === '1') {
    e.style.verticalAlign = 'bottom';
    return e;
  }
  e.style.position = 'absolute';
  e.dataset.hrel = hpAt(pos, 'horzRelTo', 'PARA');
  e.dataset.vrel = hpAt(pos, 'vertRelTo', 'PARA');
  e.dataset.hx = hpAt(pos, 'horzOffset', 0);
  e.dataset.vy = hpAt(pos, 'vertOffset', 0);
  e.dataset.ha = hpAt(pos, 'horzAlign', 'LEFT');
  return e;
}
// 띄운 그림 위치: 문단 기준은 문단 상자에서, 종이 기준(가로)은 종이 왼쪽에서 — 문단 상자 안에서 절대 위치로
function hpPlacePics(body) {
  const br = body.getBoundingClientRect(),
    k = br.width / body.offsetWidth || 1;
  body.querySelectorAll('img[data-hrel]').forEach(e => {
    const par = e.parentNode,
      r = par.getBoundingClientRect(),
      px = (r.left - br.left) / k; // 본문 상자 왼쪽에서 문단까지
    let left = HU(e.dataset.hx);
    if (e.dataset.hrel === 'PAPER') left -= +body.dataset.ml + px;
    else if (e.dataset.hrel === 'PAGE' || e.dataset.hrel === 'COLUMN') left -= px;
    let top = HU(e.dataset.vy);
    if (e.dataset.vrel !== 'PARA') top -= (r.top - br.top) / k;
    e.style.left = left + 'px';
    e.style.top = top + 'px';
  });
}
// 한글에서 n줄인 문단이 글꼴 차이로 더 많은 줄로 그려지면 조금씩 줄여 맞춤(최대 80%)
function hpFitLines(root) {
  const lines = el => {
    const rg = document.createRange();
    rg.selectNodeContents(el);
    const tops = new Set([...rg.getClientRects()].filter(r => r.width > 0.5).map(r => Math.round(r.top)));
    return tops.size;
  };
  root.querySelectorAll('div[data-n]').forEach(d => {
    if (d.querySelector('table')) return;
    const n = +d.dataset.n;
    for (let z = 0.95; z >= 0.8 && lines(d) > n; z -= 0.05) d.style.zoom = z.toFixed(2);
  });
  // 칸이 좁아 낱말(「08:30~09:30」 등) 가운데가 끊기면 낱말이 한 줄에 들어가게 줄임
  root.querySelectorAll('td > div').forEach(d => {
    if (d.querySelector('table')) return;
    d.style.overflowWrap = 'normal';
    const z0 = +d.style.zoom || 1;
    for (let z = z0; z >= 0.75 && d.scrollWidth > d.clientWidth + 1; z -= 0.05) d.style.zoom = z.toFixed(2);
    d.style.overflowWrap = '';
  });
}
// 표 나누기: 넘치는 줄부터 새 표로(줄 하나가 넘치면 칸 안 문단 단위로 나눔) → 다음 쪽에 놓을 문단 상자, 못 나누면 null
function hpSplitTable(div, limit) {
  const tb = [...div.children].find(c => c.tagName === 'TABLE');
  if (!tb) return null;
  const rows = [...tb.tBodies[0].rows];
  const span = rows.map(() => 0); // 이 줄 앞 경계를 가로지르는 칸 수
  rows.forEach((tr, ri) =>
    [...tr.cells].forEach(td => {
      for (let j = ri + 1; j < ri + td.rowSpan && j < rows.length; j++) span[j]++;
    })
  );
  const clean = j => j > 0 && j < rows.length && !span[j];
  const r = rows.findIndex(tr => tr.getBoundingClientRect().bottom > limit);
  if (r < 0) return null;
  const mk = () => {
    const d = div.cloneNode(false),
      t = tb.cloneNode(false);
    t.style.marginTop = '0';
    t.appendChild(tb.querySelector('colgroup').cloneNode(true));
    t.appendChild(document.createElement('tbody'));
    d.appendChild(t);
    d.style.marginTop = '0';
    return { d, body: t.tBodies[0] };
  };
  // 줄 r 안에서 칸 문단으로 나누기(앞뒤 경계가 깨끗하고 칸이 모두 한 줄짜리일 때)
  const row = rows[r];
  if ((r === 0 || clean(r)) && (r === rows.length - 1 || clean(r + 1)) && [...row.cells].every(td => td.rowSpan === 1)) {
    const cut = [...row.cells].map(td => {
      const pad = parseFloat(td.style.paddingBottom) || 0;
      const kids = [...td.children];
      const i = kids.findIndex(k => k.getBoundingClientRect().bottom > limit - pad);
      return i < 0 ? kids.length : i;
    });
    if (cut.some((c, i) => c > 0 && c < row.cells[i].children.length)) {
      const o = mk(),
        nr = row.cloneNode(false);
      nr.style.height = '';
      row.style.height = '';
      [...row.cells].forEach((td, i) => {
        const nd = td.cloneNode(false);
        [...td.children].slice(cut[i]).forEach(k => nd.appendChild(k));
        nr.appendChild(nd);
      });
      o.body.appendChild(nr);
      rows.slice(r + 1).forEach(tr => o.body.appendChild(tr));
      return o.d;
    }
  }
  // 줄 경계에서 나누기
  let j = r;
  while (j > 0 && !clean(j)) j--;
  if (j <= 0) return null;
  const o = mk();
  rows.slice(j).forEach(tr => o.body.appendChild(tr));
  return o.d;
}
// 쪽 넘침: 넘치는 문단부터 다음 쪽으로(표는 나눔), 한 덩어리가 쪽보다 크면 그 쪽만 줄임
function hpFlow(pages, mkPage) {
  for (let i = 0; i < pages.length && i < 400; i++) {
    const pg = pages[i],
      body = pg.body,
      max = +body.dataset.h;
    if (body.scrollHeight <= max + 1) continue;
    // 조금만 넘치면(글꼴 차이 등) 나누지 않고 줄임 — 한글에서 한 쪽인 서류는 한 쪽으로
    if (body.scrollHeight <= max * 1.12) {
      body.style.transform = `scale(${(max / body.scrollHeight).toFixed(4)})`;
      continue;
    }
    const top0 = body.getBoundingClientRect().top,
      limit = top0 + max,
      kids = [...body.children];
    const idx = kids.findIndex(k => k.getBoundingClientRect().bottom > limit + 0.5);
    let moved = null;
    if (idx >= 0) {
      const rest = hpSplitTable(kids[idx], limit);
      if (rest) moved = [rest, ...kids.slice(idx + 1)];
      else if (idx > 0) moved = kids.slice(idx);
    }
    if (moved && moved.length) {
      const np = mkPage(pg);
      pages.splice(i + 1, 0, np);
      moved.forEach(m => np.body.appendChild(m));
      i--; // 같은 쪽을 다시 확인(나눈 뒤에도 넘치면 또 나눔)
      continue;
    }
    body.style.transform = `scale(${(max / body.scrollHeight).toFixed(4)})`;
  }
}
// 구역 XML 여러 개 → 쪽 요소들 (화면 밖 상자에 그려 둠)
function hpPages(P, xmls, img, host) {
  const S = hpStyles(P.head),
    ctx = { img },
    pages = [];
  const mkPage = (g, after) => {
    const pg = document.createElement('div');
    pg.style.cssText = `position:relative;width:${HU(g.W)}px;height:${HU(g.H)}px;background:#fff;overflow:hidden;color:#000;font-family:'Batang','바탕',serif;`;
    const body = document.createElement('div');
    body.style.cssText = `position:absolute;left:${HU(g.L)}px;top:${HU(g.T)}px;width:${HU(g.W - g.L - g.R)}px;transform-origin:0 0;`;
    body.dataset.ml = HU(g.L);
    body.dataset.h = HU(g.H - g.T - g.B);
    pg.appendChild(body);
    if (after) host.insertBefore(pg, after.pg.nextSibling);
    else host.appendChild(pg);
    return { pg, body, W: g.W, H: g.H, g };
  };
  xmls.forEach(x => {
    const doc = hwParse(x),
      pp = byLocalName(doc, 'pagePr')[0],
      mg = pp && hpKid(pp, 'margin');
    const n = (e, a, d) => +(hpAt(e, a, d) || d);
    let W = n(pp, 'width', 59528),
      H = n(pp, 'height', 84188);
    if (pp && hpAt(pp, 'landscape') === 'NARROWLY') [W, H] = [H, W];
    // 본문은 위쪽 여백+머리말, 아래쪽 여백+꼬리말 안쪽
    const g = {
      W,
      H,
      L: n(mg, 'left', 7086) + n(mg, 'gutter', 0),
      R: n(mg, 'right', 7086),
      T: n(mg, 'top', 5669) + n(mg, 'header', 4251),
      B: n(mg, 'bottom', 4251) + n(mg, 'footer', 2834)
    };
    let cur = null,
      lastV = -1;
    const newPage = () => {
      const o = mkPage(g);
      pages.push(o);
      cur = o.body;
      lastV = -1;
    };
    newPage();
    hwTops(doc).forEach(p => {
      const lss = hpKids(hpKid(p, 'linesegarray'), 'lineseg');
      const v = lss.length ? +hpAt(lss[0], 'vertpos', -1) : -1;
      const pp2 = S.para[hpAt(p, 'paraPrIDRef')] || {};
      // 앞 문단의 마지막 줄보다 위(같은 높이 포함)에서 시작하면 한글이 다음 쪽으로 넘긴 문단
      const brk = hpAt(p, 'pageBreak') === '1' || pp2.breakBefore || (v >= 0 && lastV >= 0 && v <= lastV);
      if (brk && cur.childNodes.length) newPage();
      if (lss.length) lastV = +hpAt(lss[lss.length - 1], 'vertpos', -1);
      cur.appendChild(hpPara(p, S, ctx));
    });
  });
  // 빈 쪽 빼기 → 넘치면 다음 쪽으로 → 그림 위치
  const keep = pages.filter(({ pg, body }) => {
    if (body.textContent.replace(/[\s​]/g, '') || body.querySelector('img,table')) return true;
    pg.remove();
    return false;
  });
  keep.forEach(o => hpFitLines(o.body));
  hpFlow(keep, o => mkPage(o.g, o));
  keep.forEach(o => hpPlacePics(o.body));
  return keep;
}
// 쪽 요소 → JPEG (SVG foreignObject로 브라우저가 그린 그대로)
async function hpPageJpeg(pg, scale) {
  const w = pg.offsetWidth,
    h = pg.offsetHeight;
  const xml = new XMLSerializer().serializeToString(pg);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject x="0" y="0" width="100%" height="100%">${xml}</foreignObject></svg>`;
  const im = new Image();
  im.decoding = 'sync';
  await new Promise((res, rej) => {
    im.onload = res;
    im.onerror = () => rej(new Error('쪽 그림을 만들지 못했습니다'));
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(im, 0, 0, c.width, c.height);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
  if (!blob) throw new Error('쪽 그림을 만들지 못했습니다(이 브라우저는 지원하지 않음 — 크롬·엣지를 쓰세요)');
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height };
}
// JPEG 쪽들 → PDF (쪽마다 그림 한 장)
function hpPdf(pages) {
  const enc = new TextEncoder(),
    parts = [],
    offs = [];
  let len = 0;
  const put = b => {
    const u = typeof b === 'string' ? enc.encode(b) : b;
    parts.push(u);
    len += u.length;
  };
  const obj = (i, body, stream) => {
    offs[i] = len;
    put(`${i} 0 obj\n${body}\n`);
    if (stream) {
      put('stream\n');
      put(stream);
      put('\nendstream\n');
    }
    put('endobj\n');
  };
  put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const n = pages.length,
    kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${n} >>`);
  pages.forEach((p, i) => {
    const pi = 3 + i * 3,
      W = (p.W / 100).toFixed(2),
      H = (p.H / 100).toFixed(2);
    const cs = enc.encode(`q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`);
    obj(pi, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${pi + 2} 0 R >> >> /Contents ${pi + 1} 0 R >>`);
    obj(pi + 1, `<< /Length ${cs.length} >>`, cs);
    obj(pi + 2, `<< /Type /XObject /Subtype /Image /Width ${p.img.w} /Height ${p.img.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.img.bytes.length} >>`, p.img.bytes);
  });
  const total = 3 + n * 3,
    xref = len;
  put(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let i = 1; i < total; i++) put(String(offs[i]).padStart(10, '0') + ' 00000 n \n');
  put(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len);
  let o = 0;
  parts.forEach(u => {
    out.set(u, o);
    o += u.length;
  });
  return out;
}
// 한 사람(또는 여러 사람)의 구역들 → PDF 쪽 자료
const HP_SCALE = 1.75; // 화면 1px = 그림 1.75px (약 170dpi) — 사람 수가 많아도 파일이 너무 커지지 않게
async function hpRenderJpegs(P, xmls, bins) {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-20000px;top:0;width:900px;pointer-events:none;';
  document.body.appendChild(host);
  try {
    const img = await hpImages(P, bins);
    const pages = hpPages(P, xmls, img, host);
    await Promise.all([...host.querySelectorAll('img')].map(i => (i.complete ? 0 : new Promise(r => ((i.onload = r), (i.onerror = r))))));
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const out = [];
    for (const p of pages) out.push({ W: p.W, H: p.H, img: await hpPageJpeg(p.pg, HP_SCALE) });
    return out;
  } finally {
    host.remove();
  }
}
// 저장 형식 고르기 — 이 브라우저에 기억: hwp 한글 / hpdf PDF·한글 변환(18d) / pdf PDF·바로 저장
const hwOutFmt = () => (document.querySelector('input[name="hwOutFmt"]:checked') || { value: 'hwp' }).value;
(function hwFmtInit() {
  const v0 = lsGet('hwOutFmt'),
    v = v0 === 'pdf' || v0 === 'hpdf' ? v0 : 'hwp';
  document.querySelectorAll('input[name="hwOutFmt"]').forEach(r => {
    r.checked = r.value === v;
    r.addEventListener('change', () => lsSet('hwOutFmt', hwOutFmt()));
  });
})();
