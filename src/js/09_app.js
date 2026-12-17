/* ---------- 인건비 지급 신청서 (보내주신 양식에서 예시 개인정보를 지운 것) ---------- */
const APP_TPL_B64 = '@@asset:assets/app_template.xlsx@@';
const APP_DEF = {
  title: '(2차년도)앵커 늘봄학교 고도화 방과후강사 인건비 지급 신청서',
  fmt: '{월}월 집합형 돌봄({구분})',
  org: '프리랜서',
  boss: '사업책임자 : 전수진 (인 또는 서명)'
};
let appOrgMemo = lsJson('appOrgByName');
let appInit = false;
function appDefaults() {
  if (appInit) return;
  appInit = true;
  const d = new Date(),
    pad = n => String(n).padStart(2, '0'),
    t = titles.info || '';
  const my = t.match(/(20\d\d)\s*년/),
    mm = t.match(/(\d{1,2})\s*월/);
  $('appYear').value = my ? my[1] : String(d.getFullYear());
  $('appMonth').value = mm ? mm[1] : String(d.getMonth() === 0 ? 12 : d.getMonth());
  $('appDate').value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  loadAppFields();
}
let appPart = 'lec'; // 지급 구분(모든 화면 공통): lec = 강사료, fee = 자문료(지급신청서의 지급구분 ☑ 가 강사료가 아닌 것)
const isFee = () => appPart === 'fee';
const bizName = () => (biz === 'aisw' ? 'AISW교육센터' : '초등돌봄·교육');
const FEE_MODES = ['stat', 'hwp', 'pay', 'app', 'reg']; // 자문료에서 쓰는 화면
const kindApps = () => curApps().filter(a => !!a.fee === isFee());
function feePeopleNow() {
  const P = aiswPersons(curApps().filter(a => a.fee));
  P.forEach(p => {
    p.kind = [...new Set(p.apps.map(a => a.kind))].join('·');
  });
  return P;
}
const appTitleKey = () => bk(appPart === 'fee' ? 'appFeeTitle' : 'appTitle');
function appTitleDef() {
  if (appPart !== 'fee') return appDef().title;
  return biz === 'aisw' ? `${aiswYM().y}년 디지털새싹 자문료 지급 신청서` : '(2차년도)앵커 늘봄학교 고도화 자문료 지급 신청서'; // 사업명 「앵커 늘봄학교 고도화」는 고유명사
}
// 예전 기본 제목이 그대로 기억돼 있으면 지금 기본 제목으로 (직접 고친 제목은 그대로)
const APP_OLD_TITLES = {
  lec: ['(2차년도)앵커 초등돌봄·교육 고도화 방과후강사 인건비 지급 신청서'],
  fee: ['(2차년도)앵커 초등돌봄·교육 고도화 자문료 지급 신청서']
};
function appTitleGet() {
  const v = lsGet(appTitleKey(), appTitleDef());
  return !v || APP_OLD_TITLES[appPart].includes(v.trim()) ? appTitleDef() : v;
}
function loadAppFields() {
  const D = appDef();
  $('appTitle').value = appTitleGet();
  $('appFmt').value = lsGet(bk('appFmt'), D.fmt) || D.fmt;
  $('appOrg').value = lsGet(bk('appOrg'), D.org);
  $('appBoss').value = lsGet(bk('appBoss'), D.boss) || D.boss;
}
['appTitle', 'appFmt', 'appOrg', 'appBoss', 'appYear', 'appMonth', 'appDate'].forEach(id =>
  $(id).addEventListener('input', () => {
    if (id === 'appTitle') lsSet(appTitleKey(), $(id).value);
    else if (['appFmt', 'appOrg', 'appBoss'].includes(id)) lsSet(bk(id), $(id).value);
    render();
  })
);
$('appMask').checked = false;
$('appMask').addEventListener('change', render);
function setAppPart(v) {
  appPart = v === 'fee' ? 'fee' : 'lec';
  lsSet('payKind', appPart);
  const fee = isFee();
  document.querySelectorAll('#appPartSel label').forEach(l => {
    const r = l.querySelector('input');
    r.checked = r.value === appPart;
    l.classList.toggle('on', r.checked);
  });
  // 자문료에는 수업·보험 자료가 없으므로 해당 메뉴를 숨김
  document.querySelectorAll('#modes label').forEach(l => {
    l.hidden = l.classList.contains('subm') || (fee && !FEE_MODES.includes(l.querySelector('input').value));
  });
  document.querySelectorAll('#modes .navg').forEach(g => {
    let e = g.nextElementSibling,
      any = false;
    while (e && !e.classList.contains('navg')) {
      any = any || !e.hidden;
      e = e.nextElementSibling;
    }
    g.hidden = !any;
  });
  $('appTitle').value = appTitleGet();
  ['regUseInfo', 'regUseLec'].forEach(id => {
    $(id).closest('label').hidden = fee;
  });
  $('regUseFee').closest('label').hidden = !fee;
  if (fee && !FEE_MODES.includes(mode)) setMode('hwp');
  else setMode(mode);
}
function updKindCounts() {
  // 탭에 이 달 등록 건수 표시
  const A = curApps(),
    n = { lec: A.filter(a => !a.fee).length, fee: A.filter(a => a.fee).length };
  document.querySelectorAll('#appPartSel label').forEach(l => {
    const v = l.querySelector('input').value;
    l.lastChild.textContent = (v === 'fee' ? '자문료' : '강사료') + (n[v] ? ` ${n[v]}건` : '');
  });
}
document.querySelectorAll('#appPartSel input').forEach(r =>
  r.addEventListener('change', () => {
    setAppPart(r.value);
    render();
  })
);

// 월별 수업 일수 → 이름별 산출근거 조각 {단가, 일일차수, 일수, 구분} (체크 해제한 수업 제외)
function appSegments() {
  const seg = new Map();
  if (!wb) return seg;
  wb.SheetNames.forEach(sn => {
    const rows = sheetRows(sn),
      hi = findDaysHeader(rows);
    if (hi < 0) return;
    const head = T(rows[hi]);
    const iTot1 = head.findIndex(c => c.startsWith('총액'));
    const mainEnd = iTot1 >= 0 ? iTot1 : 8;
    const iSub = head.findIndex((c, k) => k > mainEnd && c === '보조강사');
    const subEnd = iSub > 0 ? head.findIndex((c, k) => k > iSub && c.startsWith('총액')) : -1;
    const findIn = (name, a, b) => {
      for (let k = a; k <= b; k++) if (head[k] === name) return k;
      return -1;
    };
    const iNm = mainNameIdx(head);
    const parts = [
      {
        label: iNm >= 0 && head[iNm] ? head[iNm] : '주강사',
        iN: iNm,
        iA: findIn('금액', 0, mainEnd),
        iC: findIn('차수', 0, mainEnd),
        iD: findIn('일자', 0, mainEnd),
        iT: mainEnd
      }
    ];
    if (iSub > 0 && subEnd > iSub)
      parts.push({
        label: '보조강사',
        iN: iSub,
        iA: findIn('금액', iSub, subEnd),
        iC: findIn('차수', iSub, subEnd),
        iD: findIn('일자', iSub, subEnd),
        iT: subEnd
      });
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
        const amt = pt.iA >= 0 ? toNum(r[pt.iA]) : 0,
          cha = pt.iC >= 0 ? toNum(r[pt.iC]) : 0;
        const days = pt.iD >= 0 ? dateList(r[pt.iD]).length : 0;
        if (!amt || !cha) return;
        const per = days ? cha / days : cha,
          dd = days || 1;
        if (!seg.has(nm)) seg.set(nm, []);
        seg.get(nm).push({ amt, per, days: dd, label: pt.label });
      });
    }
  });
  return seg;
}
// 주소 정리: 1줄 = 도로명(지번) 주소, 2줄 = 「,」 뒤의 건물명·동·호수
// 쉼표가 없으면 「○○로/길 번호」 뒤에 건물·동·호가 이어질 때 그 자리에서 나눔
function fmtAddr(a) {
  let t = String(a ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t) return '';
  let l1 = t,
    l2 = '';
  const ci = t.indexOf(',');
  if (ci >= 0) {
    l1 = t.slice(0, ci);
    l2 = t.slice(ci + 1);
  } else {
    const m = t.match(
      /^(.*(?:로|길)\s*\d+(?:-\d+)?)\s+(.*(?:동|호|층|아파트|빌라?|타워|맨션|오피스텔|하우스|빌딩|파크|캐슬|자이|푸르지오|힐스테이트|아이파크).*)$/
    );
    if (m) {
      l1 = m[1];
      l2 = m[2];
    }
  }
  l1 = l1.trim().replace(/(로|길)(\d+(?:-\d+)?)$/, '$1 $2');
  l2 = l2
    .replace(/^[\s,]+/, '')
    .replace(/[\s,]+$/, '')
    .replace(/\s*,\s*/g, ', ')
    .replace(/([가-힣A-Za-z)])(\d+\s*동)/g, '$1 $2')
    .replace(/(\d+)\s*동\s*(\d+)\s*호/g, '$1동 $2호')
    .replace(/\s+/g, ' ')
    .trim();
  return l2 ? `${l1},\n${l2}` : l1;
}
const appFmtNum = n => (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100));
function buildAppRows() {
  if (isFee()) return buildAppFeeRows();
  if (srcHwp) return buildAppRowsAisw(); // 한글 신청서 자료: 신청서 1건당 1줄
  const info = captureInfoRows();
  if (!info) return null;
  const cols = info.cols,
    raw = info.raw || [];
  const fi = re => cols.findIndex(c => re.test(c));
  const iN = fi(/^강사명$/),
    iT = fi(/연락처|전화|핸드폰|휴대/),
    iJ = fi(/주민/),
    iB = fi(/은행/),
    iA = fi(/계좌/),
    iC = fi(/^청구액/),
    iH = fi(/예금주/);
  // 주소: 강사 정보 시트의 주소 열 → 없으면 자료 입력 명부
  const addrBy = new Map();
  const sn = pickSheet('info');
  if (sn) {
    const rows = sheetRows(sn),
      hi = findInfoHeader(rows),
      t = T(rows[hi] || []);
    const kN = t.indexOf('강사명'),
      kAd = t.findIndex(c => /주소/.test(c));
    if (kN >= 0 && kAd >= 0)
      rows.slice(hi + 1).forEach(r => {
        const n = exactName(r[kN]),
          a = exactName(r[kAd]);
        if (n && a) addrBy.set(n, a);
      });
  }
  const rosterAddr = (name, jumin) => {
    const c = (work.roster || []).filter(r => exactName(r.name) === dn(name).trim() && exactName(r.addr));
    if (!c.length) return '';
    const j = c.find(r => jkey(r.jumin) && jkey(r.jumin) === jumin);
    return exactName((j || c[0]).addr);
  };
  // 명부의 소속: 지금 수기 기안 명부(같은 이름, 주민번호가 맞는 사람 우선) → 없으면 전체 명부(수기 기안들)에서 이름이 같은 사람이 하나일 때
  const rosterOrg = (name, jumin) => {
    const nm0 = dn(name).trim(),
      c = (work.roster || []).filter(r => exactName(r.name) === nm0 && exactName(r.org));
    if (c.length) {
      const j = c.find(r => jkey(r.jumin) && jkey(r.jumin) === jumin);
      return exactName((j || c[0]).org);
    }
    try {
      const A = rosAll().filter(p => p.name === nm0 && p.best.org),
        J = A.filter(p => jumin && p.key === 'j' + jumin);
      return (J[0] || (A.length === 1 ? A[0] : null))?.best.org || '';
    } catch (e) {
      return '';
    }
  };
  const seg = appSegments(),
    xgRows = info.xgRows || [],
    xgLes = xgLessonsFor(raw.filter((r, i) => xgRows[i]).map(r => String(r[iN] ?? '').trim())); // 다른 기안과 한 달 합산하는 강사의 그 기안 수업(22b)
  const xgSegs = name =>
    (xgLes.get(name) || [])
      .filter(l => l.unit && l.hrs)
      .map(l => {
        const nd = dateList(l.dates).length || 1;
        return { amt: l.unit, per: l.hrs / nd, days: nd, label: l.role === '보조강사' ? '보조강사' : '주강사' };
      });
  const month = $('appMonth').value.trim(),
    fmt = $('appFmt').value || APP_DEF.fmt,
    org = $('appOrg').value.trim();
  const issues = [];
  const rows = raw
    .map((r, idx) => {
      const name = String(r[iN] ?? '').trim();
      let jumin = String(iJ >= 0 ? r[iJ] : '').replace(/[^\d]/g, '');
      if (jumin && jumin.length < 13) jumin = jumin.padStart(13, '0');
      const amt = toNum(iC >= 0 ? r[iC] : 0);
      const notes = [];
      // 산출근거: 같은 단가·차수끼리 일수를 합침
      const g = new Map(),
        labels = new Set();
      [...(seg.get(name) || []), ...xgSegs(name)].forEach(x => {
        labels.add(x.label);
        const k = x.amt + '|' + x.per;
        const o = g.get(k) || { amt: x.amt, per: x.per, days: 0 };
        o.days += x.days;
        g.set(k, o);
      });
      const parts = [...g.values()].sort((a, b) => b.amt - a.amt || b.per - a.per);
      const basis = parts.map(o => `${o.amt.toLocaleString('ko-KR')}원*${appFmtNum(o.per)}시간*${o.days}일`).join('+\n'); // 여러 가지면 줄마다 하나씩
      const segSum = parts.reduce((a, o) => a + Math.round(o.amt * o.per * o.days), 0);
      if (!parts.length) notes.push('월별 수업 일수에서 수업을 찾지 못함');
      else if (segSum !== amt) notes.push(`산출근거 합계 ${segSum.toLocaleString('ko-KR')}원 ≠ 지급금액`);
      const kind = [...labels].sort((a, b) => (a === '보조강사') - (b === '보조강사')).join('·') || '주강사';
      // 주강사·보조강사 둘 다면 「(구분)」을 2번째 줄로
      let content = fmt.replace(/\{월\}/g, month).replace(/\{구분\}/g, kind);
      if (labels.size > 1) content = content.replace(/\s*\(/, '\n(');
      const addr = fmtAddr(addrBy.get(name) || rosterAddr(name, jumin));
      if (!addr) notes.push('주소 없음');
      if (jumin.length !== 13) notes.push('개인식별번호 13자리 아님');
      const p = {
        no: idx + 1,
        name,
        org: appOrgMemo[dn(name)] ?? (rosterOrg(name, jumin) || org),
        jumin,
        tel: String(iT >= 0 ? r[iT] : '').trim(),
        addr,
        content,
        basis,
        bank: String(iB >= 0 ? r[iB] : '').trim(),
        acct: String(iA >= 0 ? r[iA] : '').trim(),
        holder: dn(String(iH >= 0 && r[iH] ? r[iH] : name).trim()),
        amt,
        segSum,
        notes
      };
      if (notes.length) issues.push(`${dn(name)}: ${notes.join(', ')}`);
      return p;
    })
    .filter(p => p.name && p.amt > 0);
  return { rows, issues };
}
const appTel = t => {
  const d = String(t).replace(/[^\d]/g, '');
  return /^01\d{9}$/.test(d)
    ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`
    : /^01\d{8}$/.test(d)
      ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`
      : String(t);
};
const appDateText = () => {
  const v = $('appDate').value;
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v.slice(0, 4)}. ${+v.slice(5, 7)}. ${+v.slice(8, 10)}.` : '';
};
function renderApp() {
  const paper = $('paper'),
    msg = $('msg');
  paper.style.width = '';
  appDefaults();
  if (typeof hwTplInfoText === 'function') {
    $('hwTplInfo').innerHTML = hwTplInfoText();
    $('hwTplDel').style.display = hwpOutTpl[biz] ? '' : 'none';
    $('hwTplDel').textContent = builtinHwpTpl(biz) ? '기본 양식 복원' : '양식 삭제';
    $('hwTplBtn').textContent = builtinHwpTpl(biz) ? '양식 교체' : '양식 등록';
  }
  $('appFmtRow').style.display = srcHwp || isFee() ? 'none' : 'flex'; // 한글 신청서 자료는 내용·소속을 신청서에서 그대로 가져옴
  if (!wb && !isFee()) {
    paper.innerHTML = '';
    msg.style.color = '';
    msg.textContent =
      biz === 'aisw'
        ? '「지급신청서 등록」 메뉴에 인건비 지급 신청서(.hwpx·.hwp)를 넣으세요.'
        : '강사료 엑셀 파일을 맨 위 칸에 불러오세요(또는 「수기 입력」·「지급신청서 등록」에서 자료 적용).';
    return;
  }
  const built = buildAppRows();
  if (!built) {
    paper.innerHTML = '';
    msg.style.color = '#dc2626';
    msg.textContent = '불러온 파일에서 「강사 정보」 시트(연번·강사명)를 찾지 못했습니다';
    return;
  }
  const { rows, issues } = built;
  const won = fmtN;
  const mask = $('appMask').checked;
  const mj = j => showJumin(j, mask);
  const tot = rows.reduce((a, p) => a + p.amt, 0);
  paper.innerHTML = `<div style="text-align:center;font-weight:bold;font-size:16px;margin:4px 0 10px">${esc($('appTitle').value)}</div>
    <table class="data m-pay m-app">
    <colgroup><col style="width:3.5%"><col style="width:8%"><col style="width:5.5%"><col style="width:9%"><col style="width:8%"><col style="width:16%"><col style="width:11%"><col style="width:11%"><col style="width:6%"><col style="width:9%"><col style="width:5%"><col style="width:7.5%"></colgroup>
    <thead><tr><th>연번</th><th>소속</th><th>성명</th><th>주민등록번호</th><th>연락처</th><th>주소</th><th>내용</th><th>산출근거</th><th>은행명</th><th>계좌번호</th><th>예금주</th><th>지급금액(원)</th></tr></thead>
    <tbody>${rows
      .map(
        (p, i) => `<tr${p.notes.length ? ` title="${esc(p.notes.join(', '))}"` : ''}>
      <td class="c">${i + 1}</td>
      <td>${p.fixedOrg ? esc(p.org) : `<input data-org="${esc(dn(p.name))}" value="${esc(p.org).replace(/"/g, '&quot;')}" style="width:100%">`}</td>
      <td>${esc(dn(p.name))}</td><td class="c${p.jumin.length !== 13 ? ' bad' : ''}">${esc(mj(p.jumin))}</td>
      <td class="c">${esc(appTel(p.tel))}</td><td${p.addr ? '' : ' class="bad"'}>${p.addr ? esc(p.addr).replace(/\n/g, '<br>') : '※ 주소 없음'}</td>
      <td>${esc(p.content).replace(/\n/g, '<br>')}</td><td${p.segSum !== p.amt ? ' class="bad"' : ''}>${esc(p.basis).replace(/\n/g, '<br>') || '※ 수업 없음'}${p.basis && p.segSum !== p.amt ? `<div class="fix">= ${won(p.segSum)}원</div>` : ''}</td>
      <td class="c">${esc(p.bank)}</td><td class="c">${esc(p.acct)}</td><td class="c">${esc(p.holder)}</td>
      <td class="num"><b>${won(p.amt)}</b></td></tr>`
      )
      .join('')}
      <tr class="sum"><td class="c" colspan="11">합계 (${rows.length}${srcHwp ? '건' : '명'})</td><td class="num">${won(tot)}</td></tr></tbody></table>
    <div style="text-align:center;margin-top:12px;line-height:1.9">위와 같이 인건비 지급 신청서를 제출합니다.<br>${esc(appDateText())}<br>${esc($('appBoss').value)}</div>
    <div class="hint tip" tabindex="0" style="margin-top:6px">비고는 모두 「${biz === 'aisw' ? '○' : 'O'}」 · ${srcHwp ? '신청서 1건당 1줄 · 지급금액 = 신청서 금액' : '지급금액 = 청구액(차감 반영)'}<i class="ti">i</i><span class="tipbody">비고(인건비신청서·개인정보동의서)는 모두 「${biz === 'aisw' ? '○' : 'O'}」로 들어갑니다. ${srcHwp ? '한글 신청서 자료는 신청서 1건마다 한 줄씩(이름순) 들어가고, 소속·내용·산출근거는 신청서에 적힌 대로 가져옵니다. 강사 인적사항·월별 출강 내역에서 체크를 해제한 사람·수업은 빠집니다.' : '지급금액은 강사 정보의 청구액(차감 반영)이 숫자로 들어갑니다.'}</span></div>`;
  paper.querySelectorAll('input[data-org]').forEach(el =>
    el.addEventListener('change', () => {
      const v = el.value.trim(),
        k = el.dataset.org;
      if (v === $('appOrg').value.trim()) delete appOrgMemo[k];
      else appOrgMemo[k] = v;
      lsSet('appOrgByName', JSON.stringify(appOrgMemo));
      render();
    })
  );
  msg.style.color = issues.length ? '#dc2626' : '';
  msg.textContent =
    `지급신청서(증빙)${isFee() ? ' · 자문료' : ' · 강사료'} · ${rows.length}${srcHwp || isFee() ? '건' : '명'} · 지급금액 합계 ${won(tot)}원` +
    (built.nFee && appPart !== 'fee' ? ` · 자문료 ${built.nFee}건은 위 「자문료 신청서」를 골라 따로 저장하세요` : '') +
    (issues.length ? ` · ※ 확인 필요: ${issues.join(' / ')}` : '');
}
async function exportApp() {
  await xgReady(); // 다른 기안과 함께 지급할 금액을 다 읽은 뒤(22b)
  if (!wb && !isFee()) {
    alert(
      biz === 'aisw'
        ? '「지급신청서 등록」 메뉴에 인건비 지급 신청서(.hwpx·.hwp)를 먼저 넣으세요.'
        : '강사료 엑셀 파일을 먼저 불러오세요(또는 「수기 입력」·「지급신청서 등록」에서 자료 적용).'
    );
    return;
  }
  if (noZip()) return;
  const built = buildAppRows();
  render();
  if (!built || !built.rows.length) {
    alert('지급신청서(증빙)에 넣을 사람이 없습니다.');
    return;
  }
  const { rows, issues } = built;
  if (issues.length && !confirm('확인이 필요한 항목이 있습니다. 그래도 저장할까요?\n\n' + issues.join('\n'))) return;
  try {
    const u = b64u8(APP_TPL_B64);
    const zip = await JSZip.loadAsync(u);
    const path = 'xl/worksheets/sheet1.xml';
    let sx = await zip.file(path).async('string');
    // 한글 신청서(AISW) 자료: 주소·내용·산출근거 칸을 샘플 양식 너비로
    if (srcHwp)
      [
        [7, 45.625],
        [8, 50.625],
        [9, 40.625]
      ].forEach(([c, w]) => {
        sx = sx.replace(new RegExp(`(<col min="${c}" max="${c}" width=")[^"]+`), (m, a) => a + w);
      });
    const okMark = biz === 'aisw' ? '○' : 'O';
    const first = 8,
      last = first + rows.length - 1;
    const istr = (ref, st, t) =>
      t === '' ? `<c r="${ref}" s="${st}"/>` : `<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${xesc(t)}</t></is></c>`;
    const xml = rows
      .map((p, i) => {
        const r = first + i,
          isF = i === 0,
          isL = i === rows.length - 1,
          nm = dn(p.name);
        const nL = Math.max(2, ...[p.addr, p.content, p.basis].map(t => String(t || '').split('\n').length));
        return (
          `<row r="${r}" spans="2:15" ht="${Math.max(30, nL * 15)}" customHeight="1"${isF ? ' thickTop="1"' : ''}${isL ? ' thickBot="1"' : ''}>` +
          `<c r="B${r}" s="8"><v>${i + 1}</v></c>` +
          istr(`C${r}`, 34, p.org) +
          istr(`D${r}`, 6, nm) +
          istr(`E${r}`, 6, fmtJumin(p.jumin)) +
          istr(`F${r}`, 6, appTel(p.tel)) +
          istr(`G${r}`, 26, p.addr) +
          istr(`H${r}`, 26, p.content) +
          istr(`I${r}`, 50, p.basis) +
          istr(`J${r}`, 7, p.bank) +
          istr(`K${r}`, 10, p.acct) +
          `<c r="L${r}" s="25" t="str"><f>IF($D${r}="", "", $D${r})</f><v>${xesc(nm)}</v></c>` +
          `<c r="M${r}" s="${isL ? 27 : 24}"><v>${p.amt}</v></c>` +
          istr(`N${r}`, 10, okMark) +
          istr(`O${r}`, 15, okMark) +
          '</row>'
        );
      })
      .join('');
    const tot = rows.reduce((a, p) => a + p.amt, 0);
    const fill = x =>
      x
        .replace('§ROWS', xml)
        .replace('§TITLE', xesc($('appTitle').value.trim()))
        .replace('§DATE', xesc(appDateText()))
        .replace('§BOSS', xesc($('appBoss').value.trim()))
        .replace('§SUM', String(tot))
        .replace(/§L/g, String(last))
        .replace(/§(\d)/g, (m, d) => String(last + 1 + +d));
    zip.file(path, fill(sx));
    let wx = fill(await zip.file('xl/workbook.xml').async('string'));
    if (/<calcPr\b/.test(wx)) {
      if (!/fullCalcOnLoad=/.test(wx)) wx = wx.replace(/<calcPr\b/, '<calcPr fullCalcOnLoad="1"');
    } else wx = wx.replace('</workbook>', '<calcPr fullCalcOnLoad="1"/></workbook>');
    zip.file('xl/workbook.xml', wx);
    const buf = await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
    const ym = `${$('appYear').value.trim()}년${$('appMonth').value.trim()}월`;
    const saved = isFee()
      ? await downloadXlsx(buf, `대량청구_자문료신청서_${ym}`, '.xlsx', '_자문료 신청서')
      : await downloadXlsx(buf, `대량청구_지급신청서_${ym}`, '.xlsx', '_대량청구 신청서');
    if (!saved) {
      savedMsg(null);
      return;
    }
    const msg = $('msg');
    msg.style.color = issues.length ? '#dc2626' : '';
    msg.textContent =
      `「${saved}」(으)로 저장했습니다${isFee() ? ' (자문료)' : ''} · ${rows.length}${srcHwp || isFee() ? '건' : '명'} · 지급금액 합계 ${tot.toLocaleString('ko-KR')}원` +
      (issues.length ? ` · ※ 확인 필요 ${issues.length}건` : '');
  } catch (err) {
    console.error(err);
    alert('지급신청서(증빙)를 만들지 못했습니다.\n' + (err && err.message ? err.message : err));
  }
}

async function fillPayTemplate(tplBuf, rows) {
  const zip = await JSZip.loadAsync(tplBuf);
  // 「1.양식」 시트 파일 찾기
  const wbXml = await zip.file('xl/workbook.xml').async('string');
  const sheetTag = [...wbXml.matchAll(/<sheet\b[^>]*>/g)].map(m => m[0]).find(t => /name="1\.?\s*양식"/.test(t));
  if (!sheetTag) throw new Error('양식 파일에서 「1.양식」 시트를 찾지 못했습니다.');
  const rid = (sheetTag.match(/\br:id="([^"]+)"/) || [])[1];
  const rels = await zip.file('xl/_rels/workbook.xml.rels').async('string');
  const relTag = [...rels.matchAll(/<Relationship\b[^>]*>/g)].map(m => m[0]).find(t => new RegExp(`\\bId="${rid}"`).test(t));
  let target = (relTag.match(/\bTarget="([^"]+)"/) || [])[1];
  const sheetPath = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
  let sx = await zip.file(sheetPath).async('string');

  const { head, C, missing } = payColMap();
  if (missing.length) throw new Error('양식 1행에서 열을 찾지 못했습니다: ' + missing.join(', '));
  const valuesFor = p => payValues(p, C);
  const managed = Object.values(C).filter(Boolean);
  // 글자 칸은 엑셀처럼 공유 문자열(t="s")로 — 산학종합정보시스템은 셀 안 글자(inlineStr)를 읽지 못함(예전 2행 소득상세·청구내역)
  const sst = await sstOpen(zip);

  // sheetData의 행을 다시 만든다
  const sdm = sx.match(/<sheetData\b[^>]*>([\s\S]*?)<\/sheetData>|<sheetData\s*\/>/);
  if (!sdm) throw new Error('시트 데이터를 찾지 못했습니다.');
  const rowsXml = new Map(),
    rowAttrs = new Map();
  for (const m of (sdm[1] || '').matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const rn = parseInt((m[1].match(/\br="(\d+)"/) || [])[1], 10);
    rowsXml.set(rn, m[2] || '');
    rowAttrs.set(rn, m[1]);
  }
  const maxTpl = Math.max(1, ...rowsXml.keys());
  const lastRow = Math.max(maxTpl, rows.length + 1);
  // 열마다 양식 수식 틀: 그 열에 수식이 있는 첫 행(공유 수식이 아닌 <f>). 양식에서 수식이 빠진 칸(소득상세 2행 등)과 양식보다 많은 행에 행 번호만 바꿔 넣음
  const fPat = new Map();
  [...rowsXml.entries()]
    .filter(([rn]) => rn >= 2)
    .sort((a, b) => a[0] - b[0])
    .forEach(([rn, xml]) => {
      for (const m of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        // 빈 칸(<c …/>)은 건너뜀
        const L = (m[1].match(/\br="([A-Z]+)\d+"/) || [])[1],
          f = ((m[2] || '').match(/<f>([\s\S]*?)<\/f>/) || [])[1];
        if (L && f && !fPat.has(L)) fPat.set(L, { rn, f });
      }
    });
  // 상대 참조(예: C3)의 행만 바꿈. $가 붙은 절대 행·함수 이름(예: ATAN2()은 그대로
  const fAt = (L, rn) => {
    const P = fPat.get(L);
    return P ? `<f>${P.f.replace(new RegExp(`(?<![A-Za-z$])([A-Z]{1,3})${P.rn}(?![0-9(])`, 'g'), `$1${rn}`)}</f>` : '';
  };
  const colNum = L => {
    let n = 0;
    for (const ch of L) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n;
  };

  const rebuild = (rn, vals) => {
    const cells = new Map(); // 열 → { s, t, f, raw }
    for (const m of (rowsXml.get(rn) || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const L = (m[1].match(/\br="([A-Z]+)\d+"/) || [])[1];
      const inner = m[2] || '';
      const f = (inner.match(/<f\b[^>]*\/>|<f\b[^>]*>[\s\S]*?<\/f>/) || [])[0] || '';
      cells.set(L, { s: (m[1].match(/\bs="(\d+)"/) || [])[1], f, raw: m[0] });
    }
    const all = new Set([...cells.keys(), ...managed]);
    const out = [...all]
      .sort((a, b) => colNum(a) - colNum(b))
      .map(L => {
        const c = cells.get(L) || {};
        if (!managed.includes(L)) return c.raw || '';
        const ref = `${L}${rn}`,
          sAttr = c.s ? ` s="${c.s}"` : '';
        const v = vals ? vals[L] : null,
          f = c.f || fAt(L, rn); // 양식 수식(없으면 같은 열의 수식 틀)
        if (f) {
          // 수식 유지 + 계산값
          if (!v) return `<c r="${ref}"${sAttr} t="str">${f}<v></v></c>`;
          return v.type === 'n' ? `<c r="${ref}"${sAttr}>${f}<v>${v.val}</v></c>` : `<c r="${ref}"${sAttr} t="str">${f}<v>${xesc(v.val)}</v></c>`;
        }
        if (!v || v.val === '' || v.val === null || v.val === undefined) return `<c r="${ref}"${sAttr}/>`;
        if (v.type === 'n') return `<c r="${ref}"${sAttr}><v>${v.val}</v></c>`;
        return sst
          ? `<c r="${ref}"${sAttr} t="s"><v>${sst.add(v.val)}</v></c>`
          : `<c r="${ref}"${sAttr} t="inlineStr"><is><t xml:space="preserve">${xesc(v.val)}</t></is></c>`;
      })
      .join('');
    const attrs = rowAttrs.has(rn) ? rowAttrs.get(rn) : ` r="${rn}"`;
    return `<row${attrs}>${out}</row>`;
  };
  const parts = [];
  for (let rn = 1; rn <= lastRow; rn++) {
    if (rn === 1) {
      parts.push(rowAttrs.has(1) ? `<row${rowAttrs.get(1)}>${rowsXml.get(1)}</row>` : '');
      continue;
    }
    const p = rows[rn - 2];
    parts.push(rebuild(rn, p ? valuesFor(p) : null));
  }
  const dim = `A1:${colLetter(Math.max(head.length, 26) - 1)}${lastRow}`;
  sx = sx.replace(sdm[0], `<sheetData>${parts.join('')}</sheetData>`).replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="${dim}"/>`);
  zip.file(sheetPath, sx);
  if (sst) sst.save();

  // 열 때 수식을 다시 계산하도록
  let wx = wbXml;
  if (/<calcPr\b/.test(wx)) {
    if (!/fullCalcOnLoad=/.test(wx)) wx = wx.replace(/<calcPr\b/, '<calcPr fullCalcOnLoad="1"');
  } else wx = wx.replace('</workbook>', '<calcPr fullCalcOnLoad="1"/></workbook>');
  zip.file('xl/workbook.xml', wx);

  // 공유 문자열 정리: 양식에 남아 있던 예전 이름·주민번호 등 안 쓰는 문자열 제거
  try {
    await pruneSharedStrings(zip);
  } catch (e) {
    console.error('sharedStrings 정리 생략', e);
  }

  // 매크로(VBA)를 빼서 일반 .xlsx로
  await stripVba(zip);

  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
}

async function stripVba(zip) {
  const vba = Object.keys(zip.files).filter(f => /vbaProject\.bin$|vbaData\.xml$/i.test(f));
  vba.forEach(f => zip.remove(f));
  const relsPath = 'xl/_rels/workbook.xml.rels';
  if (zip.file(relsPath)) {
    let rels = await zip.file(relsPath).async('string');
    rels = rels.replace(/<Relationship\b[^>]*\bType="[^"]*\/(vbaProject|vbaData)"[^>]*\/>/g, '');
    zip.file(relsPath, rels);
  }
  // 주의: Default Extension="bin" 은 프린터 설정(printerSettings*.bin)도 쓰므로 지우면 안 됨 → VBA Override만 제거
  let ct = await zip.file('[Content_Types].xml').async('string');
  ct = ct
    .replace('application/vnd.ms-excel.sheet.macroEnabled.main+xml', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml')
    .replace(/<Override\b[^>]*\bPartName="[^"]*(vbaProject\.bin|vbaData\.xml)"[^>]*\/>/g, '');
  // 혹시 Default bin 이 VBA 형식으로 되어 있으면 프린터 설정 형식으로
  ct = ct.replace(
    /(<Default\b[^>]*Extension="bin"[^>]*ContentType=")application\/vnd\.ms-office\.vbaProject(")/,
    '$1application/vnd.openxmlformats-officedocument.spreadsheetml.printerSettings$2'
  );
  // 계산 순서 캐시(calcChain)는 칸이 바뀌면 엑셀이 '손상'으로 볼 수 있어 제거 (열 때 다시 만듦)
  if (zip.file('xl/calcChain.xml')) {
    zip.remove('xl/calcChain.xml');
    ct = ct.replace(/<Override\b[^>]*PartName="\/xl\/calcChain\.xml"[^>]*\/>/g, '');
    if (zip.file(relsPath)) {
      let rels = await zip.file(relsPath).async('string');
      zip.file(relsPath, rels.replace(/<Relationship\b[^>]*\/calcChain"[^>]*\/>/g, ''));
    }
  }
  zip.file('[Content_Types].xml', ct);
}

// 공유 문자열 표(sharedStrings.xml)에 글자를 더함: add(글자) → 번호, save()로 파일에 씀. 양식에 표가 없으면 null(셀 안 글자로)
async function sstOpen(zip) {
  const f = zip.file('xl/sharedStrings.xml');
  if (!f) return null;
  const xml = await f.async('string');
  const m = xml.match(/^([\s\S]*?<sst\b[^>]*>)([\s\S]*?)<\/sst>\s*$/) || xml.match(/^([\s\S]*?<sst\b[^>]*)\/>\s*$/);
  if (!m) return null;
  const head = m[0].endsWith('/>') ? m[1] + '>' : m[1],
    body = m[0].endsWith('/>') ? '' : m[2];
  let n = [...body.matchAll(/<si\b[^>]*?(?:\/>|>[\s\S]*?<\/si>)/g)].length;
  const idx = new Map(),
    more = [];
  return {
    add(t) {
      t = String(t);
      if (!idx.has(t)) {
        idx.set(t, n++);
        more.push(`<si><t xml:space="preserve">${xesc(t)}</t></si>`);
      }
      return idx.get(t);
    },
    save() {
      if (!more.length) return;
      const h = head.replace(/\bcount="\d+"/, `count="${n}"`).replace(/\buniqueCount="\d+"/, `uniqueCount="${n}"`);
      zip.file('xl/sharedStrings.xml', h + body + more.join('') + '</sst>');
    }
  };
}
async function pruneSharedStrings(zip) {
  const sstFile = zip.file('xl/sharedStrings.xml');
  if (!sstFile) return;
  const sst = await sstFile.async('string');
  const items = [...sst.matchAll(/<si\b[^>]*?(?:\/>|>[\s\S]*?<\/si>)/g)].map(m => m[0]);
  const sheets = Object.keys(zip.files).filter(f => /^xl\/worksheets\/[^/]+\.xml$/.test(f));
  const used = new Set();
  const texts = {};
  const re = /(<c\b[^>]*\bt="s"[^>]*>\s*<v>)(\d+)(<\/v>)/g;
  for (const f of sheets) {
    texts[f] = await zip.file(f).async('string');
    for (const m of texts[f].matchAll(re)) used.add(parseInt(m[2], 10));
  }
  const order = [...used].sort((a, b) => a - b);
  if (order.length === items.length) return;
  const remap = new Map(order.map((o, i) => [o, i]));
  for (const f of sheets) {
    const t = texts[f].replace(re, (m, a, n, b) => a + remap.get(parseInt(n, 10)) + b);
    zip.file(f, t);
  }
  const head = sst
    .match(/^[\s\S]*?<sst\b[^>]*>/)[0]
    .replace(/\bcount="\d+"/, `count="${order.length}"`)
    .replace(/\buniqueCount="\d+"/, `uniqueCount="${order.length}"`);
  zip.file('xl/sharedStrings.xml', head + order.map(o => items[o]).join('') + '</sst>');
}
