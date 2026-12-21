/* =====================================================================
   개인별 지급신청서(한글) — 넣을 서류 고르기 · 서명 그림 넣기
   - 서류: 인건비 지급 신청서 / 이력서 / 통장 사본 / 개인정보 동의서. 쪽 맨 위 문단(제목·표 첫 글자)으로 어느 서류인지 알아봄
     빼는 서류의 문단은 지우고(구역 설정이 든 문단은 글자만 지움), 그 서류의 쪽 나눔은 다음 서류로 넘김, 내용이 없는 구역은 빼고 만듦
   - 서명: 끝이 「(인)」·「(서명)」인 문단마다 강사 카드 서명 그림을 글 앞으로 띄워 「(인)」 위에 놓음
     본문 줄: 가로는 종이 기준(쪽 여백으로 계산), 세로는 서명 줄을 따라감(문단 기준)
     표 칸 안 줄(동의서): 가로·세로 모두 문단 기준(한글은 칸 안 그림의 종이 기준 위치를 다르게 놓음), 줄 오른쪽 여백 6mm를 두어 서명이 「(인)」 가운데에 옴 이름과 「(인)」 사이를 6~14칸 띄워 서명이 이름과 겹치지 않게
     오른쪽 정렬이 아닌 줄(동의서 「"을"      (인)」)은 오른쪽 정렬로 바꾸고 앞 띄어쓰기를 지워 「(인)」 자리가 정해지게 함(+ 빈칸에 이름)
   ===================================================================== */
const HW_PARTS = [
  ['app', '인건비 지급 신청서', 'hwOutApp'],
  ['cv', '이력서', 'hwOutCv'],
  ['bank', '통장 사본', 'hwOutBank'],
  ['agree', '개인정보 동의서', 'hwOutAgree']
];
const hwTops = doc => [...doc.documentElement.childNodes].filter(n => n.localName === 'p');
// 이 문단 자신의 글자(표 안 문단·메모 글자는 뺌)
const hwOwnTs = p =>
  byLocalName(p, 't').filter(t => {
    if (hwInMemo(t)) return false;
    let a = t.parentNode;
    while (a && a.localName !== 'p') a = a.parentNode;
    return a === p;
  });
const hwPText = p =>
  byLocalName(p, 't')
    .filter(t => !hwInMemo(t))
    .map(t => t.textContent)
    .join('');
function hwPartMark(p) {
  const first = hwPText(p).split('\n')[0],
    tb = byLocalName(p, 'tbl').map(t => hwNorm(tcText(t)));
  if (/^\s*이\s*력\s*(서|사\s*항)\s*$/.test(first) || tb.some(t => /학력사항/.test(t))) return 'cv';
  if (/^\s*통\s*장\s*사\s*본/.test(first) || tb.some(t => /^통장사본/.test(t))) return 'bank';
  if (/^\s*개\s*인\s*정\s*보\s*수\s*집.*동\s*의\s*서/.test(first) || tb.some(t => /^개인정보수집.*동의서/.test(t))) return 'agree';
  return '';
}
const hwHasContent = p => !!(hwPText(p).trim() || byLocalName(p, 'tbl').length || byLocalName(p, 'pic').length);
const hwParse = x => new DOMParser().parseFromString(x, 'application/xml');
// 구역마다 시작할 때 어느 서류인지(앞 구역에서 이어짐) · 양식에 있는 서류
function hwSecStarts(secXml) {
  let cur = 'app';
  return secXml.map(x => {
    const st = cur;
    hwTops(hwParse(x)).forEach(p => {
      const m = hwPartMark(p);
      if (m) cur = m;
    });
    return st;
  });
}
function hwTplPartSet(secXml) {
  const s = new Set(['app']);
  secXml.forEach(x =>
    hwTops(hwParse(x)).forEach(p => {
      const m = hwPartMark(p);
      if (m) s.add(m);
    })
  );
  return s;
}
// 빼는 서류 지우기 → 이 구역에 남은 내용이 없으면 true
function hwDropParts(doc, parts, start, filled) {
  if (!parts || HW_PARTS.every(([k]) => parts[k] !== false)) return false;
  let cur = start || 'app',
    carry = false,
    kept = false;
  const gone = new Set();
  hwTops(doc).forEach(p => {
    const m = hwPartMark(p);
    if (m) cur = m;
    if (parts[cur] === false) {
      if (p.getAttribute('pageBreak') === '1') carry = true;
      gone.add(cur);
      if (byLocalName(p, 'secPr').length) {
        [...p.childNodes].forEach(r => {
          if (r.localName === 'run')
            [...r.childNodes].forEach(n => {
              if (n.localName === 't' || n.localName === 'tbl' || n.localName === 'pic') r.removeChild(n);
            });
          else if (r.localName === 'linesegarray') p.removeChild(r);
        });
        p.setAttribute('pageBreak', '0');
      } else p.parentNode.removeChild(p);
      return;
    }
    if (!hwHasContent(p)) return;
    if (!kept) {
      if (p.getAttribute('pageBreak') === '1') p.setAttribute('pageBreak', '0'); // 구역 맨 앞이면 빈 쪽이 생기지 않게
      kept = true;
    } else if (carry) p.setAttribute('pageBreak', '1'); // 뺀 서류의 쪽 나눔을 다음 서류로
    carry = false;
  });
  gone.forEach(k => filled.push(HW_PARTS.find(x => x[0] === k)[1] + ' 뺌'));
  return !hwTops(doc).some(hwHasContent);
}
// 넣을 서류 체크(이 브라우저에 기억) — 예전 「이력서 포함」 설정을 이어받음
function hwPartsSel() {
  const o = {};
  HW_PARTS.forEach(([k, , id]) => {
    const el = $(id);
    o[k] = el ? !el.disabled && el.checked : true;
  });
  return o;
}
(function hwPartsInit() {
  let saved = lsJson('hwOutParts', null);
  if (!saved || typeof saved !== 'object') saved = { cv: lsGet('hwOutCv') !== '0' };
  if (HW_PARTS.every(([k]) => saved[k] === false)) saved = {}; // 모두 꺼진 채 저장됐으면 모두 켬
  HW_PARTS.forEach(([k, , id]) => {
    const el = $(id);
    if (!el) return;
    el.checked = saved[k] !== false;
    el.addEventListener('change', () => {
      const o = {};
      HW_PARTS.forEach(([kk, , ii]) => {
        o[kk] = $(ii).checked;
      });
      lsSetJson('hwOutParts', o);
      hwPartsCount();
    });
  });
  $('hwOutSig').checked = lsGet('hwOutSig') !== '0';
  $('hwOutSig').addEventListener('change', () => lsSet('hwOutSig', $('hwOutSig').checked ? '1' : '0'));
})();
function hwPartsCount() {
  const n = HW_PARTS.filter(([, , id]) => $(id) && $(id).checked && !$(id).disabled).length,
    tot = HW_PARTS.filter(([, , id]) => $(id) && !$(id).disabled).length;
  const c = $('hwPartsN');
  if (c) {
    c.textContent = n ? `${n}/${tot}` : '하나 이상 고르세요';
    c.classList.toggle('bad', !n);
  }
}
// 양식에 없는 서류는 체크 칸을 끔 — 양식이 바뀔 때만 다시 확인
let hwPartsAv = { key: '', set: null };
function hwPartsRefresh() {
  const t = curHwpTpl();
  const apply = () => {
    HW_PARTS.forEach(([k, , id]) => {
      const el = $(id);
      if (!el) return;
      const has = !hwPartsAv.set || hwPartsAv.set.has(k),
        lb = el.closest('label');
      el.disabled = !has;
      if (lb) {
        lb.classList.toggle('na', !has);
        lb.title = has ? '' : '지금 양식에 이 서류가 없습니다';
      }
    });
    hwPartsCount();
  };
  if (!t) return apply();
  const key = `${biz}|${t.name}|${t.buf ? t.buf.byteLength : 0}`;
  if (hwPartsAv.key === key) return apply();
  hwPartsAv = { key, set: null };
  hwTplPack(t.buf)
    .then(P => {
      if (hwPartsAv.key === key) {
        hwPartsAv.set = hwTplPartSet(P.secXml);
        apply();
      }
    })
    .catch(() => {});
  apply();
}

/* --- 서명 --- */
// 양식 머리(header.xml): 문단 정렬·글자 크기, 서명 줄을 오른쪽 정렬로 바꿀 문단 모양(복사본) 추가
function hwSigPrep(P, sigOn) {
  const head = P.head || '';
  const align = {},
    charH = {},
    rightOf = {},
    cellOf = {};
  for (const m of head.matchAll(/<hh:paraPr\b[^>]*\bid="(\d+)"[\s\S]*?<\/hh:paraPr>/g))
    align[m[1]] = (m[0].match(/<hh:align\b[^>]*\bhorizontal="(\w+)"/) || [])[1] || '';
  for (const m of head.matchAll(/<hh:charPr\b[^>]*\bid="(\d+)"[^>]*\bheight="(\d+)"/g)) charH[m[1]] = +m[2];
  if (!sigOn || !head) return { align, charH, rightOf, cellOf };
  // 바꿀 문단 모양: 본문 줄은 오른쪽 정렬이 아닐 때만, 표 칸 안 줄은 늘(오른쪽 정렬 + 오른쪽 여백 HW_CELL_PAD → 「(인)」 오른쪽에 서명 자리)
  const need = new Map();
  P.secXml.forEach(x =>
    hwSigParas(hwParse(x)).forEach(p => {
      const pr = p.getAttribute('paraPrIDRef');
      if (pr == null) return;
      let a = p.parentNode;
      while (a && a.nodeType === 1 && a.localName !== 'tc') a = a.parentNode;
      const cell = !!(a && a.localName === 'tc');
      if (cell) need.set('c' + pr, { pr, cell });
      else if (align[pr] !== 'RIGHT') need.set('r' + pr, { pr, cell });
    })
  );
  let h = head,
    next = Math.max(-1, ...Object.keys(align).map(Number)) + 1;
  need.forEach(({ pr, cell }) => {
    const m = h.match(new RegExp(`<hh:paraPr\\b[^>]*\\bid="${pr}"[\\s\\S]*?<\\/hh:paraPr>`));
    if (!m || !/<\/hh:paraProperties>/.test(h)) return;
    const id = String(next++);
    let cl = m[0]
      .replace(/(<hh:paraPr\b[^>]*\bid=")\d+"/, `$1${id}"`)
      .replace(/(<hh:align\b[^>]*\bhorizontal=")\w+"/, '$1RIGHT"')
      .replace(/(<hc:intent\b[^>]*\bvalue=")-?\d+"/g, '$10"');
    if (cell) cl = cl.replace(/(<hc:right\b[^>]*\bvalue=")(-?\d+)"/g, (a, b, n) => `${b}${+n + HW_CELL_PAD}"`);
    h = h
      .replace('</hh:paraProperties>', cl + '</hh:paraProperties>')
      .replace(/(<hh:paraProperties\b[^>]*\bitemCnt=")(\d+)"/, (a, b, n) => `${b}${+n + 1}"`);
    align[id] = 'RIGHT';
    (cell ? cellOf : rightOf)[pr] = id;
  });
  P.head = h;
  return { align, charH, rightOf, cellOf };
}
const HW_CELL_PAD = 1701; // 표 칸 안 서명 줄의 오른쪽 여백 6mm(서명이 「(인)」 가운데에 오면서 표 테두리를 넘지 않게)
const HW_SIG_RE = /\(\s*(인|서명)\s*\)\s*$/;
const hwSigParas = doc =>
  byLocalName(doc, 'p').filter(
    p =>
      !hwInMemo(p) &&
      HW_SIG_RE.test(
        hwOwnTs(p)
          .map(t => t.textContent)
          .join('')
      )
  );
// 한 문단: 줄 정리(오른쪽 정렬·이름) + 서명 그림. 그림을 넣었으면 true
function hwPutSig(p, v, info) {
  const ts = hwOwnTs(p);
  let tI = -1;
  ts.forEach((t, i) => {
    if (/\(\s*(인|서명)\s*\)/.test(t.textContent)) tI = i;
  });
  if (tI < 0) return false;
  const txt = n => [...n.childNodes].filter(c => c.nodeType === 3);
  const pr = p.getAttribute('paraPrIDRef'),
    ls = byLocalName(p, 'lineseg')[0];
  const x0 = ls ? +ls.getAttribute('horzpos') || 0 : 0,
    wid = (ls && +ls.getAttribute('horzsize')) || 42520;
  const pg = hwPageBox(p.ownerDocument),
    org = hwLineOrigin(p, pg);
  const np = org.cell ? (info.cellOf || {})[pr] : info.align[pr] !== 'RIGHT' ? info.rightOf[pr] : null;
  if (np) p.setAttribute('paraPrIDRef', np);
  if (np && info.align[pr] !== 'RIGHT') {
    // 앞 띄어쓰기 지우기
    let stop = false;
    for (const t of ts) {
      for (const n of txt(t)) {
        const s = n.nodeValue.replace(/^\s+/, '');
        n.nodeValue = s;
        if (s) {
          stop = true;
          break;
        }
      }
      if (stop) break;
    }
    // 「"을"      (인)」처럼 이름 칸이 비어 있으면 이름
    const before = ts
      .slice(0, tI + 1)
      .map(t => t.textContent)
      .join('')
      .replace(/\(\s*(인|서명)\s*\)[\s\S]*$/, '');
    if (v.name && !before.replace(/\s/g, '').includes(v.name.replace(/\s/g, '')) && /을\s*["”」』]?\s{2,}$/.test(before)) {
      const sp = [...v.name].join(' ');
      for (let i = tI; i >= 0; i--) {
        const ns = txt(ts[i]).filter(n => /\s{2,}$/.test(i === tI ? n.nodeValue.replace(/\(\s*(인|서명)\s*\)[\s\S]*$/, '') : n.nodeValue));
        const n = ns[ns.length - 1];
        if (!n) continue;
        n.nodeValue = i === tI ? n.nodeValue.replace(/\s{2,}(\(\s*(?:인|서명)\s*\))/, `  ${sp}  $1`) : n.nodeValue.replace(/\s{2,}$/, `  ${sp}  `);
        break;
      }
    }
  }
  // 「(인)」 뒤 띄어쓰기 지우기 → 「(인)」이 줄 오른쪽 끝
  txt(ts[tI]).forEach(n => {
    n.nodeValue = n.nodeValue.replace(/(\(\s*(?:인|서명)\s*\))\s+$/, '$1');
  });
  ts.slice(tI + 1).forEach(t => txt(t).forEach(n => (n.nodeValue = n.nodeValue.replace(/^\s+$/, ''))));
  // 가로: 종이 기준(종이 왼쪽 끝부터) · 세로: 서명 줄을 따라감(문단 기준)
  // 크기: 너비 20mm·높이 9mm 안에서, 이름과 1mm 이상 떨어지게(빈칸 + 「(인)」 + 줄 끝 바깥 3mm(표 안 1mm) 안) · 가능하면 「(인)」 가운데 위
  // 이름과 「(인)」 사이 빈칸: 서명 너비가 16mm쯤 나오게 글자 크기에 맞춰 6~14칸(띄어쓰기는 좁게 0.3자로 어림 → 실제로는 더 넓어 겹치지 않음)
  const HU = 7200 / 25.4,
    run = ts[tI].parentNode,
    fh = info.charH[run.getAttribute('charPrIDRef')] || 1000;
  const pad = org.cell && np ? HW_CELL_PAD : 0,
    ext = org.cell ? pad + 1 * HU : 3 * HU;
  const gapN = Math.max(6, Math.min(14, Math.ceil((16 * HU - fh * 1.5 + 1 * HU - ext) / (fh * 0.3))));
  const named = hwSigGap(ts, tI, txt, gapN);
  [...p.childNodes].filter(n => n.localName === 'linesegarray').forEach(n => p.removeChild(n)); // 줄 배치는 한글이 다시 계산
  if (!v.sig) return false;
  const pw = v.sig.w || 300,
    ph = v.sig.h || 100;
  // 「(인)」 오른쪽 끝: 표 칸 안은 문단 기준(칸 안 줄 시작부터), 본문은 종이 기준(종이 왼쪽 끝부터)
  const Rp = (org.cell ? 0 : org.x) + x0 + (ls ? wid : org.w) - pad;
  const leftLim = named ? Rp - fh * 1.5 - gapN * fh * 0.3 + 1 * HU : Rp - 30 * HU,
    rightLim = Rp + ext;
  let W = Math.min(20 * HU, rightLim - leftLim),
    H = (W * ph) / pw;
  if (H > 9 * HU) {
    H = 9 * HU;
    W = (H * pw) / ph;
  }
  W = Math.round(W);
  H = Math.round(H);
  const X = Math.round(Math.max(leftLim, Math.min(Rp - fh * 0.8 - W / 2, rightLim - W))),
    Y = Math.round(fh * 0.55 - H / 2);
  const pic = hwPicXml(
    v.sig.id,
    pw,
    ph,
    W,
    H,
    `<hp:pos treatAsChar="0" affectLSpacing="0" flowWithText="${org.cell ? 1 : 0}" allowOverlap="1" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="${org.cell ? 'PARA' : 'PAPER'}" vertAlign="TOP" horzAlign="LEFT" vertOffset="${Y}" horzOffset="${X}"/>`,
    'IN_FRONT_OF_TEXT'
  );
  run.insertBefore(hwPicNode(p, pic), ts[tI]);
  return true;
}
// 그림 개체(hp:pic) XML: id = BinData 항목, pw·ph = 원본 픽셀, W·H = 넣을 크기(HWPUNIT), pos = <hp:pos …/>
function hwPicXml(id, pw, ph, W, H, pos, wrap) {
  const oW = pw * 75,
    oH = ph * 75,
    rnd = n => n + Math.floor(Math.random() * 1e8);
  return (
    `<hp:pic id="${rnd(1900000000)}" zOrder="${rnd(100)}" numberingType="PICTURE" textWrap="${wrap}" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" href="" groupLevel="0" instid="${rnd(900000000)}" reverse="0">` +
    `<hp:offset x="0" y="0"/><hp:orgSz width="${oW}" height="${oH}"/><hp:curSz width="${W}" height="${H}"/>` +
    `<hp:flip horizontal="0" vertical="0"/><hp:rotationInfo angle="0" centerX="${W >> 1}" centerY="${H >> 1}" rotateimage="1"/>` +
    `<hp:renderingInfo><hc:transMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/><hc:scaMatrix e1="${(W / oW).toFixed(6)}" e2="0" e3="0" e4="0" e5="${(H / oH).toFixed(6)}" e6="0"/><hc:rotMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/></hp:renderingInfo>` +
    `<hp:imgRect><hc:pt0 x="0" y="0"/><hc:pt1 x="${oW}" y="0"/><hc:pt2 x="${oW}" y="${oH}"/><hc:pt3 x="0" y="${oH}"/></hp:imgRect>` +
    `<hp:imgClip left="0" right="${oW}" top="0" bottom="${oH}"/><hp:inMargin left="0" right="0" top="0" bottom="0"/>` +
    `<hp:imgDim dimwidth="${oW}" dimheight="${oH}"/>` +
    `<hc:img binaryItemIDRef="${id}" bright="0" contrast="0" effect="REAL_PIC" alpha="0"/><hp:effects/>` +
    `<hp:sz width="${W}" widthRelTo="ABSOLUTE" height="${H}" heightRelTo="ABSOLUTE" protect="0"/>` +
    pos +
    `<hp:outMargin left="0" right="0" top="0" bottom="0"/></hp:pic>`
  );
}
function hwPicNode(p, pic) {
  const doc = p.ownerDocument,
    hcNS = doc.documentElement.lookupNamespaceURI('hc') || 'http://www.hancom.co.kr/hwpml/2011/core';
  const el = hwParse(`<w xmlns:hp="${p.namespaceURI}" xmlns:hc="${hcNS}">${pic}</w>`).documentElement.firstElementChild;
  return doc.importNode(el, true);
}
/* --- 통장 사본: 「통장 사본」 표의 빈 칸(가장 큰 칸)에 그림을 글자처럼 넣음(칸 안 가운데, 칸 크기 안에서 비율 그대로) --- */
function hwPutBank(doc, bank) {
  if (!bank || !bank.url) return false;
  const kid = (e, nm) => e && [...e.children].find(c => c.localName === nm);
  const num = (e, a) => (e ? +e.getAttribute(a) || 0 : 0);
  const tbl = byLocalName(doc, 'tbl').find(t => !hwInMemo(t) && /^통장사본/.test(hwNorm(tcText(t))));
  if (!tbl) return false;
  const cells = byLocalName(tbl, 'tc').filter(c => !hwPText(c).trim() && !byLocalName(c, 'pic').length);
  const tc = cells.sort((a, b) => num(kid(b, 'cellSz'), 'height') - num(kid(a, 'cellSz'), 'height'))[0];
  const p = tc && byLocalName(tc, 'p')[0],
    run = p && byLocalName(p, 'run')[0];
  if (!run) return false;
  const sz = kid(tc, 'cellSz'),
    cm = kid(tc, 'cellMargin') || kid(tbl, 'inMargin');
  const maxW = num(sz, 'width') - num(cm, 'left') - num(cm, 'right') - 600,
    maxH = num(sz, 'height') - num(cm, 'top') - num(cm, 'bottom') - 1400;
  if (maxW < 2000 || maxH < 2000) return false;
  const pw = bank.w || 1000,
    ph = bank.h || 700;
  let W = maxW,
    H = (W * ph) / pw;
  if (H > maxH) {
    H = maxH;
    W = (H * pw) / ph;
  }
  W = Math.round(W);
  H = Math.round(H);
  const pic = hwPicXml(
    bank.id,
    pw,
    ph,
    W,
    H,
    '<hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="PARA" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>',
    'TOP_AND_BOTTOM'
  );
  run.appendChild(hwPicNode(p, pic));
  [...p.childNodes].filter(n => n.localName === 'linesegarray').forEach(n => p.removeChild(n)); // 줄 배치는 한글이 다시 계산
  return true;
}
// 이름과 「(인)」 사이 띄어쓰기를 n칸으로. 앞에 이름이 있으면 true
function hwSigGap(ts, tI, txt, n) {
  const RE = /\(\s*(?:인|서명)\s*\)(?![\s\S]*\(\s*(?:인|서명)\s*\))/;
  const tn = txt(ts[tI])
    .filter(n => RE.test(n.nodeValue))
    .pop();
  if (!tn) return false;
  const i = tn.nodeValue.search(RE);
  let before = tn.nodeValue.slice(0, i).replace(/\s+$/, '');
  const rest = tn.nodeValue.slice(i);
  let has = /\S/.test(before);
  if (!has) {
    const prev = ts.slice(0, tI).flatMap(t => txt(t));
    const own = txt(ts[tI]);
    const all = [...prev, ...own.slice(0, own.indexOf(tn))];
    for (let k = all.length - 1; k >= 0; k--) {
      const v = all[k].nodeValue.replace(/\s+$/, '');
      all[k].nodeValue = v;
      if (/\S/.test(v)) {
        has = true;
        break;
      }
    }
  }
  // 「성명:」처럼 칸 이름만 있으면 이름이 없는 것
  const lead = ts
    .map(t => t.textContent)
    .join('')
    .replace(RE, '')
    .replace(/\s/g, '');
  const named = has && !/^(성명|성 명)?[:：]?$|^["“]?을["”]?$/.test(lead);
  tn.nodeValue = before + (has ? ' '.repeat(n) : '') + rest;
  return named;
}
// 구역의 종이 크기·여백
function hwPageBox(doc) {
  const pp = byLocalName(doc, 'pagePr')[0],
    mg = pp && byLocalName(pp, 'margin')[0];
  const n = (e, a, d) => (e && e.getAttribute(a) != null ? +e.getAttribute(a) : d);
  const paperW = n(pp, 'width', 59528),
    gut = n(mg, 'gutter', 0),
    left = n(mg, 'left', 7086) + (pp && /LEFT/.test(pp.getAttribute('gutterType') || '') ? gut : 0),
    right = n(mg, 'right', 7086) + (pp && /RIGHT/.test(pp.getAttribute('gutterType') || '') ? gut : 0);
  return { paperW, left, textW: paperW - left - right };
}
// 문단의 줄이 시작하는 곳(종이 왼쪽 끝부터, HWPUNIT)과 그 칸의 너비: 본문은 왼쪽 여백, 표 칸 안이면 표 위치 + 앞 칸 너비 + 칸 안 여백
function hwLineOrigin(p, pg) {
  const kid = (e, nm) => e && [...e.children].find(c => c.localName === nm);
  const up = (e, nm) => {
    for (let a = e && e.parentNode; a && a.nodeType === 1; a = a.parentNode) if (a.localName === nm) return a;
    return null;
  };
  const tc = up(p, 'tc');
  if (!tc) return { x: pg.left, w: pg.textW, cell: false };
  const tbl = up(tc, 'tbl'),
    ap = up(tbl, 'p');
  const base = ap ? hwLineOrigin(ap, pg) : { x: pg.left, w: pg.textW };
  const pos = kid(tbl, 'pos'),
    tw = +(kid(tbl, 'sz') || { getAttribute: () => 0 }).getAttribute('width') || 0;
  const at = (e, a) => (e ? e.getAttribute(a) || '' : '');
  const off = +at(pos, 'horzOffset') || 0,
    rel = at(pos, 'horzRelTo'),
    al = at(pos, 'horzAlign');
  const place = (o0, W0) => (al === 'RIGHT' ? o0 + W0 - tw - off : al === 'CENTER' ? o0 + (W0 - tw) / 2 + off : o0 + off);
  let left;
  if (at(pos, 'treatAsChar') === '1') left = base.x;
  else if (rel === 'PAPER') left = place(0, pg.paperW);
  else if (rel === 'PAGE' || rel === 'COLUMN') left = place(pg.left, pg.textW);
  else left = place(base.x, base.w);
  // 칸의 가로 위치: 열마다 너비(한 칸짜리 셀에서) → 이 칸 열 번호까지 더함
  const cells = [...tbl.children].filter(r => r.localName === 'tr').flatMap(r => [...r.children].filter(c => c.localName === 'tc'));
  const colW = {};
  cells.forEach(c => {
    const ad = kid(c, 'cellAddr'),
      sp = kid(c, 'cellSpan'),
      sz = kid(c, 'cellSz');
    if (ad && sz && (!sp || +at(sp, 'colSpan') === 1)) colW[+at(ad, 'colAddr')] = +at(sz, 'width');
  });
  const ad = kid(tc, 'cellAddr'),
    col = ad ? +at(ad, 'colAddr') : 0;
  let x = 0;
  for (let c = 0; c < col; c++) x += colW[c] || 0;
  const cm = kid(tc, 'cellMargin') || kid(tbl, 'inMargin'),
    cml = +at(cm, 'left') || 0,
    cmr = +at(cm, 'right') || 0,
    cw = +at(kid(tc, 'cellSz'), 'width') || tw;
  return { x: left + x + cml, w: cw - cml - cmr, cell: true };
}
function hwSigAll(doc, v) {
  if (!v.sigInfo) return 0;
  let n = 0;
  hwSigParas(doc).forEach(p => {
    if (hwPutSig(p, v, v.sigInfo)) n++;
  });
  return n;
}
const dataUrlBytes = u => b64u8(String(u).split(',')[1] || '');
