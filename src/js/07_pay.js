/* =====================================================================
   대량청구 양식(산학): 「1.양식」 시트에 강사 정보를 채워 .xlsx로 저장 (매크로 제거)
   ===================================================================== */
const PAY_FMT_DEFAULT = '<25.P4C.25.N2>_{지출일}_앵커늘봄_외부인건비(지자체)_{월}월_{이름}({학급}_2학기)';
let payTpl = null; // { name, buf, wb, banks: Map(은행명→코드), rate76 }
let payClassMemo = lsJson('payClassByName'); // 이름 → 학급
let payBankMemo = lsJson('payBankByName'); // 이름 → 고친 은행명

/* --- IndexedDB: 양식 파일을 브라우저에 기억 --- */
const idb = {
  open: () =>
    new Promise((ok, no) => {
      const q = indexedDB.open('gangsaryo-print', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('kv');
      q.onsuccess = () => ok(q.result);
      q.onerror = () => no(q.error);
    }),
  // 잠근 PC(07a)는 로그인으로 풀릴 때까지 기다렸다가 풀어서 줌
  async get(k) {
    await LK.ready;
    return lkOpen(await this.raw(k));
  },
  async raw(k) {
    const db = await this.open();
    return new Promise((ok, no) => {
      const t = db.transaction('kv').objectStore('kv').get(k);
      t.onsuccess = () => ok(t.result);
      t.onerror = () => no(t.error);
    });
  },
  // 잠금(07a)만 거쳐 그대로 씀(동기화 · 백업 표시 없이)
  async rawSet(k, v) {
    const db = await this.open(),
      s = await lkSeal(v);
    return new Promise((ok, no) => {
      const t = db.transaction('kv', 'readwrite');
      t.objectStore('kv').put(s, k);
      t.oncomplete = () => ok();
      t.onerror = () => no(t.error);
    });
  },
  // frozen: 다른 PC의 자료를 받아 화면을 다시 열기 전까지 화면 쪽 저장을 막음(force = 동기화가 쓰는 것) — 19b
  async set(k, v, force) {
    if (this.frozen && !force) return;
    await LK.ready;
    if (!bkSkip(k)) bkDirty();
    if (!force && typeof dbsWatch === 'function' && dbsWatch(k)) dbQueue();
    return this.rawSet(k, v);
  },
  async keys() {
    const db = await this.open();
    return new Promise((ok, no) => {
      const t = db.transaction('kv').objectStore('kv').getAllKeys();
      t.onsuccess = () => ok(t.result);
      t.onerror = () => no(t.error);
    });
  },
  async del(k, force) {
    if (this.frozen && !force) return;
    const db = await this.open();
    if (!force && typeof dbsWatch === 'function' && dbsWatch(k)) dbQueue();
    return new Promise((ok, no) => {
      const t = db.transaction('kv', 'readwrite');
      t.objectStore('kv').delete(k);
      t.oncomplete = () => ok();
      t.onerror = () => no(t.error);
    });
  }
};

function isPayTemplate(wbk) {
  const sn = wbk.SheetNames.find(n => /1\.?\s*양식/.test(n));
  if (!sn) return false;
  const rows = XLSX.utils.sheet_to_json(wbk.Sheets[sn], { header: 1, raw: false, defval: '' });
  const h = T(rows[0] || []);
  return h.includes('청구내역') && h.some(c => /지급계좌/.test(c));
}
function setPayTemplate(buf, name, wbk, remember, quiet) {
  const sn = wbk.SheetNames.find(n => /1\.?\s*양식/.test(n));
  const banks = new Map();
  const bn = wbk.SheetNames.find(n => /은행\s*코드/.test(n));
  if (bn)
    XLSX.utils.sheet_to_json(wbk.Sheets[bn], { header: 1, raw: false, defval: '' }).forEach(r => {
      const nm = String(r[0]).trim(),
        cd = String(r[1]).trim();
      if (nm && /^\d+$/.test(cd)) banks.set(nm, cd);
    });
  let rate76 = 0.6;
  const dn = wbk.SheetNames.find(n => /소득\s*상세/.test(n));
  if (dn)
    XLSX.utils.sheet_to_json(wbk.Sheets[dn], { header: 1, raw: true, defval: '' }).forEach(r => {
      if (String(r[0]).trim() === '76' && isFinite(parseFloat(r[2]))) rate76 = parseFloat(r[2]);
    });
  payTpl = { name, buf: buf.slice(0), wb: wbk, sheet: sn, banks, rate76 };
  if (remember) idb.set('payTemplate', { name, buf: payTpl.buf, at: Date.now() }).catch(e => console.error(e));
  updatePayDrop();
  if (quiet) {
    if (mode === 'pay') render();
    return;
  } // 시작할 때 기억해 둔 양식: 화면 전환 없이 등록만
  if (mode !== 'pay') setMode('pay');
  render();
}
function updatePayDrop() {
  const builtIn = payTpl && payTpl.builtIn;
  $('payDropText').textContent = !payTpl
    ? '※ 양식을 불러오지 못했습니다'
    : builtIn
      ? `기본 양식(연구행정 일괄등록) · 은행코드 ${payTpl.banks.size}개`
      : `교체한 양식: ${payTpl.name} · 은행코드 ${payTpl.banks.size}개`;
  $('payTplClear').style.display = payTpl && !builtIn ? '' : 'none';
}
/* 프로그램에 내장한 기본 양식 (보내주신 양식에서 예시 강사 20명의 개인정보를 모두 지운 것) */
const PAY_TPL_B64 = '@@asset:assets/pay_template.xlsx@@';
function useBuiltInTemplate() {
  try {
    const u = b64u8(PAY_TPL_B64);
    const w2 = XLSX.read(u, { type: 'array' });
    setPayTemplate(u.buffer, '대량청구 일괄등록 양식(기본).xlsx', w2, false, true);
    payTpl.builtIn = true;
    updatePayDrop();
  } catch (e) {
    console.error(e);
    payTpl = null;
    updatePayDrop();
  }
}
// 교체해 둔 양식이 있으면 그것, 없으면 내장 양식
useBuiltInTemplate();
idb
  .get('payTemplate')
  .then(v => {
    if (!v || !v.buf) return;
    try {
      const w2 = XLSX.read(new Uint8Array(v.buf), { type: 'array' });
      if (isPayTemplate(w2)) setPayTemplate(v.buf, v.name, w2, false, true);
    } catch (e) {
      console.error(e);
    }
  })
  .catch(() => {});
$('payTplPick').addEventListener('click', () => $('payFile').click());
$('payFile').addEventListener('change', e => {
  loadFiles(e.target.files);
  e.target.value = '';
});
$('payTplClear').addEventListener('click', () => {
  if (!confirm('교체한 양식을 지우고 기본 양식으로 되돌릴까요?')) return;
  idb.del('payTemplate').catch(() => {});
  useBuiltInTemplate();
  render();
});

/* --- 기본값: 지출일(오늘), 연도·월(제목에서), 청구내역 양식(기억) --- */
let payInit = false;
function payDefaults() {
  if (payInit) return;
  payInit = true;
  const d = new Date(),
    pad = n => String(n).padStart(2, '0');
  $('payDate').value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const t = titles.info || '';
  const my = t.match(/(20\d\d)\s*년/),
    mm = t.match(/(\d{1,2})\s*월/);
  $('payYear').value = my ? my[1] : String(d.getFullYear());
  $('payMonth').value = mm ? mm[1] : String(d.getMonth() === 0 ? 12 : d.getMonth());
  $('payClass').value = lsGet('payClassDefault', '초등학교');
  $('payFmt').value = lsGet(bk('payFmt'), payFmtDef()) || payFmtDef();
  $('payFeeFmt').value = lsGet(bk('payFeeFmt'), payFeeFmtDef()) || payFeeFmtDef();
}
$('payMask').checked = false; // 대량청구도 주민번호 가리기 기본 해제
['payPrev', 'payMask'].forEach(id => $(id).addEventListener('change', render));
['payDate', 'payYear', 'payMonth', 'payClass', 'payFmt'].forEach(id => {
  $(id).addEventListener('input', () => {
    if (id === 'payFmt') lsSet(bk('payFmt'), $('payFmt').value);
    if (id === 'payClass') lsSet('payClassDefault', $('payClass').value);
    render();
  });
});
$('payFmtReset').addEventListener('click', () => {
  $('payFmt').value = payFmtDef();
  lsSet(bk('payFmt'), payFmtDef());
  render();
});
// 자문료(한글 신청서의 지급구분 ☑ 자문료) 청구내역 양식 — 사업별로 기억
$('payFeeFmt').addEventListener('input', () => {
  lsSet(bk('payFeeFmt'), $('payFeeFmt').value);
  render();
});
$('payFeeFmtReset').addEventListener('click', () => {
  $('payFeeFmt').value = payFeeFmtDef();
  lsSet(bk('payFeeFmt'), payFeeFmtDef());
  render();
});

const maskName = nm => {
  nm = dn(nm).trim();
  const ch = [...nm];
  if (ch.length <= 1) return nm;
  if (ch.length === 2) return ch[0] + 'O';
  return ch[0] + 'O'.repeat(ch.length - 2) + ch[ch.length - 1];
};
function payDetail(p) {
  const dv = $('payDate').value || '';
  const yymmdd = /^\d{4}-\d{2}-\d{2}$/.test(dv) ? dv.slice(2, 4) + dv.slice(5, 7) + dv.slice(8, 10) : '';
  const rep = {
    '지출일': yymmdd,
    '월': $('payMonth').value.trim(),
    '연도': $('payYear').value.trim(),
    '이름': maskName(p.name),
    '실명': dn(p.name),
    '학급': p.cls
  };
  const fmt = p.fee ? $('payFeeFmt').value || payFeeFmtDef() : $('payFmt').value || payFmtDef();
  return fmt.replace(/\{(지출일|월|연도|이름|실명|학급)\}/g, (m, k) => rep[k] ?? '');
}
// 은행명을 양식의 은행코드 시트와 맞춤
function matchBank(nm) {
  if (!payTpl) return { name: nm, code: '' };
  const b = payTpl.banks,
    s = String(nm ?? '').trim();
  if (!s) return { name: s, code: '' };
  if (b.has(s)) return { name: s, code: b.get(s) };
  const cands = [s + '은행', s.replace(/은행$/, ''), s.replace(/\s+/g, '')];
  for (const c of cands) if (b.has(c)) return { name: c, code: b.get(c), fixed: true };
  for (const [k, v] of b)
    if (k.replace(/은행$/, '') === s.replace(/은행$/, '') || k.startsWith(s) || s.startsWith(k.replace(/은행$/, '')))
      return { name: k, code: v, fixed: true };
  return { name: s, code: '' };
}

// 강사정보 표(선택·차감 반영)를 화면 전환 없이 가져옴
function captureInfoRows() {
  if (!wb) return null;
  const sn = pickSheet('info');
  if (!sn) return null;
  titles[mode] = $('title').value;
  curTitle();
  const keep = { mode, sheet: $('sheet').value, title: $('title').value, note: $('note').value, q: appliedQ, pr: printing };
  try {
    mode = 'info';
    $('sheet').value = sn;
    $('title').value = titles.info ?? '';
    appliedQ = '';
    printing = true;
    render();
    return xgPayInfo(lastInfo); // 다른 기안 지출에 함께 지급된 강사는 뺌(22b)
  } finally {
    mode = keep.mode;
    appliedQ = keep.q;
    printing = keep.pr;
    if (wb) $('sheet').value = keep.sheet;
    $('title').value = keep.title;
    $('note').value = keep.note;
  }
}
function buildPayRows() {
  if (isFee()) return buildPayFeeRows();
  const info = captureInfoRows();
  if (!info) return null;
  const cols = info.cols,
    raw = info.raw || [];
  const fi = re => cols.findIndex(c => re.test(c));
  const iN = fi(/^강사명$/),
    iJ = fi(/주민/),
    iB = fi(/은행/),
    iA = fi(/계좌/),
    iC = fi(/^청구액/),
    iH = fi(/예금주/);
  const issues = [];
  const rows = raw.map((r, idx) => {
    const name = String(r[iN] ?? '').trim();
    let jumin = String(iJ >= 0 ? r[iJ] : '').replace(/[^\d]/g, '');
    const notes = [];
    if (jumin && jumin.length < 13) {
      jumin = jumin.padStart(13, '0');
      notes.push('개인식별번호 앞 0 보정');
    }
    if (jumin.length !== 13) notes.push('개인식별번호 13자리 아님');
    const bankSrc = payBankMemo[name] || String(iB >= 0 ? r[iB] : '').trim();
    const bank = matchBank(bankSrc);
    if (!bank.code) notes.push('은행코드 없음');
    const amt = toNum(iC >= 0 ? r[iC] : 0);
    const cls = payClassMemo[name] ?? $('payClass').value.trim();
    const p = {
      no: idx + 1,
      name,
      jumin,
      bankSrc,
      bank,
      acct: String(iA >= 0 ? r[iA] : '').trim(),
      holder: String(iH >= 0 && r[iH] ? r[iH] : name).trim(),
      amt,
      ded1: insOn() ? insCalc(amt).i : 0,
      ded2: insOn() ? insCalc(amt).g : 0,
      cls,
      notes
    };
    const x = (info.xgRows || [])[idx];
    if (x) p.joint = { own: x.own, parts: x.parts }; // 다른 기안과 한 달 합산 지급(22b)
    p.detail = payDetail(p);
    if (notes.length) issues.push(`${name}: ${notes.join(', ')}`);
    return p;
  });
  return {
    rows,
    issues,
    jointOut: info.jointOut || [],
    missing: [iJ < 0 && '주민번호', iB < 0 && '은행명', iA < 0 && '계좌번호', iC < 0 && '청구액'].filter(Boolean)
  };
}

// 자문료 일괄등록: 등록한 자문료 신청서의 사람마다 한 줄 (기타소득세만 — 산재·고용 없음)
function buildPayFeeRows() {
  const rows = [],
    issues = [];
  feePeopleNow().forEach(fp => {
    const name = dn(fp.key),
      notes = [];
    if (fp.jumin.length !== 13) notes.push('개인식별번호 13자리 아님');
    const bankSrc = payBankMemo[name] || fp.bank,
      bank = matchBank(bankSrc);
    if (!bank.code) notes.push('은행코드 없음');
    const p = {
      no: rows.length + 1,
      name,
      jumin: fp.jumin,
      bankSrc,
      bank,
      acct: fp.acct,
      holder: name,
      amt: fp.tot,
      ded1: 0,
      ded2: 0,
      cls: '',
      notes,
      fee: true,
      feeKind: fp.kind
    };
    p.detail = payDetail(p);
    if (notes.length) issues.push(`${name}(${fp.kind}): ${notes.join(', ')}`);
    rows.push(p);
  });
  return { rows, issues, missing: [] };
}
function renderPay() {
  const paper = $('paper'),
    msg = $('msg');
  paper.style.width = '';
  payDefaults();
  $('payFmtPreview').textContent = payDetail({ name: '홍길동', cls: $('payClass').value.trim() || '초등학교' });
  $('payFeeFmtPreview').textContent = payDetail({ name: '홍길동', cls: '', fee: true });
  const fee = isFee();
  $('payFeeRow').style.display = fee ? 'flex' : 'none';
  $('payClass').closest('label').hidden = fee;
  ['payFmt', 'payFmtPreview'].forEach(id => {
    $(id).closest('.row').style.display = fee ? 'none' : '';
  });
  const need = [];
  if (!payTpl) need.push('대량청구 일괄등록 양식을 불러오지 못했습니다 ([다른 양식으로 교체]로 양식 파일을 넣어 주세요)');
  if (!wb && !fee) need.push('강사료 엑셀 파일을 맨 위 칸에 불러오세요');
  const built = wb || fee ? buildPayRows() : null;
  if (fee && built && !built.rows.length) {
    paper.innerHTML = '';
    msg.style.color = '';
    msg.textContent = '이 달에 등록된 자문료 지급신청서가 없습니다. 「지급신청서 등록」에서 등록하세요.';
    return;
  }
  if (wb && !built) need.push('불러온 파일에서 「강사 정보」 시트(연번·강사명)를 찾지 못했습니다');
  if (!built) {
    paper.innerHTML = '';
    msg.style.color = '';
    msg.textContent = need.join(' · ');
    return;
  }
  const { rows, issues, missing } = built;
  // 화면 확인용 공제합계 = 기타소득세(소득세·지방소득세) + 기타공제1(산재) + 기타공제2(고용). 저장 파일에는 넣지 않음
  rows.forEach(p => {
    const t = otherTax(p.amt);
    p.vw = { it: t.it, lt: t.lt, ded: t.it + t.lt + p.ded1 + p.ded2 };
  });
  const vsum = f => rows.reduce((a, p) => a + f(p), 0).toLocaleString('ko-KR');
  const noDed2 = payTpl && !payColMap().C.ded2 && rows.some(p => p.ded2 > 0);
  const bankList = payTpl ? [...payTpl.banks.keys()] : [];
  const mj = j => showJumin(j, $('payMask').checked);
  const skip = insSkipNow();
  paper.innerHTML = `${skip ? insSkipBand('') : ''}${xgPayBand(rows, built.jointOut)}<datalist id="bankNames">${bankList.map(b => `<option value="${esc(b)}">`).join('')}</datalist>
    <table class="data m-pay">
    <colgroup><col style="width:3.5%"><col style="width:6%"><col style="width:9.5%"><col style="width:10.5%"><col style="width:10%"><col style="width:5.5%"><col style="width:6.5%"><col style="width:6%"><col style="width:6%"><col style="width:6.5%"><col style="width:6.5%"><col style="width:7%"><col style="width:6.5%"><col style="width:10%"></colgroup>
    <thead><tr><th>순번</th><th>강사명</th><th>주민등록번호</th><th>지급은행명</th><th>지급계좌</th><th>예금주</th><th>청구액</th><th>기타공제1<br>(산재 원단위절삭)</th><th>기타공제2<br>(고용보험)</th><th class="vw">기타소득세<br>(소득+지방)</th><th class="vw">공제합계</th><th class="vw">실지급액</th><th>학급</th><th>청구내역</th></tr></thead>
    <tbody>${rows
      .map(
        p => `<tr>
      <td class="c">${p.no}</td><td>${esc(p.name)}${p.fee ? ` <span class="fix">(${esc(p.feeKind)})</span>` : ''}</td>
      <td class="c${p.jumin.length !== 13 ? ' bad' : ''}">${esc(mj(p.jumin))}${p.notes.includes('개인식별번호 앞 0 보정') ? ' <span class="fix">(0 보정)</span>' : ''}</td>
      <td><input class="bank" list="bankNames" data-bank="${esc(p.name)}" value="${esc(p.bankSrc).replace(/"/g, '&quot;')}">
          ${p.bank.code ? (p.bank.fixed ? `<div class="fix">→ ${esc(p.bank.name)} (${p.bank.code})</div>` : `<div class="fix">${p.bank.code}</div>`) : '<div class="bad">※ 은행코드 시트에 없음</div>'}</td>
      <td>${esc(p.acct)}</td><td>${esc(p.holder)}</td>
      <td class="num">${p.amt.toLocaleString('ko-KR')}</td><td class="num">${insOn() && !p.fee ? p.ded1.toLocaleString('ko-KR') : ''}</td><td class="num">${p.ded2 ? p.ded2.toLocaleString('ko-KR') : ''}</td>
      <td class="num vw" title="소득세 ${p.vw.it.toLocaleString('ko-KR')} + 지방소득세 ${p.vw.lt.toLocaleString('ko-KR')}">${(p.vw.it + p.vw.lt).toLocaleString('ko-KR')}</td><td class="num vw"><b>${p.vw.ded.toLocaleString('ko-KR')}</b></td><td class="num vw">${(p.amt - p.vw.ded).toLocaleString('ko-KR')}</td>
      <td>${p.fee ? '<span class="fix">—</span>' : `<input data-cls="${esc(p.name)}" value="${esc(p.cls).replace(/"/g, '&quot;')}">`}</td>
      <td class="detail">${esc(p.detail)}</td></tr>`
      )
      .join('')}
      <tr class="sum"><td class="c" colspan="6">합계 (${rows.length}명)</td><td class="num">${vsum(p => p.amt)}</td><td class="num">${vsum(p => p.ded1)}</td><td class="num">${vsum(p => p.ded2)}</td><td class="num vw">${vsum(p => p.vw.it + p.vw.lt)}</td><td class="num vw">${vsum(p => p.vw.ded)}</td><td class="num vw">${vsum(p => p.amt - p.vw.ded)}</td><td colspan="2"></td></tr></tbody></table>
    <div class="hint tip" tabindex="0" style="margin:4px 0 0">파란 칸은 <b>화면 확인용</b> (공제합계 = ${skip ? '기타소득세 — 보험료 제외 기안' : '기타소득세 + 산재 + 고용'})<i class="ti">i</i><span class="tipbody">기타공제2(고용보험) = 보수액(청구액 − 필요경비율) 80만 원 미만 0원(빈칸), 80~133만 원은 133만 원 × 0.8%, 그 이상은 보수액 × 0.8%, 10원 미만 절사 (「보험료 집계」와 같은 기준).<br>공제합계 = 기타소득세 + 기타공제1(산재) + 기타공제2(고용). 파란 칸(기타소득세·공제합계·실지급액)은 <b>화면 확인용</b>이며 일괄등록 파일에는 들어가지 않습니다(연구행정 시스템에 올리면 계산됨). 기타소득세 = (청구액 − 필요경비 60%) × 20% + 지방소득세 10%, 10원 미만 절사, 기타소득금액 5만 원 이하 0원.</span>${insOn() ? '' : ' <b>· AISW(디지털새싹)는 산재·고용보험 공제 없음 — 기타공제 칸은 비워 둡니다</b>'}${noDed2 ? ` <b style="color:#dc2626">※ 교체한 양식에 「기타공제2」 열이 없어 고용보험이 들어가지 않습니다.</b>` : ''}</div>`;
  if ($('payPrev').checked) paper.insertAdjacentHTML('beforeend', payResultHtml(rows));
  paper.querySelectorAll('input[data-cls]').forEach(el =>
    el.addEventListener('change', () => {
      payClassMemo[el.dataset.cls] = el.value.trim();
      lsSet('payClassByName', JSON.stringify(payClassMemo));
      render();
    })
  );
  paper.querySelectorAll('input[data-bank]').forEach(el =>
    el.addEventListener('change', () => {
      const v = el.value.trim();
      if (v) payBankMemo[el.dataset.bank] = v;
      else delete payBankMemo[el.dataset.bank];
      lsSet('payBankByName', JSON.stringify(payBankMemo));
      render();
    })
  );
  const tot = rows.reduce((a, p) => a + p.amt, 0);
  msg.style.color = issues.length || missing.length || !payTpl ? '#dc2626' : '';
  msg.textContent =
    `대량청구 일괄등록(연구행정 업로드용) · ${fee ? '자문료' : '강사료'} ${rows.length}명 · 청구액 합계 ${tot.toLocaleString('ko-KR')}원` +
    (payTpl ? '' : ' · ※ 대량청구 일괄등록 양식 파일을 넣어야 저장할 수 있습니다') +
    (missing.length ? ` · ※ 강사 정보 시트에 없는 열: ${missing.join(', ')}` : '') +
    (issues.length ? ` · ※ 확인 필요: ${issues.join(' / ')}` : '');
}

/* --- 저장: 양식 파일의 「1.양식」 시트 XML만 고치고 매크로를 뺀 .xlsx로 --- */
const xesc = v =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const colLetter = n => {
  let s = '';
  n++;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};
async function exportPay() {
  await xgReady(); // 다른 기안과 함께 지급할 금액을 다 읽은 뒤(22b)
  if (!payTpl) {
    alert('대량청구 일괄등록 양식 파일을 먼저 넣으세요.');
    return;
  }
  if (!wb && !isFee()) {
    alert('강사료 엑셀 파일을 먼저 불러오세요.');
    return;
  }
  if (noZip()) return;
  const built = buildPayRows();
  render();
  if (!built || !built.rows.length) {
    alert('대량청구 일괄등록 파일에 넣을 사람이 없습니다.');
    return;
  }
  const { rows, issues, missing } = built;
  const warn = [...missing.map(m => `강사 정보 시트에 「${m}」 열이 없습니다`), ...issues];
  if (warn.length && !confirm('확인이 필요한 항목이 있습니다. 그래도 저장할까요?\n\n' + warn.join('\n'))) return;
  if (!$('payDate').value) {
    if (!confirm('지출일이 비어 있습니다. 그래도 저장할까요?')) return;
  }

  try {
    const buf = await fillPayTemplate(payTpl.buf, rows);
    const ext = '.xlsx';
    const def = `${isFee() ? '자문료_' : ''}대량청구_일괄등록_${$('payYear').value.trim()}년${$('payMonth').value.trim()}월`;
    const saved = await downloadXlsx(buf, def, ext, isFee() ? '_자문료 대량청구 일괄등록' : '_대량청구 일괄등록');
    if (!saved) {
      savedMsg(null);
      return;
    }
    const msg = $('msg');
    msg.style.color = warn.length ? '#dc2626' : '';
    msg.textContent =
      `「${saved}」(으)로 저장했습니다 · ${rows.length}명 · 1.양식 시트 ${rows.length + 1}행까지` +
      (warn.length ? ` · ※ 확인 필요 ${warn.length}건` : '');
  } catch (err) {
    console.error(err);
    alert('양식 파일을 채우지 못했습니다.\n' + (err && err.message ? err.message : err));
  }
}

/* --- 양식 1행 머리글 → 열 번호, 사람별 열 값 (저장·결과 미리보기 공용) --- */
function payColMap() {
  const ws = payTpl.wb.Sheets[payTpl.sheet];
  const head = T(XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' })[0] || []);
  const col = re => {
    const i = head.findIndex(c => re.test(c));
    return i >= 0 ? colLetter(i) : null;
  };
  const C = {
    no: col(/^순번$/),
    date: col(/^지출일/),
    jumin: col(/주민등록번호|주민번호/),
    vcode: col(/^지급처코드$/),
    vname: col(/^지급처명$/),
    nat: col(/^국적코드$/),
    bcode: col(/^지급은행코드$/),
    bank: col(/^지급은행명$/),
    acct: col(/^지급계좌$/),
    holder: col(/^예금주$/),
    amt: col(/^청구액$/),
    inc: col(/^소득상세$/),
    tax0: col(/^비과세소득$/),
    exp: col(/^필요경비$/),
    rate: col(/^세율$/),
    ded1: col(/^기타공제1$/),
    ded2: col(/^기타공제2$/),
    detail: col(/^청구내역$/)
  };
  const missing = ['jumin', 'bank', 'acct', 'holder', 'amt', 'ded1', 'detail'].filter(k => !C[k]);
  return { head, C, missing };
}
// 각 사람 → 열별 값 (type: s 글자, n 숫자). 수식이 있는 열은 수식을 두고 계산값만 넣음
function payValues(p, C) {
  const d = new Date(),
    pad = n => String(n).padStart(2, '0');
  const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const v = {};
  const put = (c, type, val) => {
    if (c) v[c] = { type, val };
  };
  put(C.no, 'n', p.no);
  put(C.date, 's', today);
  put(C.jumin, 's', p.jumin);
  put(C.vcode, 's', '0000000000000');
  put(C.vname, 's', dn(p.holder));
  put(C.nat, 's', /^[1-4]$/.test(p.jumin.charAt(6)) ? 'KR' : '기타');
  put(C.bcode, 's', p.bank.code);
  put(C.bank, 's', p.bank.name || p.bankSrc);
  put(C.acct, 's', p.acct);
  put(C.holder, 's', dn(p.holder));
  put(C.amt, 'n', p.amt);
  put(C.inc, 's', '76');
  put(C.tax0, 'n', 0);
  put(C.exp, 'n', Math.round(p.amt * payTpl.rate76));
  put(C.rate, 'n', 20);
  if (insOn() && !p.fee) put(C.ded1, 'n', p.ded1);
  if (p.ded2) put(C.ded2, 'n', p.ded2);
  put(C.detail, 's', p.detail);
  return v;
}
// 저장될 「1.양식」 시트 모습 그대로
function payResultHtml(rows) {
  if (!payTpl) return '';
  const { head, C } = payColMap();
  const inputCols = new Set([C.jumin, C.bank, C.acct, C.holder, C.amt, C.ded1, C.ded2, C.detail].filter(Boolean));
  const mask = $('payMask').checked;
  const nCol = Math.max(head.length, 1);
  const letters = [...Array(nCol)].map((_, i) => colLetter(i));
  const th = letters.map((L, i) => `<th${inputCols.has(L) ? ' class="in"' : ''}>${esc(head[i] || '')}<div class="L">${L}</div></th>`).join('');
  const body = rows
    .map(p => {
      const v = payValues(p, C);
      return `<tr>${letters
        .map(L => {
          const x = v[L];
          if (!x || x.val === '' || x.val === null) return '<td></td>';
          let t = x.val;
          if (L === C.jumin && mask && String(t).length === 13) t = String(t).slice(0, 6) + '-' + String(t).slice(6, 7) + '******';
          return `<td class="${x.type === 'n' ? 'num' : ''}${inputCols.has(L) ? ' in' : ''}">${esc(x.type === 'n' ? Number(t).toLocaleString('ko-KR') : t)}</td>`;
        })
        .join('')}</tr>`;
    })
    .join('');
  return `<h3 class="payh">업로드 시트 미리보기 — 「1.양식」 (${rows.length}명)</h3>
    <div class="hint tip" tabindex="0" style="margin:0 0 6px"><b>노란 칸</b> = 프로그램이 채우는 칸<i class="ti">i</i><span class="tipbody">노란 칸이 이 프로그램이 채우는 입력 칸이고, 나머지는 양식의 수식이 계산한 값입니다(엑셀에서 열면 수식이 다시 계산됩니다). 지출일자 열은 양식 수식 그대로 <b>저장하는 날짜</b>가 들어갑니다.</span></div>
    <div class="payscroll"><table class="data m-payres"><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table></div>`;
}
