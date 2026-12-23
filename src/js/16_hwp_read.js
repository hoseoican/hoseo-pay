/* =====================================================================
   한글 인건비 지급 신청서(.hwpx·.hwp) → 모든 탭 (초등돌봄·교육·AISW교육센터 공통)
   신청서 1장 = 강사 1명의 수업 1건. 사업별·달별로 이 브라우저에 저장(연간 내역 확인용)
   (자료 이름이 aisw 인 것은 처음 AISW용으로 만들었기 때문 — 지금은 두 사업 공통)
   16  저장 자료 기본 · 파일 읽기(표의 칸 꺼내기) · 등록   16b 칸 → 신청서 값   16c 신청서 자료 → 화면용 표 · 증빙 줄
   ===================================================================== */
function bk(k) {
  return biz === 'nb' ? k : k + '_' + biz;
} // 사업별로 따로 기억하는 설정 이름(1권역은 예전 이름 그대로)
function aiswYM() {
  const m = /^(\d{4})-(\d{2})$/.exec(aisw.ym || '');
  if (m) return { y: +m[1], m: +m[2] };
  const [y, mo] = prevYM().split('-').map(Number);
  return { y, m: mo };
}
const appBiz = a => a.biz || 'aisw'; // 예전에 저장한 신청서는 AISW
function bizApps() {
  return aisw.apps.filter(a => appBiz(a) === biz);
} // 지금 고른 사업의 신청서
function curApps() {
  return bizApps().filter(a => a.ym === aisw.ym);
}
function fixYm() {
  if (!curApps().length) {
    const ks = bizApps()
      .map(a => a.ym)
      .sort();
    if (ks.length) aisw.ym = ks[ks.length - 1];
  }
}
let aiswTimer = null;
function saveAisw() {
  clearTimeout(aiswTimer);
  aiswTimer = setTimeout(() => idb.set('aiswData', aisw).catch(e => console.error(e)), 300);
  dbQueue();
}

/* --- hwpx 읽기: 표의 칸을 순서대로 꺼냄 (「머리글 칸 → 바로 다음 칸」으로 값을 찾는 것은 16b hwpFields) --- */
function hwpCells(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const byLocal = (el, name) => [...el.getElementsByTagName('*')].filter(n => n.localName === name);
  const tText = t =>
    [...t.childNodes]
      .map(n => (n.nodeType === 3 ? n.nodeValue : n.localName === 'lineBreak' ? '\n' : /Space$|^tab$/.test(n.localName || '') ? ' ' : ''))
      .join('');
  return byLocal(doc, 'tc').map(tc =>
    byLocal(tc, 'p')
      .filter(p => !hwInMemo(p))
      .map(p =>
        byLocal(p, 't')
          .filter(t => !hwInMemo(t))
          .map(tText)
          .join('')
      )
      .join('\n')
  );
}
// 한글 메모(칸에 붙은 안내 풍선)의 글자인지: 칸(tc)에 닿기 전에 fieldBegin(메모) 안에 있으면
function hwInMemo(n) {
  for (let a = n.parentNode; a && a.localName !== 'tc'; a = a.parentNode) if (a.localName === 'fieldBegin') return true;
  return false;
}
/* --- 옛 형식 한글(.hwp, HWP 5.0) 읽기: 표의 칸(LIST_HEADER)마다 그 안 문단 글자(PARA_TEXT)를 모음 --- */
function hwp5Cells(u8) {
  let cfb;
  try {
    cfb = XLSX.CFB.read(u8, { type: 'array' });
  } catch (e) {
    throw new Error('한글(hwp) 문서가 아니거나 열 수 없는 형식입니다');
  }
  const get = p => {
    const e = XLSX.CFB.find(cfb, p);
    return e && e.content ? new Uint8Array(e.content) : null;
  };
  const fh = get('/FileHeader');
  if (!fh || String.fromCharCode(...fh.slice(0, 17)) !== 'HWP Document File')
    throw new Error('한글(hwp) 문서가 아니거나 너무 옛날 형식입니다 — 한글에서 hwpx로 다시 저장해 주세요');
  const flags = fh[36] | (fh[37] << 8) | (fh[38] << 16) | (fh[39] << 24);
  if (flags & 2) throw new Error('암호가 걸린 한글 문서는 읽을 수 없습니다');
  if (flags & 4) throw new Error('배포용 문서는 읽을 수 없습니다 — 한글에서 hwpx로 다시 저장해 주세요');
  const cells = [];
  for (let s = 0; ; s++) {
    let raw = get('/BodyText/Section' + s);
    if (!raw) break;
    if (flags & 1) raw = new Uint8Array(XLSX.CFB.utils._inflateRaw(raw)); // 압축된 문서
    const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    let pos = 0,
      cur = null;
    while (pos + 4 <= raw.length) {
      const h = dv.getUint32(pos, true);
      pos += 4;
      const tag = h & 0x3ff,
        lvl = (h >>> 10) & 0x3ff;
      let size = h >>> 20;
      if (size === 0xfff) {
        size = dv.getUint32(pos, true);
        pos += 4;
      }
      const body = raw.subarray(pos, pos + size);
      pos += size;
      if (tag === 72) {
        cur = { lvl, t: [] };
        cells.push(cur);
      } // 칸 시작
      else if (tag === 67) {
        // 문단 글자
        if (!cur || lvl <= cur.lvl) {
          cur = null;
          continue;
        } // 표 밖의 문단
        let out = '';
        for (let i = 0; i + 1 < body.length;) {
          const c = body[i] | (body[i + 1] << 8);
          if (c >= 32) {
            out += String.fromCharCode(c);
            i += 2;
          } else if (c === 10) {
            out += '\n';
            i += 2;
          } else if (c === 13 || c === 0 || c >= 24) i += 2;
          else {
            if (c === 9) out += ' ';
            i += 16;
          } // 그 밖의 조판 부호는 8글자 크기
        }
        cur.t.push(out);
      }
    }
  }
  if (!cells.length) throw new Error('문서에서 표를 찾지 못했습니다');
  return cells.map(c => c.t.join('\n'));
}
async function parseHwpx(f) {
  let cells;
  if (/\.hwp$/i.test(f.name)) cells = hwp5Cells(new Uint8Array(await f.arrayBuffer()));
  else {
    const zip = await JSZip.loadAsync(await f.arrayBuffer());
    const secs = Object.keys(zip.files)
      .filter(n => /^Contents\/section\d+\.xml$/i.test(n))
      .sort((a, b) => +a.match(/(\d+)\.xml/)[1] - +b.match(/(\d+)\.xml/)[1]);
    if (!secs.length) throw new Error('한글(hwpx) 문서가 아니거나 열 수 없는 형식입니다');
    cells = (await Promise.all(secs.map(n => zip.file(n).async('string')))).flatMap(hwpCells); // 모든 구역(이력서가 뒤 구역에 있는 양식)
  }
  const f0 = hwpFields(cells);
  if (!hasName(f0.name) || (f0.amt === undefined && f0.basis === undefined))
    throw new Error('인건비 지급 신청서 양식(성명·금액 칸)을 찾지 못했습니다');
  const app = hwpToApp(f0, f.name);
  const cv = hwParseCv(cells);
  if (cvHasData(cv)) app.cv = cv; // 이력서 쪽이 작성돼 있으면 (저장할 때 강사 이력 정보로 옮김)
  return app;
}
async function addHwpFiles(files) {
  const msg = $('msg');
  if (noZip()) return;
  const hw = files.filter(f => /\.hwpx?$/i.test(f.name));
  const bad = [];
  const skipped = files.length - hw.length;
  const got = [];
  for (let i = 0; i < hw.length; i++) {
    msg.style.color = '';
    msg.textContent = `지급신청서 읽는 중… (${i + 1}/${hw.length}) ${hw[i].name}`;
    try {
      got.push(await parseHwpx(hw[i]));
    } catch (e) {
      console.error(e);
      bad.push(`${hw[i].name}: ${e && e.message ? e.message : '읽지 못했습니다'}`);
    }
  }
  // 한 번에 넣은 파일 중 내용이 똑같은 신청서는 서로 다른 건으로 둠(같은 날 여러 반 등) — 다시 넣으면 순서대로 바뀜
  const seen = new Map();
  got.forEach(a => {
    const n = (seen.get(a.id) || 0) + 1;
    seen.set(a.id, n);
    if (n > 1) {
      a.id += '#' + n;
      a.notes.push(`같은 내용의 신청서 ${n}번째 — 중복인지 확인`);
    }
  });
  let added = 0,
    replaced = 0;
  let nCv = 0;
  got.forEach(a => {
    if (a.cv) {
      // 이력서 → 주민번호별 강사 이력 정보 (새로 낸 것으로 바꿈)
      if (a.jumin.length === 13) {
        aisw.cv = aisw.cv || {};
        aisw.cv[a.jumin] = { ...a.cv, name: a.name, from: a.fname, at: new Date().toLocaleDateString('ko-KR') };
        nCv++;
      }
      delete a.cv;
    }
    const k = aisw.apps.findIndex(x => x.id === a.id);
    if (k >= 0) {
      aisw.apps[k] = a;
      replaced++;
    } else {
      aisw.apps.push(a);
      added++;
    }
  });
  if (got.length) {
    const cnt = new Map();
    got.forEach(a => cnt.set(a.ym, (cnt.get(a.ym) || 0) + 1));
    aisw.ym = [...cnt].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))[0][0];
    saveAisw();
    applyAisw();
    if (mode !== 'hwp') setMode('hwp');
    const others = [...cnt.keys()].filter(k => k !== aisw.ym).sort();
    if (got.length && !got.some(a => !!a.fee === isFee())) setAppPart(isFee() ? 'lec' : 'fee'); // 넣은 신청서가 모두 다른 구분이면 그 탭으로
    hwpFlash =
      `[${bizName()}] 지급신청서 ${got.length}건을 읽었습니다 (새로 ${added}건${replaced ? ` · 바뀜 ${replaced}건` : ''}${nCv ? ` · 이력서 ${nCv}명 기억` : ''})` +
      (others.length ? ` · 다른 달(${others.join(', ')}) 신청서도 저장했습니다 — 「귀속 연월」에서 선택하세요` : '') +
      ' — 다른 메뉴에 반영되었습니다';
  } else hwpFlash = '읽은 신청서가 없습니다';
  if (skipped) bad.push(`지급신청서와 함께 넣은 다른 파일 ${skipped}개는 건너뛰었습니다`);
  if (bad.length) hwpFlash += ' · ※ ' + bad.join(' / ');
  if (!got.length && mode !== 'hwp') {
    msg.style.color = '#dc2626';
    msg.textContent = hwpFlash;
    hwpFlash = '';
    return;
  }
  render();
}
