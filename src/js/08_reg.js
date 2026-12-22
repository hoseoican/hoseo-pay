/* ---------- 인력등록파일: 강사마다 1줄 실지급액, 2줄 공제액 ---------- */
// 보내주신 인력등록 양식에서 예시 이름·주민번호를 지운 것
const REG_TPL_B64 = '@@asset:assets/reg_template.xlsx@@';
let regInit = false;
function regDefaults() {
  if (regInit) return;
  regInit = true;
  const d = new Date(),
    t = titles.info || '';
  const my = t.match(/(20\d\d)\s*년/),
    mm = t.match(/(\d{1,2})\s*월/);
  $('regYear').value = my ? my[1] : String(d.getFullYear());
  $('regMonth').value = mm ? mm[1] : String(d.getMonth() === 0 ? 12 : d.getMonth());
}
$('regMask').checked = false; // 인력등록파일은 주민번호 가리기 기본 해제
$('regMask').addEventListener('change', render);
// 기타소득세: 기타소득금액 = 청구액 − 필요경비 60%, 5만 원 이하면 0원 / 소득세 20%·지방소득세 10%, 각 10원 미만 절사
function otherTax(amt) {
  const inc = amt - Math.round(amt * 0.6);
  if (inc <= 50000) return { inc, it: 0, lt: 0 };
  const it = rdown10(inc * 0.2);
  return { inc, it, lt: rdown10(it * 0.1) };
}
/* 자문료 직접 입력(인력 등록 파일에만 덧붙임): 이름 · 개인식별번호 · 청구액
   - 이 PC에만, PC 자료 잠금 안(IndexedDB 'regFee')에 저장. 예전 자리(localStorage 'regFee')에 있던 내용은 처음 한 번 옮기고 지움
   - 강사료 직접 입력 표는 2026-12-22에 없앰(강사료는 자료 등록에 넣으면 모든 서류에 들어감) — 예전 표에 남은 내용은 한 번 알리고 지움(regLecGone) */
const blankReg = () => ({ n: '', j: '', a: '' });
let regFee = [blankReg()];
const saveRegFee = () => idb.set('regFee', regFee).catch(e => console.error(e));
(async () => {
  let v = await idb.get('regFee').catch(() => null);
  if (!Array.isArray(v)) {
    try {
      v = JSON.parse(lsGet('regFee', '[]')) || [];
    } catch (e) {
      v = [];
    }
    if (Array.isArray(v) && v.length) await idb.set('regFee', v);
  }
  lsDel('regFee');
  regFee = Array.isArray(v) && v.length ? v : [blankReg()];
  drawRegFee();
  if (mode === 'reg' && isFee()) render();
})();
// 예전 「강사료 수기 입력」 표에 남은 내용: 이름 · 금액을 한 번 알리고 이 PC에서 지움(개인식별번호가 잠금 없이 남아 있던 자리)
function regLecGone() {
  let v = [];
  try {
    v = JSON.parse(lsGet('regLec', '[]')) || [];
  } catch (e) {}
  const rows = (Array.isArray(v) ? v : []).filter(r => r && exactName(r.n) && toNum(r.a) > 0);
  lsDel('regLec');
  if (rows.length)
    alert(
      `인력 등록 화면의 「강사료 수기 입력」 표가 없어졌습니다.\n이 PC의 그 표에 ${rows.length}명이 남아 있었습니다: ${rows.map(r => `${exactName(r.n)} ${fmtN(toNum(r.a))}원`).join(', ')}\n\n이 사람들은 이제 인력 등록 파일에 들어가지 않습니다. 필요하면 자료 등록(수기 입력)에 넣어 주세요.\n이 PC에 남아 있던 그 표의 내용(개인식별번호 포함)은 지웠습니다.`
    );
}
const qattr = v => esc(v).replace(/"/g, '&quot;');
// 공제 계산: 기타소득세(소득세·지방소득세) + (강사료면) 산재·고용 근로자 부담분
function regCalc(amt, withIns) {
  const tx = otherTax(amt),
    c = withIns ? insCalc(amt) : null;
  const ins = c ? c.i : 0,
    emp = c ? c.g : 0;
  return { it: tx.it, lt: tx.lt, ins, emp, ded: tx.it + tx.lt + ins + emp };
}
const regDetail = (f, withIns) => {
  const won = fmtN;
  return `소득세 ${won(f.it)} + 지방소득세 ${won(f.lt)}` + (withIns ? ` + 산재 ${won(f.ins)} + 고용 ${won(f.emp)}` : '');
};
function drawRegFee() {
  const t = $('regFeeTbl');
  t.classList.toggle('sec', $('regMask').checked);
  t.innerHTML = `<thead><tr><th scope="col" style="width:40px">순번</th><th scope="col" style="width:110px">이름</th><th scope="col" style="width:150px">개인식별번호</th><th scope="col" style="width:110px">청구액</th><th scope="col" style="width:150px">공제 → 실지급</th><th scope="col" style="width:50px">삭제</th></tr></thead>
    <tbody>${regFee
      .map(
        (r, i) => `<tr><td class="c">${i + 1}</td>
      <td><input data-i="${i}" data-k="n" value="${qattr(r.n)}" placeholder="이름" aria-label="${i + 1}번 이름" autocomplete="off"></td>
      <td><input class="secret" data-i="${i}" data-k="j" value="${qattr(r.j)}" placeholder="000000-0000000" aria-label="${i + 1}번 개인식별번호" autocomplete="off"></td>
      <td><input data-i="${i}" data-k="a" value="${qattr(r.a)}" style="text-align:right" placeholder="0" inputmode="numeric" aria-label="${i + 1}번 청구액" autocomplete="off"></td>
      <td class="calc" data-calc="${i}"></td>
      <td class="c"><button type="button" data-del="${i}">삭제</button></td></tr>`
      )
      .join('')}</tbody>`;
  updRegFeeCalc();
}
function updRegFeeCalc() {
  $('regFeeTbl')
    .querySelectorAll('td[data-calc]')
    .forEach(td => {
      const r = regFee[+td.dataset.calc],
        amt = toNum(r && r.a);
      if (!amt) {
        td.textContent = '';
        td.title = '';
        return;
      }
      const f = regCalc(amt, false);
      td.textContent = `${fmtN(f.ded)} → ${fmtN(amt - f.ded)}`;
      td.title = regDetail(f, false);
      const j = String(r.j || '').replace(/[^\d]/g, '');
      td.style.color = j && j.length !== 13 ? '#dc2626' : '';
    });
}
(() => {
  const t = $('regFeeTbl');
  t.addEventListener('input', e => {
    const el = e.target;
    if (!el.dataset.k) return;
    regFee[+el.dataset.i][el.dataset.k] = el.value;
    saveRegFee();
    updRegFeeCalc();
    render();
  });
  // 엑셀에서 여러 칸·여러 줄 붙여넣기
  t.addEventListener('paste', e => {
    const el = e.target;
    if (!el.dataset.k) return;
    const txt = (e.clipboardData || window.clipboardData).getData('text');
    if (!/[\t\n]/.test(txt.trim())) return;
    e.preventDefault();
    const keys = ['n', 'j', 'a'],
      k0 = keys.indexOf(el.dataset.k);
    txt
      .replace(/\r/g, '')
      .split('\n')
      .filter(l => l.trim())
      .forEach((ln, d) => {
        const i = +el.dataset.i + d;
        if (!regFee[i]) regFee[i] = blankReg();
        ln.split('\t').forEach((v, c) => {
          const kk = keys[k0 + c];
          if (kk) regFee[i][kk] = v.trim();
        });
      });
    saveRegFee();
    drawRegFee();
    render();
  });
  t.addEventListener('click', e => {
    const b = e.target.closest('button[data-del]');
    if (!b) return;
    const r = regFee[+b.dataset.del];
    if (r && (exactName(r.n) || toNum(r.a)) && !confirm(`${exactName(r.n) || '이 줄'}을(를) 자문료 직접 입력에서 지울까요?`)) return;
    regFee.splice(+b.dataset.del, 1);
    if (!regFee.length) regFee.push(blankReg());
    saveRegFee();
    drawRegFee();
    render();
  });
  drawRegFee();
})();
document.querySelectorAll('button[data-reg]').forEach(b =>
  b.addEventListener('click', () => {
    if (b.dataset.reg === 'add') {
      regFee.push(blankReg());
      saveRegFee();
      drawRegFee();
      const ins = $('regFeeTbl').querySelectorAll('input[data-k="n"]');
      ins[ins.length - 1].focus();
    } else {
      if (!confirm('자문료 직접 입력 내용을 모두 지울까요?')) return;
      regFee = [blankReg()];
      saveRegFee();
      drawRegFee();
      render();
    }
  })
);
$('regMask').addEventListener('change', () => $('regFeeTbl').classList.toggle('sec', $('regMask').checked));

function buildRegRows() {
  const rows = [],
    missing = [];
  let noInfo = false;
  const push = (src, name, jumin, amt, withIns) => {
    const f = regCalc(amt, withIns);
    rows.push({ src, withIns, name, jumin, amt, ...f, net: amt - f.ded });
  };
  const fee = isFee();
  if (fee)
    feePeopleNow().forEach(fp => {
      if (fp.tot > 0) push(fp.kind, dn(fp.key), fp.jumin, fp.tot, false);
    });
  if (!fee && wb) {
    const info = captureInfoRows();
    if (!info) noInfo = true;
    else {
      const cols = info.cols,
        raw = info.raw || [];
      const fi = re => cols.findIndex(c => re.test(c));
      const iN = fi(/^강사명$/),
        iJ = fi(/주민/),
        iC = fi(/^청구액/);
      if (iJ < 0) missing.push('주민번호');
      if (iC < 0) missing.push('청구액');
      raw.forEach(r => {
        const name = dn(String(r[iN] ?? '')).trim();
        let jumin = String(iJ >= 0 ? r[iJ] : '').replace(/[^\d]/g, '');
        if (jumin && jumin.length < 13) jumin = jumin.padStart(13, '0');
        const amt = toNum(iC >= 0 ? r[iC] : 0);
        if (name && amt > 0) push('강사료', name, jumin, amt, insOn());
      });
    }
  }
  if (fee)
    regFee.forEach(r => {
      const name = exactName(r.n),
        amt = toNum(r.a);
      if (name && amt > 0) push('자문료', name, String(r.j || '').replace(/[^\d]/g, ''), amt, false);
    });
  const lines = [];
  rows.forEach(p => {
    lines.push({ p, kind: '실지급액', v: p.net });
    if (p.ded > 0) lines.push({ p, kind: '공제액', v: p.ded });
  });
  return { rows, lines, missing, noInfo };
}

function renderReg() {
  const paper = $('paper'),
    msg = $('msg');
  paper.style.width = '';
  regDefaults();
  $('regRate').textContent = rateLabel();
  $('regFeeBox').hidden = !isFee();
  if (!isFee()) regLecGone();
  const { rows, lines, missing, noInfo } = buildRegRows();
  const notes = [];
  if (noInfo) notes.push('※ 불러온 파일에서 「강사 정보」 시트(연번·강사명)를 찾지 못했습니다');
  if (missing.length) notes.push(`※ 강사 정보 시트에 없는 열: ${missing.join(', ')}`);
  const badJ = rows.filter(p => p.jumin.length !== 13).map(p => p.name);
  if (badJ.length) notes.push(`※ 개인식별번호 13자리 아님: ${badJ.join(', ')}`);
  if (!lines.length) {
    paper.innerHTML = '';
    msg.style.color = noInfo || missing.length ? '#dc2626' : '';
    msg.textContent = [
      `인력 등록 · 넣을 자료가 없습니다 (${isFee() ? '자문료 지급신청서를 등록하거나 위 「자문료 직접 입력」에 적으세요' : '자료 등록에서 수업을 넣거나 지급신청서를 등록하세요'})`,
      ...notes
    ].join(' · ');
    return;
  }
  const won = fmtN;
  const mask = $('regMask').checked;
  const mj = j => showJumin(j, mask);
  const body = lines
    .map((x, i) => {
      const p = x.p,
        bad = p.jumin.length !== 13;
      const det = x.kind === '공제액' ? regDetail(p, p.withIns) : `청구액 ${won(p.amt)} − 공제 ${won(p.ded)}`;
      return `<tr><td class="c">${i + 1}</td><td>${esc(p.name)}</td><td class="c${bad ? ' bad' : ''}">${esc(mj(p.jumin))}</td>
      <td class="num"><b>${won(x.v)}</b></td><td class="c">${p.src} ${x.kind}</td><td>${det}</td></tr>`;
    })
    .join('');
  const sum = k => won(rows.reduce((a, p) => a + p[k], 0));
  paper.innerHTML = `<table class="data m-pay">
    <colgroup><col style="width:6%"><col style="width:12%"><col style="width:18%"><col style="width:14%"><col style="width:12%"><col style="width:38%"></colgroup>
    <thead><tr><th>순번</th><th>수령자</th><th>주민번호</th><th>지원액</th><th>구분<br>(파일에는 안 들어감)</th><th>계산 내역<br>(파일에는 안 들어감)</th></tr></thead>
    <tbody>${body}<tr class="sum"><td class="c" colspan="3">합계 (청구액 ${sum('amt')})</td><td class="num">${won(lines.reduce((a, x) => a + x.v, 0))}</td><td colspan="2">실지급액 ${sum('net')} · 공제액 ${sum('ded')} (소득세 ${sum('it')} · 지방소득세 ${sum('lt')} · 산재 ${sum('ins')} · 고용 ${sum('emp')})</td></tr></tbody></table>`;
  msg.style.color = noInfo || missing.length || badJ.length ? '#dc2626' : '';
  msg.textContent = [`인력 등록 · ${isFee() ? '자문료' : '강사료'} ${rows.length}명 · ${lines.length}줄`, ...notes].join(' · ');
}
async function exportReg() {
  await xgReady(); // 다른 기안과 함께 지급할 금액을 다 읽은 뒤(22b)
  if (noZip()) return;
  const built = buildRegRows();
  render();
  if (!built.lines.length) {
    alert(
      '인력 등록 파일에 넣을 사람이 없습니다.\n' +
        (isFee() ? '자문료 지급신청서를 등록하거나 「자문료 직접 입력」에 적으세요.' : '자료 등록에서 수업을 넣거나 지급신청서를 등록하세요.')
    );
    return;
  }
  const { rows, lines, missing } = built;
  const warn = [
    ...missing.map(m => `강사 정보 시트에 「${m}」 열이 없습니다`),
    ...(built.noInfo ? ['불러온 파일에서 「강사 정보」 시트를 찾지 못해 강사료는 빠집니다'] : []),
    ...rows.filter(p => p.jumin.length !== 13).map(p => `${p.name}: 개인식별번호 13자리 아님`)
  ];
  if (warn.length && !confirm('확인이 필요한 항목이 있습니다. 그래도 저장할까요?\n\n' + warn.join('\n'))) return;
  try {
    const u = b64u8(REG_TPL_B64);
    const zip = await JSZip.loadAsync(u);
    const path = 'xl/worksheets/sheet1.xml';
    let sx = await zip.file(path).async('string');
    const istr = (ref, sAttr, t) => `<c r="${ref}"${sAttr} t="inlineStr"><is><t xml:space="preserve">${xesc(t)}</t></is></c>`;
    const xml = lines
      .map((x, i) => {
        const rn = i + 2;
        return (
          `<row r="${rn}" spans="1:12" x14ac:dyDescent="0.3"><c r="A${rn}"><v>${i + 1}</v></c>` +
          istr(`B${rn}`, '', x.p.name) +
          istr(`C${rn}`, ' s="3"', fmtJumin(x.p.jumin)) +
          `<c r="E${rn}"><v>${x.v}</v></c><c r="H${rn}" s="4"/><c r="J${rn}" s="6"/></row>`
        );
      })
      .join('');
    sx = sx.replace('</sheetData>', xml + '</sheetData>').replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="A1:L${lines.length + 1}"/>`);
    zip.file(path, sx);
    const buf = await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
    const saved = await downloadXlsx(
      buf,
      `${isFee() ? '자문료_' : ''}인력등록파일_${$('regYear').value.trim()}년${$('regMonth').value.trim()}월`,
      '.xlsx',
      isFee() ? '_자문료 인력등록파일' : '_인력등록파일'
    );
    if (!saved) {
      savedMsg(null);
      return;
    }
    const sum = k => rows.reduce((a, p) => a + p[k], 0).toLocaleString('ko-KR');
    const msg = $('msg');
    msg.style.color = warn.length ? '#dc2626' : '';
    msg.textContent =
      `「${saved}」(으)로 저장했습니다 · ${rows.length}명 ${lines.length}줄 · 실지급액 ${sum('net')}원 · 공제액 ${sum('ded')}원` +
      (warn.length ? ` · ※ 확인 필요 ${warn.length}건` : '');
  } catch (err) {
    console.error(err);
    alert('인력 등록 파일을 만들지 못했습니다.\n' + (err && err.message ? err.message : err));
  }
}
