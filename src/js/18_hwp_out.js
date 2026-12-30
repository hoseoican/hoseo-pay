/* =====================================================================
   한글(.hwpx) 개인별 인건비 지급 신청서 출력
   - 사업(늘봄/AISW)마다 빈 양식(.hwpx)을 한 번 넣어 두면 이 브라우저에 기억 (IndexedDB 'hwpOutTpl')
   - 양식의 「머리글 칸 → 바로 다음 칸」에 값을 넣음 (한글 신청서 읽기와 같은 방식)
   - 한 사람당 파일(zip으로 묶음) / 한 파일에 모두(사람마다 구역을 나눠 쪽이 바뀜)
   ===================================================================== */
let hwpOutTpl = {}; // { nb: {name, buf}, aisw: {name, buf} } — 사용자가 넣은 양식
// 기본 양식(내장, 초등돌봄·교육·AISW 공통 — 2026.12.04-10 사용자 확인 「빈 한글 양식은 동일」): 사용자가 보낸 빈 인건비 지급 신청서(.hwpx)에서 「강사 수업 보고」와 로고 그림을 뺀 것 (개인정보 없음)
const HWP_TPL_NB_B64 = '@@asset:assets/hwp_template_nb.hwpx@@';
function builtinHwpTpl(b) {
  if (!bizOk(b)) return null;
  const u = b64u8(HWP_TPL_NB_B64);
  return { name: `${bizCfg(b).name} 인건비 지급 신청서 (기본 양식)`, buf: u.buffer, builtin: true };
}
const curHwpTpl = () => hwpOutTpl[biz] || builtinHwpTpl(biz);
idb
  .get('hwpOutTpl')
  .then(v => {
    if (v && typeof v === 'object') hwpOutTpl = v;
    if (mode === 'app') render();
  })
  .catch(() => {});
const HWX_MIME = 'application/hwp+zip';
const hwOutLabels = {
  ...HW_LABELS,
  '생년월일': 'birth',
  '성별': 'sex',
  '소속기관': 'org',
  '휴대폰': 'tel',
  '핸드폰': 'tel',
  '직위/직책': 'position',
  '직위직책': 'position',
  '전공(세부전공)': 'major',
  '직장전화': 'wtel'
};
const byLocalName = (el, name) => [...el.getElementsByTagName('*')].filter(n => n.localName === name);
const tcText = tc =>
  byLocalName(tc, 't')
    .filter(t => !hwInMemo(t))
    .map(t => t.textContent)
    .join('');
// 칸의 글자를 바꿈: 첫 문단·첫 글자모양만 남기고 줄마다 줄바꿈
function hwSetCell(tc, text) {
  const ps = byLocalName(tc, 'p').filter(p => !hwInMemo(p)); // 메모 안의 문단은 건드리지 않음
  if (!ps.length) return;
  const p0 = ps[0],
    doc = tc.ownerDocument,
    NS = p0.namespaceURI;
  ps.slice(1).forEach(p => p.parentNode && p.parentNode.removeChild(p));
  [...p0.childNodes].filter(n => n.localName === 'linesegarray').forEach(n => p0.removeChild(n)); // 줄 배치 정보는 한글이 다시 계산
  let runs = [...p0.childNodes].filter(n => n.localName === 'run');
  let r0 = runs.find(r => [...r.childNodes].some(n => n.localName === 't')) || runs[0];
  if (!r0) {
    r0 = doc.createElementNS(NS, p0.prefix ? p0.prefix + ':run' : 'run');
    r0.setAttribute('charPrIDRef', '0');
    p0.appendChild(r0);
  }
  runs
    .filter(r => r !== r0)
    .forEach(r => {
      if (![...r.childNodes].some(n => n.localName === 'ctrl')) p0.removeChild(r);
    });
  [...r0.childNodes].filter(n => n.localName === 't').forEach(n => r0.removeChild(n));
  const pre = r0.prefix ? r0.prefix + ':' : '';
  const t = doc.createElementNS(r0.namespaceURI, pre + 't');
  String(text ?? '')
    .split('\n')
    .forEach((ln, i) => {
      if (i) t.appendChild(doc.createElementNS(r0.namespaceURI, pre + 'lineBreak'));
      t.appendChild(doc.createTextNode(ln));
    });
  r0.appendChild(t);
}
// 지급구분: 해당 항목만 ☑, 나머지는 □
function hwSetCheck(tc, kind) {
  const ts = byLocalName(tc, 't').filter(t => !hwInMemo(t)),
    CK = /[☑■▣✔✓√●◼☒◉✅]/g;
  ts.forEach(t =>
    [...t.childNodes].forEach(n => {
      if (n.nodeType === 3) n.nodeValue = n.nodeValue.replace(CK, '□');
    })
  );
  for (let i = 0; i < ts.length; i++) {
    const t = ts[i],
      tx = t.textContent,
      k = tx.indexOf(kind);
    if (k < 0) continue;
    const before = tx.slice(0, k);
    const nodes = [...t.childNodes].filter(n => n.nodeType === 3);
    if (/□\s*$/.test(before)) {
      // 같은 글자 묶음 안에서 바로 앞 □ → ☑
      let acc = 0;
      for (const n of nodes) {
        const end = acc + n.nodeValue.length;
        if (k <= end) {
          const j = n.nodeValue.slice(0, k - acc).lastIndexOf('□');
          if (j >= 0) {
            n.nodeValue = n.nodeValue.slice(0, j) + '☑' + n.nodeValue.slice(j + 1);
            return true;
          }
        }
        acc = end;
      }
      for (const n of nodes) {
        const j = n.nodeValue.lastIndexOf('□');
        if (j >= 0) {
          n.nodeValue = n.nodeValue.slice(0, j) + '☑' + n.nodeValue.slice(j + 1);
          return true;
        }
      }
    } else if (!before.trim() && i > 0) {
      // 앞 글자 묶음이 □ 로 끝나면
      for (let q = i - 1; q >= 0; q--) {
        const ns = [...ts[q].childNodes].filter(n => n.nodeType === 3 && /□\s*$/.test(n.nodeValue));
        if (ns.length) {
          const n = ns[ns.length - 1],
            j = n.nodeValue.lastIndexOf('□');
          n.nodeValue = n.nodeValue.slice(0, j) + '☑' + n.nodeValue.slice(j + 1);
          return true;
        }
        if (ts[q].textContent.trim()) break;
      }
    }
  }
  return false;
}
// 한 구역(section XML)에 한 사람 값 채우기
function hwFillSection(xml, v) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('양식 파일의 내용을 읽지 못했습니다');
  const filled = [];
  // 양식의 한글 메모(안내 풍선)는 모두 지움 (사용자 요청) — 메모 시작·끝 표시를 함께
  byLocalName(doc, 'fieldBegin')
    .filter(fb => fb.getAttribute('type') === 'MEMO')
    .forEach(fb => {
      const id = fb.getAttribute('id');
      byLocalName(doc, 'fieldEnd')
        .filter(fe => fe.getAttribute('beginIDRef') === id)
        .forEach(fe => {
          const c = fe.parentNode;
          if (c.localName === 'ctrl') c.parentNode.removeChild(c);
          else c.removeChild(fe);
        });
      const c = fb.parentNode;
      if (c.localName === 'ctrl') c.parentNode.removeChild(c);
      else c.removeChild(fb);
    });
  // 넣을 서류만 남김(신청서·이력서·통장 사본·동의서)
  const empty = hwDropParts(doc, v.parts, v.secStart, filled);
  const tcs = byLocalName(doc, 'tc'),
    done = new Set();
  const isLab = tc => !!hwOutLabels[hwNorm(tcText(tc))] || hwNorm(tcText(tc)) === '지급구분';
  const head = v.contentHead ? v.contentHead + '\n' : ''; // 「이번만 바꿔 넣기」 기안명: 내용 칸 첫 줄
  for (let i = 0; i < tcs.length - 1; i++) {
    const lab = hwNorm(tcText(tcs[i]));
    if (lab === '지급구분') {
      if (!done.has('kind') && v.kind) {
        hwSetCheck(tcs[i + 1], v.kind);
        done.add('kind');
        filled.push('지급구분');
      }
      i++;
      continue;
    }
    const k = hwOutLabels[lab];
    if (!k) continue;
    if (done.has(k) && k !== 'name') continue; // 성명은 이력사항 표에도 넣음
    if (isLab(tcs[i + 1]) && k !== 'when') continue;
    if (k === 'when' || k === 'place') {
      if (done.has('when')) continue;
      // 한 행 = [일시 칸들…, 장소 칸]. 일시가 「날짜 | 시간」 두 칸인 양식도 있음. 이어지는 행(머리글 없는 칸)도 같은 묶음
      const rows = [];
      let j = i + 1,
        w = 1;
      if (k === 'when') {
        const parts = [];
        while (j < tcs.length && !isLab(tcs[j]) && parts.length < 3) parts.push(tcs[j++]);
        if (j < tcs.length && hwOutLabels[hwNorm(tcText(tcs[j]))] === 'place' && parts.length) {
          w = parts.length;
          rows.push([...parts, tcs[j + 1]]);
          j += 2;
          while (j + w < tcs.length && !tcs.slice(j, j + w + 1).some(isLab)) {
            rows.push(tcs.slice(j, j + w + 1));
            j += w + 1;
          }
        } else {
          rows.push([tcs[i + 1], null]);
          j = i + 2;
        }
      } else {
        rows.push([null, tcs[i + 1]]);
        j = i + 2;
      }
      const E = v.whenList || [];
      // 일시 칸이 둘이면 날짜·시간을 나눠서, 하나면 「날짜 시간」
      const cellsOf = e => (w >= 2 ? [e.date2 || e.when, e.time || '', ...Array(w - 2).fill('')] : [e.when]);
      const put = (row, vals) =>
        row.forEach((c, q) => {
          if (c) hwSetCell(c, vals[q] ?? '');
        });
      if (E.length && E.length <= rows.length) {
        E.forEach((e, q) => put(rows[q], [...cellsOf(e), e.place]));
        rows.slice(E.length).forEach(r => put(r, []));
      } else {
        const cols = E.map(cellsOf);
        put(rows[0], [
          ...Array(w)
            .fill(0)
            .map((_, q) => cols.map(c => c[q]).join('\n')),
          E.map(e => e.place).join('\n')
        ]); // 일시 줄과 장소 줄을 맞춤
        rows.slice(1).forEach(r => put(r, []));
      }
      done.add('when');
      done.add('place');
      filled.push('일시', '장소');
      i = j - 1;
      continue;
    }
    if (k === 'content' && !v.isFee && !v.asIs && v.contentLine) {
      // 연수 · 강의 사업의 내용 문구(trainLine — 학년도 · 학기는 귀속 연월로): 첫 줄 문구 + 맡은 프로그램을 한 줄씩
      hwSetCell(tcs[i + 1], head + [v.contentLine, ...(v.programList || []).map(x => '- ' + x)].join('\n'));
      done.add(k);
      filled.push(lab);
      i++;
      continue;
    }
    if (k === 'content' && !v.isFee && !v.asIs) {
      // 양식에 「앵커 초등돌봄·교육 주강사 업무」(예전 양식은 「앵커 늘봄학교 …」)처럼 구분이 적혀 있으면 그 문구에서 구분만 바꿈 (수업 보고 안내 줄은 뺌)
      const lines = byLocalName(tcs[i + 1], 'p')
        .filter(p => !hwInMemo(p))
        .map(p =>
          byLocalName(p, 't')
            .filter(t => !hwInMemo(t))
            .map(t => t.textContent)
            .join('')
            .trim()
        )
        .filter(Boolean);
      const L0 = lines.find(l => /(주|보조)\s*강사/.test(l) && !/수업\s*보고/.test(l));
      // AISW(수기 입력·엑셀)는 양식 문구의 사업 이름만 「디지털새싹」으로
      const L = L0 && v.bizTag ? L0.replace(/앵커\s*(초등\s*돌봄\s*·\s*교육|늘봄\s*학교)/, v.bizTag) : L0;
      if (L && v.roleLines) {
        hwSetCell(
          tcs[i + 1],
          head +
            v.roleLines
              .map(
                x =>
                  L.replace(/(주|보조)\s*강사/, x.role).replace(/\s*[:：]\s*$/, '') +
                  (x.when ? ': ' + x.when : '') +
                  (x.programs ? '\n' + x.programs : '')
              )
              .join('\n')
        );
        done.add(k);
        filled.push(lab);
        i++;
        continue;
      }
      if (L && v.role) {
        hwSetCell(tcs[i + 1], head + L.replace(/(주|보조)\s*강사/, v.role) + (v.program ? '\n' + v.program : ''));
        done.add(k);
        filled.push(lab);
        i++;
        continue;
      }
    }
    if (v[k] === undefined) continue;
    hwSetCell(tcs[i + 1], k === 'content' ? head + v[k] : v[k]);
    done.add(k);
    filled.push(lab);
    i++;
  }
  // 이력서의 학력(5칸)·경력(3칸) 표: 머리글 다음 행부터 차례로
  const T2 = byLocalName(doc, 'tc');
  [
    ['기간(년,월)', 5, v.edu],
    ['근무기간', 3, v.career]
  ].forEach(([head, cols, data]) => {
    if (!data || !data.length) return;
    const h = T2.findIndex(tc => hwNorm(tcText(tc)) === head);
    if (h < 0) return;
    let r = 0;
    for (let q = h + cols; q + cols <= T2.length && r < data.length; q += cols) {
      const row = T2.slice(q, q + cols);
      if (row.some(tc => CV_STOP.test(hwNorm(tcText(tc))) || hwOutLabels[hwNorm(tcText(tc))])) break;
      row.forEach((tc, c) => hwSetCell(tc, data[r][c] || ''));
      r++;
    }
    if (r) filled.push(head === '근무기간' ? '경력' : '학력');
  });
  // 「…강사 수업 보고」 표와 그 뒤(다음 쪽 나눔 전까지)는 넣지 않음 (사용자 요청)
  const root = doc.documentElement,
    tops = [...root.childNodes].filter(n => n.localName === 'p');
  // 제목 표(「…」 강사 수업 보고)만 — 본 표 내용 칸의 「…강사 수업 보고 참조(하단)」 문구와 헷갈리지 않게 표 글자가 그것으로 끝나는지 봄
  const k0 = tops.findIndex(p => byLocalName(p, 'tbl').some(t => /강사수업보고$/.test(hwNorm(tcText(t)))));
  if (k0 >= 0) {
    let k1 = k0 + 1;
    while (k1 < tops.length && tops[k1].getAttribute('pageBreak') !== '1' && !byLocalName(tops[k1], 'secPr').length) k1++;
    // 수업 보고 제목 표가 든 문단에 다른 글자(예: 「상기 본인은…」)가 함께 있으면 그 글자는 남기고 표만 지움. 그 뒤 문단(「1. 강사 수업 운영 개요」·출근부 등)은 모두 지움
    tops.slice(k0, k1).forEach((p, q) => {
      const txt = byLocalName(p, 't')
        .filter(t => !hwInMemo(t) && !byLocalName(p, 'tbl').some(tb => tb.contains(t)))
        .map(t => t.textContent)
        .join('')
        .trim();
      if (byLocalName(p, 'secPr').length || (q === 0 && txt))
        byLocalName(p, 'tbl')
          .concat(byLocalName(p, 'pic'))
          .forEach(el => {
            if (el.parentNode) el.parentNode.removeChild(el);
          });
      else p.parentNode.removeChild(p);
    });
    filled.push('수업 보고 뺌');
  }
  // 표 밖의 서명 줄 「성명 :      (서명)」 → 이름 넣기
  byLocalName(doc, 'p').forEach(p => {
    if (byLocalName(p, 'tc').length || (p.parentNode && byLocalName(doc, 'tc').some(tc => tc.contains(p)))) return;
    const ts = byLocalName(p, 't').filter(t => !hwInMemo(t));
    const t = ts.find(x => /성\s*명\s*[:：]/.test(x.textContent));
    if (!t || !v.name) return;
    const rest = ts
      .slice(ts.indexOf(t) + 1)
      .map(x => x.textContent)
      .join('');
    if (hwNorm(rest.replace(/\(?\s*서\s*명\s*\)?|\(?\s*인\s*\)?/g, ''))) return; // 이미 이름이 적혀 있으면 그대로
    const spaced = [...v.name].join(' ');
    // 「성명:」 뒤에 빈칸(밑줄 칸)이 따로 있으면 이름을 그 칸 안에 넣어 밑줄 위에 오게 함 — 칸 길이는 비슷하게 유지
    const blank = ts
      .slice(ts.indexOf(t) + 1)
      .flatMap(x => [...x.childNodes])
      .find(n => n.nodeType === 3 && /^[\s_]{2,}$/.test(n.nodeValue));
    if (blank) {
      const len = blank.nodeValue.length,
        w = [...spaced].reduce((a, c) => a + (/[가-힣]/.test(c) ? 2 : 1), 0);
      blank.nodeValue = ' ' + spaced + ' '.repeat(Math.max(3, len - w - 1));
      filled.push('서명란 성명');
    } else {
      const tn = [...t.childNodes].find(n => n.nodeType === 3 && /성\s*명\s*[:：]/.test(n.nodeValue));
      if (tn) {
        tn.nodeValue = tn.nodeValue.replace(/(성\s*명\s*[:：]\s*)/, `$1${spaced}  `);
        filled.push('서명란 성명');
      }
    }
  });
  // 동의서 등의 날짜 줄 「2026년 9월  일」 → 신청일
  if (!empty && hwSetDate(doc, v.date)) filled.push('일자');
  // 서명란 「(인)」: 강사 카드 서명 그림
  const sigN = empty ? 0 : hwSigAll(doc, v);
  if (sigN) filled.push('서명');
  // 통장 사본 쪽: 강사 통장 사본 그림(13e)
  const bkN = !empty && v.bank && hwPutBank(doc, v.bank) ? 1 : 0;
  if (bkN) filled.push('통장 사본');
  let out = new XMLSerializer().serializeToString(doc);
  if (!/^<\?xml/.test(out)) out = '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>' + out;
  return { xml: out, filled, empty, sigN, bkN };
}
// 날짜만 있는 문단(「2026년 9월  일」처럼 월·일이 비었거나 예전 날짜)을 신청일(YYYY-MM-DD)로.
// 글자 조각(run)마다 글자 모양이 달라 조각을 나눈 그대로 고치고, 늘어난 글자 수만큼 앞 띄어쓰기를 줄여 줄 끝 위치를 맞춤
const HW_DATE_RE = /(20\d\d|20)\s*년\s*\d{0,2}\s*월\s*\d{0,2}\s*일/;
function hwSetDate(doc, ymd) {
  const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return 0;
  const nd = `${m[1]}년 ${+m[2]}월 ${+m[3]}일`,
    rest = `년 ${+m[2]}월 ${+m[3]}일`;
  let n = 0;
  byLocalName(doc, 'p').forEach(P => {
    const tn = [];
    [...P.childNodes]
      .filter(r => r.localName === 'run')
      .forEach(r =>
        [...r.childNodes].filter(t => t.localName === 't').forEach(t => [...t.childNodes].filter(x => x.nodeType === 3).forEach(x => tn.push(x)))
      );
    const full = tn.map(x => x.nodeValue).join('');
    const dm = full.match(HW_DATE_RE);
    if (!dm || full.replace(dm[0], '').trim()) return; // 날짜만 있는 줄만
    const s0 = dm.index,
      e0 = s0 + dm[0].length,
      k = full.indexOf('년', s0), // 연도 숫자와 「년…」이 다른 글자 조각일 수 있어 각각 제자리에
      lead = (full.match(/^\s*/) || [''])[0].length,
      cut = Math.min(Math.max(0, nd.length - dm[0].length), Math.max(0, lead - 1));
    let pos = 0;
    tn.forEach(x => {
      const v = x.nodeValue,
        a = pos,
        b = pos + v.length;
      pos = b;
      let o = '';
      for (let i = a; i < b; i++) {
        if (i < cut) continue; // 앞 띄어쓰기 줄이기
        if (i === s0) o += m[1];
        if (i === k) o += rest;
        if (i >= s0 && i < e0) continue;
        o += v[i - a];
      }
      x.nodeValue = o;
    });
    n++;
  });
  return n;
}
// 양식 파일(.hwpx) 꾸러미: 구역 파일 목록
async function hwTplPack(buf) {
  const zip = await JSZip.loadAsync(buf);
  const hpfPath = Object.keys(zip.files).find(n => /content\.hpf$/i.test(n)) || 'Contents/content.hpf';
  const hpf = zip.file(hpfPath) ? await zip.file(hpfPath).async('string') : '';
  const secs = Object.keys(zip.files)
    .filter(n => /^Contents\/section\d+\.xml$/i.test(n))
    .sort((a, b) => +a.match(/(\d+)\.xml/)[1] - +b.match(/(\d+)\.xml/)[1]);
  if (!secs.length) throw new Error('한글(hwpx) 문서가 아닙니다');
  const secXml = await Promise.all(secs.map(n => zip.file(n).async('string')));
  const head = zip.file('Contents/header.xml') ? await zip.file('Contents/header.xml').async('string') : '';
  return { zip, hpfPath, hpf, secs, secXml, head };
}
// 양식 확인: 성명·금액(또는 산출근거) 머리글이 있어야 함
async function hwTplCheck(buf) {
  const P = await hwTplPack(buf);
  const cells = P.secXml.flatMap(x => hwpCells(x)),
    labs = new Set(cells.map(hwNorm));
  if (!labs.has('성명') || !(labs.has('금액') || labs.has('산출근거'))) throw new Error('인건비 지급 신청서 양식(성명·금액 칸)을 찾지 못했습니다');
  const f = hwpFields(cells);
  if (hasName(f.name) && hwNum((String(f.amt ?? '').match(/[\d,.]*\d/) || [''])[0]) > 0)
    throw new Error('이미 내용이 적힌 신청서입니다 — 내용을 지운 빈 양식을 넣어 주세요');
  return true;
}
// 새 hwpx 꾸러미 만들기 (mimetype은 맨 앞·압축 안 함)
// bins: 서명 그림 [{id, url(PNG data URL)}] → BinData/{id}.png + 목록(content.hpf)
async function hwBuild(P, sectionXmls, bins = []) {
  const out = new JSZip();
  const mt = P.zip.file('mimetype');
  out.file('mimetype', mt ? await mt.async('string') : 'application/hwp+zip', { compression: 'STORE' });
  const skip = new Set(['mimetype', ...P.secs, P.hpfPath, 'Contents/header.xml', 'Preview/PrvText.txt', 'Preview/PrvImage.png']);
  for (const n of Object.keys(P.zip.files)) {
    const f = P.zip.files[n];
    if (f.dir || skip.has(n)) continue;
    out.file(n, await f.async('uint8array'));
  }
  let head = P.head != null ? P.head : P.zip.file('Contents/header.xml') ? await P.zip.file('Contents/header.xml').async('string') : '';
  const ext = b => (/^data:image\/jpe?g/.test(b.url) ? 'jpg' : 'png'); // 서명 = PNG, 통장 사본 = JPG
  bins.forEach(b => out.file(`BinData/${b.id}.${ext(b)}`, dataUrlBytes(b.url), { createFolders: false })); // 한글 파일처럼 폴더 항목은 따로 만들지 않음
  if (head) out.file('Contents/header.xml', head.replace(/(<hh:head\b[^>]*\bsecCnt=")\d+/, `$1${sectionXmls.length}`));
  sectionXmls.forEach((x, i) => out.file(`Contents/section${i}.xml`, x));
  // 목록(content.hpf)의 구역 항목을 새로
  let hpf = P.hpf;
  if (hpf) {
    hpf = hpf.replace(/<opf:item\b[^>]*href="Contents\/section\d+\.xml"[^>]*\/>/g, '').replace(/<opf:itemref\b[^>]*idref="section\d+"[^>]*\/>/g, '');
    const items = sectionXmls.map((_, i) => `<opf:item id="section${i}" href="Contents/section${i}.xml" media-type="application/xml"/>`).join('');
    const refs = sectionXmls.map((_, i) => `<opf:itemref idref="section${i}" linear="yes"/>`).join('');
    const binItems = bins.map(b => `<opf:item id="${b.id}" href="BinData/${b.id}.${ext(b)}" media-type="image/${ext(b)}" isEmbeded="1"/>`).join('');
    hpf = hpf.replace('</opf:manifest>', items + binItems + '</opf:manifest>').replace('</opf:spine>', refs + '</opf:spine>');
    out.file(P.hpfPath, hpf);
  }
  return out.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE', mimeType: HWX_MIME });
}
// 사람마다 구역을 복사할 때 표·그림 번호가 겹치지 않게
function hwRenumber(xml, k) {
  if (!k) return xml;
  return xml
    .replace(
      /(<hp:(?:tbl|pic|rect|ellipse|line|container|ole|equation|textart|connectLine|curve|polygon|arc)\b[^>]*?\s(?:id|instid)=")(\d+)"/g,
      (m, a, n) => a + ((+n + k * 7919) % 2147483000) + '"'
    )
    .replace(/(\sinstid=")(\d+)"/g, (m, a, n) => a + ((+n + k * 7919) % 2147483000) + '"');
}
// 시간 칸의 시간대들: 「08:30~09:30, 16:30~17:30」 → ['08:30~09:30', '16:30~17:30'] (시간대가 없으면 그대로 하나)
function hwTimeSlots(t) {
  const ms = [...String(t ?? '').matchAll(/\d{1,2}\s*:\s*\d{2}\s*[~∼\-–]\s*\d{1,2}\s*:\s*\d{2}/g)].map(m =>
    m[0].replace(/\s+/g, '').replace(/[∼\-–]/, '~')
  );
  return ms.length ? ms : [String(t ?? '').trim()];
}
// 월별 수업 일수(엑셀·자료 입력) → 이름별 일시·장소 (같은 학교·시간대끼리 날짜를 묶음, 해제한 수업 제외)
// 시간대가 다르면 신청서 일시의 아래 칸으로: 한 수업의 「08:30~09:30, 16:30~17:30」도 시간대마다 한 행
function appWhenPlace() {
  const res = new Map();
  if (!wb) return res;
  const M = $('appMonth').value.trim();
  const addLes = (nm, ds, place, pg, timeRaw) => {
    if (!ds.length) return;
    if (!res.has(nm)) res.set(nm, new Map());
    const g = res.get(nm);
    hwTimeSlots(timeRaw).forEach(time => {
      const key = place + '|' + time;
      if (!g.has(key)) g.set(key, { place, time, ds: new Set(), pg: new Set() });
      ds.forEach(d => g.get(key).ds.add(+d));
      if (pg) g.get(key).pg.add(pg);
    });
  };
  wb.SheetNames.forEach(sn => {
    const rows = sheetRows(sn),
      hi = findDaysHeader(rows);
    if (hi < 0) return;
    const head = T(rows[hi]);
    const iTot1 = head.findIndex(c => c.startsWith('총액')),
      mainEnd = iTot1 >= 0 ? iTot1 : 8;
    const iSub = head.findIndex((c, k) => k > mainEnd && c === '보조강사');
    const subEnd = iSub > 0 ? head.findIndex((c, k) => k > iSub && c.startsWith('총액')) : -1;
    const findIn = (re, a, b) => {
      for (let k = a; k <= b; k++) if (re.test(head[k] || '')) return k;
      return -1;
    };
    const iPl = findIn(/학교|장소/, 0, mainEnd),
      iPg = findIn(/^(연수\s*)?프로그램/, 0, mainEnd); // 프로그램… · 연수 프로그램명(00b 수업 자료 모양)
    const parts = [{ iN: mainNameIdx(head), iD: findIn(/^일자$/, 0, mainEnd), iT: findIn(/^시간$/, 0, mainEnd) }];
    if (iSub > 0 && subEnd > iSub) parts.push({ iN: iSub, iD: findIn(/^일자$/, iSub, subEnd), iT: findIn(/^시간$/, iSub, subEnd) });
    for (let i = hi + 1; i < rows.length; i++) {
      const r = rows[i],
        first = String(r[0]).trim();
      if (!/^\d+$/.test(first)) {
        if (first === '합계') break;
        continue;
      }
      if (excluded.has('days|' + sn + '|' + i)) continue;
      parts.forEach(pt => {
        if (pt.iN < 0) return;
        const nm = exactName(r[pt.iN]);
        if (!nm || nm === '-') return;
        const ds = pt.iD >= 0 ? dateList(r[pt.iD]) : [];
        if (!ds.length) return;
        const place = iPl >= 0 ? exactName(r[iPl]) : '',
          pg = iPg >= 0 ? exactName(r[iPg]) : '';
        addLes(nm, ds, place, pg, pt.iT >= 0 ? r[pt.iT] : '');
      });
    }
  });
  // 다른 기안과 한 달 합산하는 강사: 그 기안 수업의 일시·장소도(22b)
  xgLessonsFor([...res.keys()]).forEach((lines, nm) =>
    lines.forEach(l => addLes(nm, dateList(l.dates), exactName(l.school), exactName(l.prog), l.time))
  );
  const out = new Map();
  res.forEach((g, nm) =>
    out.set(
      nm,
      [...g.values()].map(x => {
        const ds = [...x.ds].sort((a, b) => a - b);
        return {
          when: `${M}월 ${ds.join(', ')}일${x.time ? ' ' + x.time : ''}`,
          date2: `(${M}월) ${ds.join(', ')}일`,
          time: x.time,
          place: x.place,
          programs: [...x.pg]
        };
      })
    )
  );
  return out;
}
// 한 줄(대량청구 신청서의 한 사람/한 건) → 양식에 넣을 값
function hwOutValues(p) {
  const j = p.jumin,
    c = j.length === 13 ? j.charAt(6) : '';
  const y2 = j.slice(0, 2),
    cent = '1256'.includes(c) ? 1900 : '3478'.includes(c) ? 2000 : 0;
  const birth = cent && j.length === 13 ? `${cent + +y2}. ${+j.slice(2, 4)}. ${+j.slice(4, 6)}.` : ''; // 날짜는 「1990. 3. 3.」 표기
  let whenList = p.whenList;
  if (!whenList && p.src) {
    // 한글 신청서 자료: 신청서에 적힌 일시·장소 그대로 (여러 줄이면 줄마다)
    const W = String(p.src.whenRaw || p.src.when || '')
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean)
      .reduce((o, l) => {
        if (o.length && /^[(（]?\s*\d{1,2}\s*월\s*[)）]?$/.test(o[o.length - 1])) o[o.length - 1] += ' ' + l;
        else o.push(l);
        return o;
      }, []);
    const P = String(p.src.placeRaw || p.src.place || '')
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean);
    const split = w => {
      const m = w.match(/\d{1,2}\s*:\s*\d{2}\s*[~∼\-–]\s*\d{1,2}\s*:\s*\d{2}/);
      return m ? { date2: w.replace(m[0], '').trim(), time: m[0].replace(/\s+/g, '') } : { date2: w, time: '' };
    };
    whenList =
      W.length > 1 && P.length <= W.length
        ? W.map((w, i) => ({ when: w, ...split(w), place: P[i] ?? '' }))
        : [{ when: W.join('\n'), date2: W.map(w => split(w).date2).join('\n'), time: W.map(w => split(w).time).join('\n'), place: P.join('\n') }];
  }
  return {
    name: dn(p.name),
    jumin: fmtJumin(j),
    org: p.org,
    tel: appTel(p.tel),
    addr: String(p.addr || '')
      .replace(/,?\n/g, ', ')
      .replace(/,\s*,/g, ','),
    content: bizApp() && p.src ? String(p.content ?? '') : p.content,
    basis: p.basis,
    amt: `${Number(p.amt).toLocaleString('ko-KR')}원`,
    acct: `${p.bank} ${p.acct}`.trim(),
    birth,
    sex: c ? ('13579'.includes(c) ? '남' : '여') : '',
    kind: p.kindLabel || '강사료',
    whenList: whenList || [],
    ...(() => {
      const c = (aisw.cv || {})[j];
      return c ? { position: c.position || '', major: c.major || '', wtel: c.wtel || '', edu: c.edu || [], career: c.career || [] } : {};
    })(),
    parts: hwPartsSel(),
    role: p.roleLabel || '',
    program: p.programs || '',
    programList: p.programList || [],
    contentLine: trainLine(biz, $('appYear').value.trim(), $('appMonth').value.trim()),
    roleLines: p.roleLines || null,
    isFee: (p.kindLabel || '강사료') !== '강사료',
    // 지급신청서가 주 자료인 사업(AISW): 등록한 신청서 자료는 내용 칸을 신청서에 적힌 그대로(asIs), 수기 입력·엑셀은 양식 문구의 사업 이름을 사업 설정표의 말로(bizTag)
    asIs: bizApp() && !!p.src,
    bizTag: bizCfg().hwpTag
  };
}
function hwOutRows() {
  const built = buildAppRows();
  if (!built) return null;
  const hw = srcHwp || isFee(),
    wp = hw ? null : appWhenPlace(),
    seg = hw ? null : appSegments();
  const won = fmtN;
  built.rows.forEach(p => {
    p.kindLabel = isFee() ? (p.src && p.src.kind) || '자문료' : '강사료';
    if (!hw) {
      const nm = dn(p.name).trim();
      p.whenList = wp.get(nm) || wp.get(exactName(p.name)) || [];
      p.programList = [...new Set(p.whenList.flatMap(e => e.programs || []))];
      p.programs = p.programList.join(', ');
      // 구분(주강사/보조강사)마다 단가·차수가 다르므로 한 줄씩
      const g = new Map();
      (seg.get(p.name) || seg.get(nm) || []).forEach(x => {
        const key = x.label + '|' + x.amt + '|' + x.per;
        const o = g.get(key) || { label: x.label, amt: x.amt, per: x.per, days: 0 };
        o.days += x.days;
        g.set(key, o);
      });
      const parts = [...g.values()].sort((a, b) => (a.label === '보조강사') - (b.label === '보조강사') || b.amt - a.amt);
      if (parts.length)
        p.basis = parts
          .map(o => `${o.label} ${won(o.amt)}원 * ${appFmtNum(o.per)}시간 * ${o.days}일 = ${won(Math.round(o.amt * o.per * o.days))}원`)
          .join('\n');
      p.roleLabel = [...new Set(parts.map(o => o.label))].join('·');
    } else if (p.src) {
      p.roleLabel = p.src.fee ? '' : p.src.role;
      const pg = String(p.src.program || '').trim();
      p.programs = p.src.fee || /업무/.test(pg) ? '' : pg;
      if (!p.src.fee && p.src.segs && p.src.segs.length) {
        // 한 신청서에 여러 프로그램·구분: 구분마다 일자·프로그램
        const roles = [...new Set(p.src.segs.map(x => x.role))],
          [yy, mm] = String(p.src.ym || '')
            .split('-')
            .map(Number);
        p.roleLines = roles.map(r => {
          const S = p.src.segs.filter(x => x.role === r),
            ds = [...new Set(S.flatMap(x => x.dates))].sort((a, b) => a - b);
          const wds = [...new Set(ds.map(d => new Date(yy, mm - 1, d).getDay()))].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(w => HW_WD[w]);
          return {
            role: r,
            when: roles.length > 1 ? `${ds.join(', ')}일(${wds.join(', ')})` : '',
            programs: [
              ...new Set(
                [...S]
                  .sort((a, b) => ((new Date(yy, mm - 1, a.dates[0]).getDay() + 6) % 7) - ((new Date(yy, mm - 1, b.dates[0]).getDay() + 6) % 7))
                  .map(x => x.program)
              )
            ].join(', ')
          };
        });
      } // 「앵커 늘봄학교 업무」처럼 내용 문장이면 넣지 않음
      if (!p.src.fee)
        p.basis = String(p.basis)
          .replace(/\s*:\s*/g, ' ')
          .replace(/\s*\*\s*/g, ' * ')
          .replace(/\s*=\s*/g, ' = ');
    }
  });
  return built;
}
function hwOutDesc() {
  return appPart === 'fee' ? '자문료 지급 신청서' : '인건비 지급 신청서';
}
// ── 개인별 지급신청서 저장: ① 자료·확인 → ② 사람마다 채우기 → ③ 파일로 묶기 → ④ 내려받기·상태 줄 ──
// ① 만들 자료를 모으고 확인 창까지 거침. 만들 수 없거나 사용자가 그만두면 null
function hwOutPlan() {
  const tpl = curHwpTpl();
  const stop = m => (alert(m), null);
  if (!tpl) return stop(`${bizName()} 인건비 지급 신청서 빈 양식(.hwpx)을 먼저 넣어 주세요.\n([양식 등록] 버튼)`);
  if (!wb && !isFee()) return stop('강사료 자료가 없습니다(엑셀 업로드·수기 입력·지급신청서 등록).');
  if (noZip()) return null;
  const built = hwOutRows();
  render();
  if (!built || !built.rows.length) return stop('개인별 지급신청서로 만들 사람이 없습니다.');
  const { rows, issues } = built,
    parts = hwPartsSel();
  if (!HW_PARTS.some(([k]) => parts[k])) return stop('넣을 서류를 하나 이상 고르세요.');
  const sigOn = $('hwOutSig').checked,
    sigs = rows.map(p => (sigOn ? sigFor(p.name, p.jumin) : null));
  const noSig = sigOn && (parts.app || parts.agree) ? rows.filter((p, k) => !sigs[k]).map(p => dn(p.name)) : [];
  const banks = rows.map(p => (parts.bank ? bankFor(p.name, p.jumin) : null)),
    noBank = parts.bank ? rows.filter((p, k) => !banks[k]).map(p => dn(p.name)) : [];
  const noWhen = rows.filter(p => !(p.whenList && p.whenList.length) && !p.src).map(p => dn(p.name));
  const warn = [
    ...issues,
    ...(noWhen.length ? [`월별 수업 일수에서 일시를 찾지 못함: ${noWhen.join(', ')}`] : []),
    ...(noSig.length ? [`서명 그림 없음(강사 카드 미등록): ${noSig.join(', ')}`] : []),
    ...(noBank.length ? [`통장 사본 없음(통장 사본 쪽이 빈칸으로 나감): ${noBank.join(', ')}`] : [])
  ];
  if (warn.length && !confirm('확인이 필요한 항목이 있습니다. 그래도 만들까요?\n\n' + warn.join('\n'))) return null;
  const once = hwOnceGet();
  if (!hwOnceConfirm(once, rows.length)) return null; // 이번만 바꿔 넣기: 모든 사람의 문서가 바뀌므로 한 번 더 확인
  return { tpl, rows, parts, sigOn, sigs, banks, warn, once, conv: hwOutFmt() === 'hpdf' };
}
// ② 사람마다 양식 구역을 채움 → [{ xmls, bins }] 와 서명을 넣은 사람 수
function hwOutFill(P, plan) {
  const starts = hwSecStarts(P.secXml),
    sigInfo = plan.sigOn ? hwSigPrep(P, true) : null,
    date = $('appDate').value; // 신청일 → 동의서 날짜
  let nSig = 0;
  const per = plan.rows.map((p, k) => {
    const v = hwOutValues(p);
    hwOnceApply(v, plan.once);
    Object.assign(v, {
      date,
      sigInfo,
      sig: plan.sigs[k] ? { ...plan.sigs[k], id: `hsig${k + 1}` } : null,
      bank: plan.banks && plan.banks[k] ? { ...plan.banks[k], id: `hbk${k + 1}` } : null
    });
    const R = P.secXml.map((x, si) => hwFillSection(x, { ...v, secStart: starts[si] })).filter(r => !r.empty);
    const put = R.some(r => r.sigN);
    if (put) nSig++;
    const bins = [...(put ? [{ id: v.sig.id, url: v.sig.url }] : []), ...(R.some(r => r.bkN) ? [{ id: v.bank.id, url: v.bank.url }] : [])];
    return { xmls: R.map(r => r.xml), bins };
  });
  if (per.some(x => !x.xmls.length)) throw new Error('고른 서류가 양식에 없습니다');
  return { per, nSig };
}
// ③ 저장할 파일 하나로: 통합 = 한글 파일 하나 / 개인별 = 사람마다 한글 파일 묶음(ZIP). PDF 변환용이면 변환 실행 파일을 함께 묶음
async function hwOutPack(P, per, plan, how, desc, ym) {
  const files = [];
  if (how === 'one') {
    const xmls = per.flatMap((x, k) => x.xmls.map(s => hwRenumber(s, k)));
    files.push([
      `${cleanFname(desc) || '신청서'}_${ym}.hwpx`,
      await hwBuild(
        P,
        xmls,
        per.flatMap(x => x.bins)
      )
    ]);
  } else {
    const used = new Map();
    for (let k = 0; k < per.length; k++) {
      const nm = cleanFname(dn(plan.rows[k].name)) || `신청서${k + 1}`,
        n = (used.get(nm) || 0) + 1;
      used.set(nm, n);
      files.push([`${nm}${n > 1 ? '_' + n : ''}_${desc}.hwpx`, await hwBuild(P, per[k].xmls, per[k].bins)]);
    }
  }
  const tag = plan.conv ? 'PDF변환용' : '한글';
  if (how === 'one' && !plan.conv) return { buf: files[0][1], name: `${desc}_${ym}`, ext: '.hwpx', suffix: `_${desc}(${tag})` };
  const z = new JSZip();
  files.forEach(([n, b]) => z.file(n, b));
  if (plan.conv) hwConvAdd(z, files.length, how === 'one');
  return {
    buf: await z.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' }),
    name: `${desc}_${tag}_${ym}`,
    ext: '.zip',
    suffix: `_${desc}(${tag})`
  };
}
// ④ 끝난 뒤 상태 줄
function hwOutDoneText(saved, plan, how, desc, nSig) {
  const onceL = hwOnceLabels(plan.once);
  return [
    `「${saved}」(으)로 저장했습니다`,
    `${plan.conv ? '한글(PDF 변환용)' : '한글'} ${desc} ${plan.rows.length}${how === 'one' ? '명(한 파일)' : '개 파일(묶음)'}`,
    HW_PARTS.filter(([k]) => plan.parts[k])
      .map(x => x[1])
      .join('·'),
    plan.sigOn && `서명 ${nSig}명`,
    onceL.length && `이번만 바꿈: ${onceL.join('·')}`,
    plan.warn.length && `※ 확인 필요 ${plan.warn.length}건`,
    plan.conv
      ? `압축을 모두 푼 뒤 「${HW_CONV_BAT}」를 실행하면 한글이 PDF로 바꿔 「PDF」 폴더에 저장합니다`
      : '한글에서 열어 내용을 꼭 확인해 주세요'
  ]
    .filter(Boolean)
    .join(' · ');
}
async function exportHwpOut(how) {
  await xgReady(); // 다른 기안과 함께 지급할 금액을 다 읽은 뒤(22b)
  const plan = hwOutPlan();
  if (!plan) return;
  const msg = $('msg'),
    btn = $(how === 'one' ? 'hwOutOne' : 'hwOutEach'),
    btnTxt = btn ? btn.textContent : '';
  if (btn) busyBtn(btn);
  try {
    msg.style.color = '';
    msg.textContent = '개인별 지급신청서 만드는 중…';
    const P = await hwTplPack(plan.tpl.buf),
      desc = hwOutDesc(),
      ym = `${$('appYear').value.trim()}년${$('appMonth').value.trim()}월`;
    const { per, nSig } = hwOutFill(P, plan);
    const f = await hwOutPack(P, per, plan, how, desc, ym);
    const saved = await downloadXlsx(f.buf, f.name, f.ext, f.suffix);
    if (!saved) {
      savedMsg(null);
      return;
    }
    msg.style.color = plan.warn.length ? '#dc2626' : '';
    msg.textContent = hwOutDoneText(saved, plan, how, desc, nSig);
  } catch (err) {
    console.error(err);
    alert('개인별 지급신청서를 만들지 못했습니다.\n' + (err && err.message ? err.message : err));
  } finally {
    if (btn) {
      btn.textContent = btnTxt;
      btn.disabled = false;
    }
  }
}
function hwTplInfoText() {
  if (typeof hwPartsRefresh === 'function') setTimeout(hwPartsRefresh, 0);
  const t = curHwpTpl(),
    nm = bizName();
  return t ? `${nm} 양식: <b>${esc(t.name)}</b>` : `<span style="color:#dc2626">${nm} 빈 양식(.hwpx)을 먼저 넣어 주세요</span>`;
}
$('hwTplBtn').addEventListener('click', () => $('hwTplFile').click());
// 넣을 서류·서명 체크 설정은 18b_hwp_parts.js
$('hwTplFile').addEventListener('change', async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  if (!/\.hwpx$/i.test(f.name)) {
    alert('한글 .hwpx 양식만 넣을 수 있습니다.\n.hwp 양식은 한글에서 「다른 이름으로 저장 → 한글 문서(*.hwpx)」로 바꿔 주세요.');
    return;
  }
  try {
    const buf = await f.arrayBuffer();
    await hwTplCheck(buf);
    hwpOutTpl = { ...hwpOutTpl, [biz]: { name: f.name, buf } };
    await idb.set('hwpOutTpl', hwpOutTpl);
    render();
    showMsg(`한글 양식 「${f.name}」을(를) ${bizName()} 양식으로 기억했습니다`);
  } catch (err) {
    alert('양식을 넣지 못했습니다.\n' + (err && err.message ? err.message : err));
  }
});
$('hwTplDel').addEventListener('click', async () => {
  if (!hwpOutTpl[biz] || !confirm(builtinHwpTpl(biz) ? '넣어 둔 양식을 지우고 기본 양식(내장)으로 되돌릴까요?' : '기억해 둔 한글 양식을 지울까요?'))
    return;
  const o = { ...hwpOutTpl };
  delete o[biz];
  hwpOutTpl = o;
  await idb.set('hwpOutTpl', hwpOutTpl);
  render();
});
