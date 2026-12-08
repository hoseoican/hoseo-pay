/* =====================================================================
   개인별 지급신청서(한글) — 넣을 서류 고르기 · 서명 그림 넣기
   - 서류: 인건비 지급 신청서 / 이력서 / 통장 사본 / 개인정보 동의서. 쪽 맨 위 문단(제목·표 첫 글자)으로 어느 서류인지 알아봄
     빼는 서류의 문단은 지우고(구역 설정이 든 문단은 글자만 지움), 그 서류의 쪽 나눔은 다음 서류로 넘김, 내용이 없는 구역은 빼고 만듦
   - 서명: 끝이 「(인)」·「(서명)」인 문단마다 강사 카드 서명 그림을 글 앞으로 띄워 「(인)」 위에 놓음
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
    rightOf = {};
  for (const m of head.matchAll(/<hh:paraPr\b[^>]*\bid="(\d+)"[\s\S]*?<\/hh:paraPr>/g))
    align[m[1]] = (m[0].match(/<hh:align\b[^>]*\bhorizontal="(\w+)"/) || [])[1] || '';
  for (const m of head.matchAll(/<hh:charPr\b[^>]*\bid="(\d+)"[^>]*\bheight="(\d+)"/g)) charH[m[1]] = +m[2];
  if (!sigOn || !head) return { align, charH, rightOf };
  const need = new Set();
  P.secXml.forEach(x =>
    hwSigParas(hwParse(x)).forEach(p => {
      const pr = p.getAttribute('paraPrIDRef');
      if (pr != null && align[pr] !== 'RIGHT') need.add(pr);
    })
  );
  let h = head,
    next = Math.max(-1, ...Object.keys(align).map(Number)) + 1;
  need.forEach(pr => {
    const m = h.match(new RegExp(`<hh:paraPr\\b[^>]*\\bid="${pr}"[\\s\\S]*?<\\/hh:paraPr>`));
    if (!m || !/<\/hh:paraProperties>/.test(h)) return;
    const id = String(next++);
    const cl = m[0]
      .replace(/(<hh:paraPr\b[^>]*\bid=")\d+"/, `$1${id}"`)
      .replace(/(<hh:align\b[^>]*\bhorizontal=")\w+"/, '$1RIGHT"')
      .replace(/(<hc:intent\b[^>]*\bvalue=")-?\d+"/g, '$10"');
    h = h
      .replace('</hh:paraProperties>', cl + '</hh:paraProperties>')
      .replace(/(<hh:paraProperties\b[^>]*\bitemCnt=")(\d+)"/, (a, b, n) => `${b}${+n + 1}"`);
    align[id] = 'RIGHT';
    rightOf[pr] = id;
  });
  P.head = h;
  return { align, charH, rightOf };
}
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
  if (info.align[pr] !== 'RIGHT' && info.rightOf[pr]) {
    p.setAttribute('paraPrIDRef', info.rightOf[pr]);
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
  [...p.childNodes].filter(n => n.localName === 'linesegarray').forEach(n => p.removeChild(n)); // 줄 배치는 한글이 다시 계산
  if (!v.sig) return false;
  // 크기: 너비 20mm(높이 9mm를 넘으면 높이에 맞춤) · 위치: 「(인)」 가운데 위, 오른쪽은 줄 끝에서 3mm까지
  const HU = 7200 / 25.4,
    run = ts[tI].parentNode,
    fh = info.charH[run.getAttribute('charPrIDRef')] || 1000,
    pw = v.sig.w || 300,
    ph = v.sig.h || 100;
  let W = 20 * HU,
    H = (W * ph) / pw;
  if (H > 9 * HU) {
    H = 9 * HU;
    W = (H * pw) / ph;
  }
  W = Math.round(W);
  H = Math.round(H);
  const R = x0 + wid,
    inW = fh * 1.7;
  const X = Math.round(Math.min(R - inW / 2 - W / 2, R + 3 * HU - W)),
    Y = Math.round(fh * 0.55 - H / 2);
  const oW = pw * 75,
    oH = ph * 75,
    rnd = n => n + Math.floor(Math.random() * 1e8);
  const pic =
    `<hp:pic id="${rnd(1900000000)}" zOrder="${rnd(100)}" numberingType="PICTURE" textWrap="IN_FRONT_OF_TEXT" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" href="" groupLevel="0" instid="${rnd(900000000)}" reverse="0">` +
    `<hp:offset x="0" y="0"/><hp:orgSz width="${oW}" height="${oH}"/><hp:curSz width="${W}" height="${H}"/>` +
    `<hp:flip horizontal="0" vertical="0"/><hp:rotationInfo angle="0" centerX="${W >> 1}" centerY="${H >> 1}" rotateimage="1"/>` +
    `<hp:renderingInfo><hc:transMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/><hc:scaMatrix e1="${(W / oW).toFixed(6)}" e2="0" e3="0" e4="0" e5="${(H / oH).toFixed(6)}" e6="0"/><hc:rotMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/></hp:renderingInfo>` +
    `<hp:imgRect><hc:pt0 x="0" y="0"/><hc:pt1 x="${oW}" y="0"/><hc:pt2 x="${oW}" y="${oH}"/><hc:pt3 x="0" y="${oH}"/></hp:imgRect>` +
    `<hp:imgClip left="0" right="${oW}" top="0" bottom="${oH}"/><hp:inMargin left="0" right="0" top="0" bottom="0"/>` +
    `<hp:imgDim dimwidth="${oW}" dimheight="${oH}"/>` +
    `<hc:img binaryItemIDRef="${v.sig.id}" bright="0" contrast="0" effect="REAL_PIC" alpha="0"/><hp:effects/>` +
    `<hp:sz width="${W}" widthRelTo="ABSOLUTE" height="${H}" heightRelTo="ABSOLUTE" protect="0"/>` +
    `<hp:pos treatAsChar="0" affectLSpacing="0" flowWithText="1" allowOverlap="1" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="PARA" vertAlign="TOP" horzAlign="LEFT" vertOffset="${Y}" horzOffset="${X}"/>` +
    `<hp:outMargin left="0" right="0" top="0" bottom="0"/></hp:pic>`;
  const doc = p.ownerDocument,
    root = doc.documentElement;
  const hpNS = p.namespaceURI,
    hcNS = root.lookupNamespaceURI('hc') || 'http://www.hancom.co.kr/hwpml/2011/core';
  const el = hwParse(`<w xmlns:hp="${hpNS}" xmlns:hc="${hcNS}">${pic}</w>`).documentElement.firstElementChild;
  run.insertBefore(doc.importNode(el, true), ts[tI]);
  return true;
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
