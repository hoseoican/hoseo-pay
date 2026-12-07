/* =====================================================================
   한글 인건비 지급 신청서(.hwpx·.hwp) → 모든 탭 (초등돌봄·교육·AISW교육센터 공통)
   신청서 1장 = 강사 1명의 수업 1건. 사업별·달별로 이 브라우저에 저장(연간 내역 확인용)
   (자료 이름이 aisw 인 것은 처음 AISW용으로 만들었기 때문 — 지금은 두 사업 공통)
   ===================================================================== */
function bk(k) {
  return biz === 'aisw' ? k + '_aisw' : k;
} // 사업별로 따로 기억하는 설정 이름
function insOn() {
  return biz !== 'aisw';
} // AISW는 산재·고용보험 공제 없음
function payFmtDef() {
  return biz === 'aisw' ? '{연도}년 디지털새싹 {월}월 외부강사료' : PAY_FMT_DEFAULT;
}
function payFeeFmtDef() {
  return biz === 'aisw' ? '{연도}년 디지털새싹 {월}월 자문료' : '<25.P4C.25.N2>_{지출일}_앵커늘봄_자문료(지자체)_{월}월_{이름}';
}
function appDef() {
  return biz === 'aisw' ? { title: `${aiswYM().y}년 디지털새싹 강사 인건비 지급 신청서`, fmt: APP_DEF.fmt, org: '', boss: APP_DEF.boss } : APP_DEF;
}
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

/* --- hwpx 읽기: 표의 칸을 순서대로 읽어 「머리글 칸 → 바로 다음 칸」으로 값을 찾음 --- */
const hwNorm = s => String(s ?? '').replace(/\s+/g, '');
const hwOne = v =>
  String(v ?? '')
    .replace(/\s+/g, ' ')
    .trim();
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
const HW_LABELS = {
  '성명': 'name',
  '주민등록번호': 'jumin',
  '주민번호': 'jumin',
  '소속': 'org',
  '연락처': 'tel',
  '주소': 'addr',
  '일시': 'when',
  '장소': 'place',
  '내용': 'content',
  '산출근거': 'basis',
  '금액': 'amt',
  '계좌번호': 'acct',
  '프로그램명': 'progName'
};
const hwIsLabel = c => !!HW_LABELS[hwNorm(c)] || hwNorm(c) === '지급구분';
function hwpFields(cells) {
  const f = {};
  for (let i = 0; i < cells.length - 1; i++) {
    const lab = hwNorm(cells[i]);
    // 「강사 수업 보고」(여러 개): 장소명 → 프로그램명 → 근무 일수
    if (lab === '장소명') f._pp = hwOne(cells[i + 1]);
    if (lab === '프로그램명' && hwOne(cells[i + 1])) (f.progs = f.progs || []).push({ name: hwOne(cells[i + 1]), place: f._pp || '', cnt: null });
    if (lab === '근무일수' && f.progs && f.progs.length) {
      const pr = f.progs[f.progs.length - 1],
        c = String(cells[i + 1] ?? '').match(/\d+/);
      if (pr.cnt == null && c) pr.cnt = +c[0];
    }
    if (lab === '지급구분') {
      if (!('kindSel' in f)) f.kindSel = cells[i + 1];
      i++;
      continue;
    } // □ 강사료 ☑ 자문료 …
    const k = HW_LABELS[lab];
    if (k === 'when' && !('when' in f)) {
      // 「일시 | 날짜 | 시간 | 장소 | 학교」처럼 일시가 여러 칸이면 장소 머리글 앞까지 모두, 이어지는 행은 (일시 칸들 + 장소 칸) 묶음
      let j = i + 1;
      const parts = [];
      while (j < cells.length && !hwIsLabel(cells[j]) && parts.length < 3) parts.push(cells[j++]);
      if (!(j < cells.length && HW_LABELS[hwNorm(cells[j])] === 'place')) {
        f.when = cells[i + 1];
        i++;
        continue;
      } // 장소 칸이 바로 안 나오면 예전처럼
      f.when = parts
        .map(x => x.trim())
        .filter(Boolean)
        .join(' ');
      f.place = cells[j + 1] ?? '';
      j += 2;
      const w = parts.length || 1;
      while (j + w < cells.length && !cells.slice(j, j + w + 1).some(hwIsLabel)) {
        const wl = cells
            .slice(j, j + w)
            .map(x => x.trim())
            .filter(Boolean)
            .join(' '),
          pl = cells[j + w];
        if (/\d/.test(wl)) {
          f.when += '\n' + wl;
          f.place += '\n' + pl;
        } // 「( 월) 일 ~」처럼 비어 있는 행은 건너뜀
        j += w + 1;
      }
      // 마지막 행에 장소 칸이 없으면(「날짜 | 시간」 뒤 바로 다음 머리글) 일시만 덧붙임
      if (j + w <= cells.length && !cells.slice(j, j + w).some(hwIsLabel) && (j + w === cells.length || hwIsLabel(cells[j + w]))) {
        const wl = cells
          .slice(j, j + w)
          .map(x => x.trim())
          .filter(Boolean)
          .join(' ');
        if (/\d/.test(wl)) {
          f.when += '\n' + wl;
          j += w;
        }
      }
      i = j - 1;
      continue;
    }
    if (k && !(k in f)) {
      f[k] = cells[i + 1];
      i++; // 같은 머리글이 뒤(이력사항)에 또 나와도 첫 번째 것만
      // 일시·장소가 표의 여러 행으로 이어지면(머리글 없는 「일시 칸, 장소 칸」) 다음 머리글이 나올 때까지 덧붙임
      if (k === 'place' && 'when' in f) {
        while (i + 2 < cells.length && !hwIsLabel(cells[i + 1]) && !hwIsLabel(cells[i + 2])) {
          if (hwNorm(cells[i + 1])) f.when += '\n' + cells[i + 1];
          if (hwNorm(cells[i + 2])) f.place += '\n' + cells[i + 2];
          i += 2;
        }
      }
    }
  }
  return f;
}
// 지급구분에서 체크한 항목: 「□ 강사료 ☑ 자문료」 → 자문료 (체크 없으면 '')
function hwKind(s) {
  const m = String(s ?? '').match(/[☑■▣✔✓√●◼☒◉✅]\s*([가-힣]+)/);
  return m ? m[1] : '';
}
// 「100.000원」처럼 점으로 천 단위를 쓴 숫자도 읽음
const hwNum = v => {
  const t = String(v ?? '').trim();
  return toNum(/^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t);
};
// 일시: 「10월 19일 13:50 ~ 16:40 / 10월 21일 12:50 ~ 15:40」, 「10/19, 10/21 13:50~16:40」, 「10월 19일, 21일」 등
function hwParseWhen(s) {
  const re =
    /(\d{1,2})\s*:\s*(\d{2})\s*[~\-–—∼]\s*(\d{1,2})\s*:\s*(\d{2})|(?:20\d\d\s*[.\-\/년]\s*)?(\d{1,2})\s*(?:월\s*\)?|[.\/])\s*(\d{1,2})\s*일?|(\d{1,2})\s*일/g;
  // 「(10월) 6, 13, 20일」처럼 쉼표로 이어 쓴 날짜 → 「6일, 13일, 20일」
  const t = String(s ?? '').replace(/(\d{1,2})((?:\s*,\s*\d{1,2})+)\s*일/g, (m, a, rest) =>
    [
      a,
      ...rest
        .split(',')
        .map(x => x.trim())
        .filter(Boolean)
    ]
      .map(d => d + '일')
      .join(', ')
  );
  const days = [];
  let curM = 0,
    lead = '',
    lastT = '',
    m;
  while ((m = re.exec(t))) {
    if (m[1] !== undefined) {
      const tm = `${m[1].padStart(2, '0')}:${m[2]}~${m[3].padStart(2, '0')}:${m[4]}`;
      let hit = false;
      for (let k = days.length - 1; k >= 0 && !days[k].time; k--) {
        days[k].time = tm;
        hit = true;
      } // 앞에 나온(시간 없는) 날짜들에 적용
      if (!hit) {
        if (days.length) days[days.length - 1].time += ', ' + tm;
        else lead = tm;
      }
      lastT = tm;
    } else if (m[5] !== undefined) {
      const mo = +m[5],
        d = +m[6];
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
        curM = mo;
        days.push({ m: mo, d, time: '' });
      }
    } else if (curM && +m[7] >= 1 && +m[7] <= 31) days.push({ m: curM, d: +m[7], time: '' });
  }
  days.forEach(x => {
    if (!x.time) x.time = lead || lastT;
  });
  const month = days.length ? days[days.length - 1].m : 0; // 여러 달에 걸치면 마지막 날짜의 달
  const mine = days.filter(x => x.m === month);
  const timeOf = {};
  mine.forEach(x => {
    if (x.time && !timeOf[x.d]) timeOf[x.d] = x.time;
  });
  return {
    month,
    timeOf,
    dates: [...new Set(mine.map(x => x.d))].sort((a, b) => a - b),
    time: [...new Set(mine.map(x => x.time).filter(Boolean))].join(', '),
    multiMonth: days.some(x => x.m !== month),
    nAll: new Set(days.map(x => x.m + '/' + x.d)).size,
    year: (t.match(/(20\d\d)\s*[년.\-\/]/) || [])[1] || ''
  };
}
// 산출근거: 「주강사 : 75,000원*4차시*2일 = 600,000원」 (일수가 없으면 1일)
function hwParseBasis(s) {
  const t = hwOne(s);
  const m = t.match(/([\d,.]*\d)\s*원\s*[*xX×]\s*(\d+(?:\.\d+)?)\s*(차시|시간|교시|회)?\s*(?:[*xX×]\s*(\d+)\s*(?:일|회|번)?)?/);
  if (!m) return null;
  const tot = t.match(/=\s*([\d,.]*\d)\s*원?/);
  return {
    unit: hwNum(m[1]),
    per: parseFloat(m[2]),
    perUnit: m[3] || '차시',
    days: m[4] ? +m[4] : 1,
    hasDays: !!m[4],
    total: tot ? hwNum(tot[1]) : 0
  };
}
// 은행명: 「( 국민 )은행」 → 국민은행, 「( 카카오뱅크 )은행」 → 카카오뱅크
const HW_BANK_ALIAS = {
  'KB': '국민은행',
  'KB국민': '국민은행',
  '국민': '국민은행',
  'NH': '농협',
  'NH농협': '농협',
  'IBK': '기업은행',
  'IBK기업': '기업은행',
  '기업': '기업은행',
  'SC': 'SC제일은행',
  'SC제일': 'SC제일은행',
  '제일': 'SC제일은행'
};
function hwBank(v) {
  const t = hwNorm(v),
    u = t.replace(/은행$/, '').toUpperCase();
  if (!t) return '';
  if (HW_BANK_ALIAS[u]) return HW_BANK_ALIAS[u];
  return /(은행|뱅크|금고|우체국|협|증권|저축)$/.test(t) ? t : t + '은행';
}
function hwParseAcct(s) {
  const t = hwOne(s);
  let bank = '',
    rest = t;
  const m = t.match(/\(\s*([^)]*?)\s*\)\s*(?:은행)?/);
  if (m && hwNorm(m[1])) {
    bank = hwBank(m[1]);
    rest = t.replace(m[0], ' ');
  } else {
    if (m) rest = t.replace(m[0], ' ');
    const b = rest.match(/[가-힣A-Za-z]+(?:은행|뱅크|금고|우체국|농협|수협|신협|증권)/);
    if (b) {
      bank = hwBank(b[0]);
      rest = rest.replace(b[0], ' ');
    }
  }
  const a = rest.match(/\d[\d\- ]{5,}\d/);
  return { bank, acct: a ? a[0].replace(/\s+/g, '') : '' };
}
// 산출근거 여러 줄: 「주강사 40,000원 * 2시간 * 9일 = 720,000원 / 보조강사 20,000원 * 2시간 * 7일 = 280,000원」
function hwBasisLines(s) {
  const t = hwOne(s),
    out = [];
  const re =
    /(주\s*강사|보조\s*강사)?\s*[:：]?\s*([\d,.]*\d)\s*원\s*[*xX×]\s*(\d+(?:\.\d+)?)\s*(차시|시간|교시|회)?\s*(?:[*xX×]\s*(\d+)\s*(?:일|회|번)?)?\s*(?:=\s*([\d,.]*\d)\s*원?)?/g;
  let m;
  while ((m = re.exec(t)))
    out.push({
      role: m[1] ? (/보조/.test(m[1]) ? '보조강사' : '주강사') : '',
      unit: hwNum(m[2]),
      per: parseFloat(m[3]),
      perUnit: m[4] || '차시',
      days: m[5] ? +m[5] : 1,
      hasDays: !!m[5],
      total: m[6] ? hwNum(m[6]) : 0
    });
  return out;
}
// 이름·소속의 띄어쓰기: 「홍 길 동」 → 홍길동, 「프 리 랜 서」 → 프리랜서
const hwName = v => {
  const t = hwOne(v);
  return /^[가-힣\s]+$/.test(t) ? t.replace(/\s+/g, '') : t;
};
const hwSpaced = v => {
  const t = hwOne(v);
  return /^(\S\s)+\S$/.test(t) ? t.replace(/\s+/g, '') : t;
};
const HW_WD = '일월화수목금토';
// 한 신청서를 「구분 × 프로그램」으로 나눔 → 월별 출강 내역에서 프로그램마다 주강사·보조강사를 짝지음
function hwSegs(f, W, lines, role, place, program, y, mo, notes) {
  const roles = [...new Set(lines.map(l => l.role).filter(Boolean))];
  const multi = roles.length > 1;
  const progs = (f.progs || [])
    .filter(p => p.name && !/기입/.test(p.name))
    .map(p => {
      const w = p.name.match(/[(（]\s*([일월화수목금토])(?=[\s\d)~,-])/);
      return { ...p, wd: w ? HW_WD.indexOf(w[1]) : -1 };
    });
  if (!multi && progs.length < 2) return null; // 한 구분·한 프로그램이면 나누지 않음
  // 구분별 일자: 내용의 「주강사 업무: 1, 2, 8일」 / 하나면 일시 전체
  const roleDates = {};
  if (multi) {
    const raw = String(f.content ?? '');
    for (const r of roles) {
      const m = raw.match(
        new RegExp((r === '주강사' ? '주' : '보조') + '\\s*강사\\s*업무\\s*[:：]?([\\s\\S]*?)(?=(?:주|보조)\\s*강사\\s*업무|세부|$)')
      );
      const ds = m ? [...m[1].replace(/\([^)]*\)/g, ' ').matchAll(/(\d{1,2})(?=\s*(?:,|일|$))/g)].map(x => +x[1]).filter(d => d >= 1 && d <= 31) : [];
      if (!ds.length) {
        notes.push(`내용에서 ${r} 일자를 읽지 못함`);
        return null;
      }
      roleDates[r] = [...new Set(ds)].sort((a, b) => a - b);
    }
  } else roleDates[roles[0] || role] = W.dates;
  const segs = [];
  for (const r of Object.keys(roleDates)) {
    const L = lines.find(l => l.role === r) || lines[0];
    const byProg = new Map();
    roleDates[r].forEach(d => {
      const wd = new Date(y, mo - 1, d).getDay();
      const pg = progs.find(p => p.wd === wd) || (progs.length === 1 ? progs[0] : null);
      const k = pg ? pg.name : '';
      if (!byProg.has(k)) byProg.set(k, { pg, ds: [] });
      byProg.get(k).ds.push(d);
    });
    byProg.forEach(({ pg, ds }) => {
      const n = ds.length,
        t = [...new Set(ds.map(d => W.timeOf[d]).filter(Boolean))].join(', ');
      segs.push({
        role: r,
        program: pg ? pg.name : program,
        place: (pg && pg.place) || place,
        dates: ds,
        time: t,
        unit: L.unit,
        per: L.per,
        cha: L.per * n,
        amt: Math.round(L.unit * L.per * n)
      });
      if (pg && pg.cnt && pg.cnt !== n) notes.push(`${pg.name}: 수업 보고 ${pg.cnt}회 ≠ ${r} 일자 ${n}일`);
    });
  }
  return segs;
}
function hwpToApp(f, fname) {
  const name = hwName(f.name),
    jumin = jkey(f.jumin),
    org = hwSpaced(f.org),
    place = hwOne(f.place) || org;
  const W = hwParseWhen(f.when),
    B = hwParseBasis(f.basis),
    A = hwParseAcct(f.acct);
  let content = hwOne(f.content);
  const kind = hwKind(f.kindSel),
    fee = !!kind && kind !== '강사료'; // 강사료가 아닌 항목(자문료 등)은 기타소득세만 — 지급·증빙 탭에만
  const BL = hwBasisLines(f.basis),
    roleSet = [...new Set(BL.map(l => l.role).filter(Boolean))];
  const multiRole = !fee && roleSet.length > 1; // 한 신청서에 주강사·보조강사가 함께
  const role = fee
    ? kind
    : multiRole
      ? '주강사·보조강사'
      : /보조\s*강사/.test(hwOne(f.basis))
        ? '보조강사'
        : /주\s*강사/.test(hwOne(f.basis))
          ? '주강사'
          : /보조\s*강사/.test(content)
            ? '보조강사'
            : '주강사';
  // 프로그램: 「2026년 디지털새싹 뉴턴 [컬러풀 코딩 메이킹] 주강사 활동」 → 뉴턴 [컬러풀 코딩 메이킹]
  const body = content.replace(/\s*[(（]?\s*(주\s*강사|보조\s*강사)\s*[)）]?\s*(활동)?\s*$/, '');
  const pm = fee ? null : body.match(/\S+\s*\[[^\]]*\]?/);
  let program = pm
    ? pm[0]
    : body
        .replace(/(주|보조)\s*강사\s*/g, '')
        .replace(/^\s*20\d\d\s*년\s*/, '')
        .replace(/\s+/g, ' ')
        .trim();
  const pn = hwOne(f.progName); // 늘봄 양식: 「강사 수업 보고」의 프로그램명 칸
  if (pn && !/기입/.test(pn) && !fee) program = pn;
  if (pm) {
    if (!/\]$/.test(program)) program += ']';
    if (pm.index > 0) content = content.slice(0, pm.index).trim() + '\n' + content.slice(pm.index); // 신청서(증빙)에서는 사업명 다음 줄에 프로그램
  }
  const amt = hwNum((String(f.amt ?? '').match(/[\d,.]*\d/) || [''])[0]) || (B ? B.total || Math.round(B.unit * B.per * B.days) : 0);
  const now = new Date();
  const y = +(W.year || (content.match(/(20\d\d)\s*년/) || [])[1] || now.getFullYear());
  const mo = W.month || (aisw.ym ? aiswYM().m : now.getMonth() + 1);
  const calc = multiRole ? BL.reduce((s, l) => s + Math.round(l.unit * l.per * l.days), 0) : B ? Math.round(B.unit * B.per * B.days) : amt;
  const bDays = multiRole ? BL.reduce((s, l) => s + l.days, 0) : B ? B.days : 0,
    bTotal = multiRole ? BL.reduce((s, l) => s + (l.total || 0), 0) : B ? B.total : 0;
  const notes = [];
  if (jumin.length !== 13) notes.push('개인식별번호 13자리 아님');
  if (!W.dates.length) notes.push('일시를 읽지 못함');
  if (W.multiMonth && !fee) notes.push(`일시에 여러 달이 섞여 있음 — 마지막 날짜의 달(${W.month}월)로 넣음`);
  if (!amt) notes.push('금액 없음');
  if (!B) notes.push('산출근거를 읽지 못함');
  else {
    if (calc !== amt) notes.push(`산출근거 계산 ${fmtN(calc)}원 ≠ 금액 ${fmtN(amt)}원`);
    else if (bTotal && bTotal !== amt) notes.push(`산출근거에 적힌 합계 ${fmtN(bTotal)}원 ≠ 금액 ${fmtN(amt)}원`);
    if (fee) {
      // 자문료는 여러 달에 걸쳐도 날짜 수 전체로 비교 (「5회」처럼 일수 대신 횟수만 쓴 경우도)
      const cnt = B.hasDays ? B.days : B.perUnit === '회' ? B.per : 0;
      if (cnt && W.nAll && cnt !== W.nAll) notes.push(`일시 ${W.nAll}일 ≠ 산출근거 ${cnt}${B.hasDays ? '일' : '회'}`);
    } else if (W.dates.length && bDays !== W.dates.length) notes.push(`일시 ${W.dates.length}일 ≠ 산출근거 ${bDays}일`);
  }
  if (/예시/.test([f.when, f.place, f.content, f.basis].join(' '))) notes.push('양식의 (예시) 문구가 남아 있음');
  if (!A.bank) notes.push('은행명 없음');
  if (!A.acct) notes.push('계좌번호 없음');
  if (!hwOne(f.addr)) notes.push('주소 없음');
  const per = B ? B.per : 1,
    nd = B ? B.days : W.dates.length || 1;
  const basisOk = B && calc === amt && (!bTotal || bTotal === amt); // 계산이 안 맞으면 신청서에 적힌 그대로 보여 줌
  const bLine = (r, l, t) => `${r} : ${fmtN(l.unit)}원*${appFmtNum(l.per)}${l.perUnit}${l.hasDays ? `*${l.days}일` : ''} = ${fmtN(t)}원`;
  const basisText = fee
    ? hwOne(f.basis)
    : !basisOk
      ? hwOne(f.basis)
      : multiRole
        ? BL.map(l => bLine(l.role, l, Math.round(l.unit * l.per * l.days))).join('\n')
        : bLine(role, B, amt);
  const segs = fee ? null : hwSegs(f, W, BL.length ? BL : B ? [{ ...B, role }] : [], role, place, program, y, mo, notes);
  if (segs && segs.reduce((s, x) => s + x.amt, 0) !== amt)
    notes.push(`프로그램별 합계 ${fmtN(segs.reduce((s, x) => s + x.amt, 0))}원 ≠ 금액 ${fmtN(amt)}원`);
  const ym = `${y}-${pad2(mo)}`;
  return {
    biz,
    id: [biz, name, role, hwNorm(place), program.replace(/[\s\[\]]/g, ''), ym, W.dates.join(','), W.time, amt].join('|'),
    fname,
    name,
    jumin,
    org,
    tel: hwOne(f.tel).replace(/\s*-\s*/g, '-'),
    addr: hwOne(f.addr),
    when: hwOne(f.when),
    place,
    content,
    program,
    role,
    whenRaw: String(f.when ?? '').trim(),
    placeRaw: String(f.place ?? '').trim(),
    unit: B ? B.unit : Math.round(amt / (nd || 1)),
    per,
    days: nd,
    cha: multiRole ? BL.reduce((s, l) => s + l.per * l.days, 0) : per * nd,
    amt,
    calc,
    basisText,
    segs,
    bank: A.bank,
    acct: A.acct,
    ym,
    dates: W.dates,
    time: W.time,
    notes,
    fee,
    kind
  };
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

/* --- 사람 묶기: 주민번호가 같으면 같은 사람, 이름이 같고 주민번호가 다르면 동명이인 --- */
function aiswPersons(apps) {
  const valid = new Map(); // 이름 → 올바른(13자리) 주민번호들
  apps.forEach(a => {
    if (a.jumin.length === 13) {
      if (!valid.has(a.name)) valid.set(a.name, new Set());
      valid.get(a.name).add(a.jumin);
    }
  });
  const byJ = new Map(),
    byN = new Map(),
    list = [];
  const mk = (a, j) => {
    const p = { name: a.name, jumin: j, tel: '', bank: '', acct: '', addr: '', apps: [], notes: new Set() };
    list.push(p);
    return p;
  };
  apps.forEach(a => {
    let p;
    const vs = valid.get(a.name);
    const j = a.jumin.length === 13 ? a.jumin : vs && vs.size === 1 ? [...vs][0] : ''; // 주민번호를 잘못 적은 신청서는 같은 이름의 올바른 번호에 붙임
    if (j) {
      p = byJ.get(j);
      if (!p) {
        p = mk(a, j);
        byJ.set(j, p);
      }
    } else {
      const k = a.name + '|' + a.jumin;
      p = byN.get(k);
      if (!p) {
        p = mk(a, a.jumin);
        byN.set(k, p);
      }
    }
    if (j && j !== a.jumin) p.notes.add('개인식별번호가 신청서마다 다름');
    if (a.name !== p.name) p.notes.add('이름 표기가 신청서마다 다름');
    if (a.acct && p.acct && a.acct !== p.acct) p.notes.add('계좌번호가 신청서마다 다름');
    ['tel', 'bank', 'acct', 'addr'].forEach(k => {
      if (!p[k] && a[k]) p[k] = a[k];
    });
    p.apps.push(a);
  });
  const g = new Map();
  list.forEach(p => {
    if (!g.has(p.name)) g.set(p.name, []);
    g.get(p.name).push(p);
  });
  g.forEach((arr, n) => {
    if (arr.length === 1) arr[0].key = n;
    else
      arr.forEach((p, i) => {
        p.key = n + MARK.repeat(i + 1);
      });
  });
  list.forEach(p => {
    p.tot = p.apps.reduce((s, a) => s + a.amt, 0);
    p.apps.sort((a, b) => (a.dates[0] || 0) - (b.dates[0] || 0) || a.program.localeCompare(b.program, 'ko'));
  });
  return list.sort((a, b) => dn(a.key).localeCompare(dn(b.key), 'ko') || a.key.length - b.key.length);
}

/* --- 신청서 자료 → 기존과 같은 모양의 엑셀(메모리): 「강사 정보」「월별 수업 일수」 --- */
function buildAiswWb() {
  const all = curApps(),
    apps = all.filter(a => !a.fee),
    feeApps = all.filter(a => a.fee);
  const people = aiswPersons(apps),
    pOf = new Map();
  const feePeople = feePeopleNow(); // 자문료는 자문료 탭(등록·일괄등록·신청서(증빙)·인력 등록)에서만
  people.forEach(p => p.apps.forEach(a => pOf.set(a, p)));
  const info = [
    ['연번', '강사명', '연락처', '주민번호', '은행명', '계좌번호', '청구액', '취득신고', '검증', '수업일', '수업일수', '서류제출', '주소']
  ];
  let sum = 0;
  people.forEach((p, i) => {
    const ds = [...new Set(p.apps.flatMap(a => a.dates))].sort((a, b) => a - b);
    const bad = p.notes.size || p.apps.some(a => a.notes.length);
    sum += p.tot;
    info.push([
      String(i + 1),
      p.key,
      p.tel,
      p.jumin,
      p.bank,
      p.acct,
      fmtN(p.tot),
      fmtN(p.tot),
      bad ? '확인' : '정상',
      ds.join(','),
      String(ds.length),
      '',
      p.addr
    ]);
  });
  info.push(['합계', '', '', '', '', '', fmtN(sum), fmtN(sum)]);

  // 같은 학교·프로그램·일자의 주강사와 보조강사를 한 줄로
  const days = [['연번', '주강사', '학교명', '프로그램', '일자', '시간', '금액', '차수', '총액', '보조강사', '일자', '시간', '금액', '차수', '총액']];
  const units = apps.flatMap(a => (a.segs && a.segs.length ? a.segs.map((s, k) => ({ ...s, name: a.name, id: a.id + '#' + k, _app: a })) : [a]));
  const sorted = [...units].sort(
    (a, b) =>
      a.place.localeCompare(b.place, 'ko') ||
      a.program.localeCompare(b.program, 'ko') ||
      (a.dates[0] || 0) - (b.dates[0] || 0) ||
      a.name.localeCompare(b.name, 'ko')
  );
  const groups = new Map();
  sorted.forEach(a => {
    const k = [hwNorm(a.place), a.program.replace(/[\s\[\]]/g, ''), a.dates.join(',')].join('|');
    if (!groups.has(k)) groups.set(k, { M: [], S: [] });
    groups.get(k)[a.role === '보조강사' ? 'S' : 'M'].push(a);
  });
  let cha = 0,
    tot = 0,
    sCha = 0,
    sTot = 0,
    n = 0;
  const noOf = new Map();
  const part = a => (a ? [pOf.get(a._app || a).key, a.dates.join(','), a.time, fmtN(a.unit), appFmtNum(a.cha), fmtN(a.amt)] : null);
  groups.forEach(g => {
    for (let i = 0; i < Math.max(g.M.length, g.S.length); i++) {
      const M = g.M[i],
        S = g.S[i],
        any = M || S,
        pm = part(M),
        ps = part(S);
      n++;
      if (M) {
        cha += M.cha;
        tot += M.amt;
        noOf.set(M.id, n);
        if (M._app && !noOf.has(M._app.id)) noOf.set(M._app.id, n);
      }
      if (S) {
        sCha += S.cha;
        sTot += S.amt;
        noOf.set(S.id, n);
        if (S._app && !noOf.has(S._app.id)) noOf.set(S._app.id, n);
      }
      days.push([
        String(n),
        pm ? pm[0] : '-',
        any.place,
        any.program,
        ...(pm ? pm.slice(1) : ['', '', '', '', '']),
        ...(ps || ['', '', '', '', '', ''])
      ]);
    }
  });
  const anySub = units.some(a => a.role === '보조강사');
  days.push(['합계', '', '', '', '', '', '', appFmtNum(cha), fmtN(tot), '', '', '', '', anySub ? appFmtNum(sCha) : '', anySub ? fmtN(sTot) : '']);

  const w = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet(info), '강사 정보');
  XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet(days), '월별 수업 일수');
  // 신청서 → 「월별 수업 일수」 시트의 행 번호 (체크 해제 연동용)
  const rowOf = new Map(),
    dr = XLSX.utils.sheet_to_json(w.Sheets['월별 수업 일수'], { header: 1, raw: false, defval: '' });
  const idxOfNo = new Map(dr.map((r, i) => [String(r[0]).trim(), i]));
  noOf.forEach((no, id) => rowOf.set(id, idxOfNo.get(String(no))));
  return { w, sig: 'aisw' + JSON.stringify([info, days]), people, feePeople, rowOf, n: all.length, nFee: feeApps.length };
}
function applyAisw() {
  const { y, m } = aiswYM();
  const b = buildAiswWb();
  wb = b.w;
  srcHwp = true;
  srcInternal = false;
  aiswBuilt = b;
  clearAutoFname();
  if (b.sig !== lastSig) {
    excluded = new Set();
    linkedOff = new Set();
    forcedOn = new Set();
    noteMemo = {};
    lastSig = b.sig;
  }
  loadedFname = `${y}년 ${m}월 ${biz === 'aisw' ? '디지털새싹' : '초등돌봄·교육'} 강사료.xlsx`;
  singleText = `지급신청서 자료 (${y}년 ${m}월 · 신청서 ${b.n}건 · 강사 ${b.people.length}명${b.nFee ? ` · 자문료 ${b.feePeople.length}명(자문료 탭)` : ''}) — 적용 중`;
  $('sheet').innerHTML = wb.SheetNames.map(s => `<option>${s}</option>`).join('');
  defaultTitles();
  if (payInit) {
    $('payYear').value = y;
    $('payMonth').value = m;
  }
  if (regInit) {
    $('regYear').value = y;
    $('regMonth').value = m;
  }
  if (appInit) {
    $('appYear').value = y;
    $('appMonth').value = m;
    loadAppFields();
  }
}
function dropAiswWb() {
  if (!srcHwp) return;
  wb = null;
  srcHwp = false;
  aiswBuilt = null;
  lastSig = '';
  singleText = '';
  loadedFname = '';
  $('sheet').innerHTML = '';
  excluded = new Set();
  linkedOff = new Set();
  forcedOn = new Set();
  noteMemo = {};
}
// 신청서 자료가 바뀌었을 때: 이 달 신청서가 있으면 표를 다시 만들고, 없으면 비움
function refreshAisw() {
  if (curApps().length) {
    if (srcHwp || !wb) applyAisw();
  } else dropAiswWb();
}
// 다른 탭으로 갈 때: 신청서 자료를 쓰는 중이거나 불러온 엑셀이 없으면 신청서 자료로 작업
function hwpUsable() {
  return curApps().some(a => biz === 'aisw' || !a.fee);
} // 강사료 표로 만들 신청서가 있는지 (초등돌봄·교육은 자문료만 있으면 아님)
function maybeApplyAisw() {
  if (aiswLoaded && (srcHwp || !wb) && hwpUsable()) applyAisw();
}

/* --- 대량청구 신청서(증빙): 신청서 1건당 1줄 (이름순), 체크 해제한 사람·수업은 제외 --- */
function buildAppRowsAisw() {
  const info = captureInfoRows();
  if (!info || !aiswBuilt) return null;
  const iN = info.cols.indexOf('강사명');
  const on = new Set((info.raw || []).map(r => String(r[iN] ?? '').trim()));
  const sn = pickSheet('days');
  const rowOn = a => {
    const key = 'days|' + sn + '|' + aiswBuilt.rowOf.get(a.id);
    return !excluded.has(key) || linkedOff.has(key);
  };
  const rows = [],
    issues = [];
  aiswBuilt.people.forEach(p => {
    if (!on.has(p.key)) return;
    p.apps.forEach(a => {
      if (!rowOn(a) || !(a.amt > 0)) return;
      const notes = [...a.notes, ...p.notes];
      rows.push({
        no: rows.length + 1,
        name: p.key,
        org: a.org || a.place,
        jumin: p.jumin,
        tel: a.tel || p.tel,
        addr: fmtAddr(a.addr || p.addr),
        content: a.content,
        basis: a.basisText,
        bank: a.bank || p.bank,
        acct: a.acct || p.acct,
        holder: dn(p.key),
        amt: a.amt,
        segSum: a.calc,
        notes,
        fixedOrg: true,
        src: a
      });
      if (notes.length) issues.push(`${p.name}: ${notes.join(', ')}`);
    });
  });
  return { rows, issues };
}
// 자문료 신청서(증빙): 등록한 자문료 신청서 1건당 1줄
function buildAppFeeRows() {
  const rows = [],
    issues = [];
  feePeopleNow().forEach(p =>
    p.apps.forEach(a => {
      if (!(a.amt > 0)) return;
      const notes = [...a.notes, ...p.notes];
      rows.push({
        no: rows.length + 1,
        name: p.key,
        org: a.org || a.place,
        jumin: p.jumin,
        tel: a.tel || p.tel,
        addr: fmtAddr(a.addr || p.addr),
        content: a.content,
        basis: a.basisText,
        bank: a.bank || p.bank,
        acct: a.acct || p.acct,
        holder: dn(p.key),
        amt: a.amt,
        segSum: a.calc,
        notes,
        fixedOrg: true,
        src: a
      });
      if (notes.length) issues.push(`${p.name}(${a.kind}): ${notes.join(', ')}`);
    })
  );
  return { rows, issues };
}
