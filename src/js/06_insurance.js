/* =====================================================================
   보험료 취합: 여러 파일의 「보험료 산출 양식」 → 한 장의 보험료 산출 양식
   ===================================================================== */
// 양식 1~7행 안내 상자(도형) — 보내주신 양식에서 그대로 복사
const GUIDE_DRAWING_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><xdr:twoCellAnchor><xdr:from><xdr:col>1</xdr:col><xdr:colOff>9525</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>171450</xdr:rowOff></xdr:from><xdr:to><xdr:col>9</xdr:col><xdr:colOff>28575</xdr:colOff><xdr:row>6</xdr:row><xdr:rowOff>66675</xdr:rowOff></xdr:to><xdr:sp macro="" textlink=""><xdr:nvSpPr><xdr:cNvPr id="2" name="직사각형 1"><a:extLst><a:ext uri="{FF2B5EF4-FFF2-40B4-BE49-F238E27FC236}"><a16:creationId xmlns:a16="http://schemas.microsoft.com/office/drawing/2014/main" id="{DB2F51C4-AA58-4504-81F9-C769B43041FC}"/></a:ext></a:extLst></xdr:cNvPr><xdr:cNvSpPr/></xdr:nvSpPr><xdr:spPr><a:xfrm><a:off x="304800" y="171450"/><a:ext cx="10734675" cy="1152525"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="FFF2CC"/></a:solidFill><a:ln><a:solidFill><a:srgbClr val="808080"/></a:solidFill></a:ln></xdr:spPr><xdr:style><a:lnRef idx="2"><a:schemeClr val="accent1"><a:shade val="50000"/></a:schemeClr></a:lnRef><a:fillRef idx="1"><a:schemeClr val="accent1"/></a:fillRef><a:effectRef idx="0"><a:schemeClr val="accent1"/></a:effectRef><a:fontRef idx="minor"><a:schemeClr val="lt1"/></a:fontRef></xdr:style><xdr:txBody><a:bodyPr vertOverflow="clip" horzOverflow="clip" rtlCol="0" anchor="ctr"/><a:lstStyle/><a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="en-US" altLang="ko-KR" sz="1100"><a:solidFill><a:sysClr val="windowText" lastClr="000000"/></a:solidFill></a:rPr><a:t>1.</a:t></a:r><a:r><a:rPr lang="en-US" altLang="ko-KR" sz="1100" baseline="0"><a:solidFill><a:sysClr val="windowText" lastClr="000000"/></a:solidFill></a:rPr><a:t> </a:t></a:r><a:r><a:rPr lang="ko-KR" altLang="en-US" sz="1100"><a:solidFill><a:sysClr val="windowText" lastClr="000000"/></a:solidFill></a:rPr><a:t>월 보수 </a:t></a:r><a:r><a:rPr lang="en-US" altLang="ko-KR" sz="1100"><a:solidFill><a:sysClr val="windowText" lastClr="000000"/></a:solidFill></a:rPr><a:t>80</a:t></a:r><a:r><a:rPr lang="ko-KR" altLang="en-US" sz="1100"><a:solidFill><a:sysClr val="windowText" lastClr="000000"/></a:solidFill></a:rPr><a:t>만원 미만은 고용보험 해당없음</a:t></a:r><a:r><a:rPr lang="en-US" altLang="ko-KR" sz="1100"><a:solidFill><a:sysClr val="windowText" lastClr="000000"/></a:solidFill></a:rPr><a:t>(</a:t></a:r><a:r><a:rPr lang="ko-KR" altLang="en-US" sz="1100"><a:solidFill><a:sysClr val="windowText" lastClr="000000"/></a:solidFill></a:rPr><a:t>산재보험만 해당</a:t></a:r><a:r><a:rPr lang="en-US" altLang="ko-KR" sz="1100"><a:solidFill><a:sysClr val="windowText" lastClr="000000"/></a:solidFill></a:rPr><a:t>)</a:t></a:r></a:p><a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="en-US" altLang="ko-KR" sz="1100" b="1" u="sng"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></a:rPr><a:t>2.</a:t></a:r><a:r><a:rPr lang="en-US" altLang="ko-KR" sz="1100" b="1" u="sng" baseline="0"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></a:rPr><a:t> </a:t></a:r><a:r><a:rPr lang="ko-KR" altLang="en-US" sz="1100" b="1" u="sng" baseline="0"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></a:rPr><a:t>월 보수 </a:t></a:r><a:r><a:rPr lang="en-US" altLang="ko-KR" sz="1100" b="1" u="sng" baseline="0"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></a:rPr><a:t>80~133</a:t></a:r><a:r><a:rPr lang="ko-KR" altLang="en-US" sz="1100" b="1" u="sng" baseline="0"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></a:rPr><a:t>만원 이하는 </a:t></a:r><a:r><a:rPr lang="en-US" altLang="ko-KR" sz="1100" b="1" u="sng" baseline="0"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></a:rPr><a:t>133</a:t></a:r><a:r><a:rPr lang="ko-KR" altLang="en-US" sz="1100" b="1" u="sng" baseline="0"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></a:rPr><a:t>만원을 기준으로 고용보험료 부과</a:t></a:r><a:r><a:rPr lang="en-US" altLang="ko-KR" sz="1100" b="1" u="sng" baseline="0"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></a:rPr><a:t>(10,640</a:t></a:r><a:r><a:rPr lang="ko-KR" altLang="en-US" sz="1100" b="1" u="sng" baseline="0"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></a:rPr><a:t>원</a:t></a:r><a:r><a:rPr lang="en-US" altLang="ko-KR" sz="1100" b="1" u="sng" baseline="0"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></a:rPr><a:t>)</a:t></a:r></a:p><a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="en-US" altLang="ko-KR" sz="1100" baseline="0"><a:solidFill><a:sysClr val="windowText" lastClr="000000"/></a:solidFill></a:rPr><a:t>3. </a:t></a:r><a:r><a:rPr lang="ko-KR" altLang="en-US" sz="1100" baseline="0"><a:solidFill><a:sysClr val="windowText" lastClr="000000"/></a:solidFill></a:rPr><a:t>산재보험은 기준보수가 없으므로 실제 월보수액으로 보험료 계산</a:t></a:r><a:endParaRPr lang="en-US" altLang="ko-KR" sz="1100" baseline="0"><a:solidFill><a:sysClr val="windowText" lastClr="000000"/></a:solidFill></a:endParaRPr></a:p><a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="en-US" altLang="ko-KR" sz="1100" baseline="0"><a:solidFill><a:sysClr val="windowText" lastClr="000000"/></a:solidFill></a:rPr><a:t>4. </a:t></a:r><a:r><a:rPr lang="ko-KR" altLang="en-US" sz="1100" baseline="0"><a:solidFill><a:sysClr val="windowText" lastClr="000000"/></a:solidFill></a:rPr><a:t>보험료는 사업주와 노무제공자가 </a:t></a:r><a:r><a:rPr lang="en-US" altLang="ko-KR" sz="1100" baseline="0"><a:solidFill><a:sysClr val="windowText" lastClr="000000"/></a:solidFill></a:rPr><a:t>1/2</a:t></a:r><a:r><a:rPr lang="ko-KR" altLang="en-US" sz="1100" baseline="0"><a:solidFill><a:sysClr val="windowText" lastClr="000000"/></a:solidFill></a:rPr><a:t>씩 부담</a:t></a:r><a:r><a:rPr lang="en-US" altLang="ko-KR" sz="1100" baseline="0"><a:solidFill><a:sysClr val="windowText" lastClr="000000"/></a:solidFill></a:rPr><a:t>(</a:t></a:r><a:r><a:rPr lang="ko-KR" altLang="en-US" sz="1100" baseline="0"><a:solidFill><a:sysClr val="windowText" lastClr="000000"/></a:solidFill></a:rPr><a:t>고용보험 </a:t></a:r><a:r><a:rPr lang="en-US" altLang="ko-KR" sz="1100" baseline="0"><a:solidFill><a:sysClr val="windowText" lastClr="000000"/></a:solidFill></a:rPr><a:t>1.6%, </a:t></a:r><a:r><a:rPr lang="ko-KR" altLang="en-US" sz="1100" baseline="0"><a:solidFill><a:sysClr val="windowText" lastClr="000000"/></a:solidFill></a:rPr><a:t>산재보험 </a:t></a:r><a:r><a:rPr lang="en-US" altLang="ko-KR" sz="1100" baseline="0"><a:solidFill><a:sysClr val="windowText" lastClr="000000"/></a:solidFill></a:rPr><a:t>0.66%)</a:t></a:r></a:p></xdr:txBody></xdr:sp><xdr:clientData/></xdr:twoCellAnchor></xdr:wsDr>';
let insFiles = []; // { fname, group, order, people:[{name, amt}], src }

// 파일 이름으로 그룹명·기본 순서 추정 (그룹명은 화면에서 고칠 수 있음)
const KNOWN_GROUPS = [
  ['아산', /아산/],
  ['당진', /당진/],
  ['홍성', /홍성/],
  ['대전', /대전/],
  ['지역맞춤형', /지역\s*맞춤/],
  ['앵커_보조강사', /보조/],
  ['앵커_집합,다문화', /집합|다문화/],
  ['앵커_천안월봉', /월봉/]
];
function guessGroup(fname) {
  const base = fname.replace(/\.(xlsx|xlsm|xls)$/i, '');
  // 앵커 사업 파일 이름에 지역명이 함께 들어가도 앵커 쪽이 우선
  const order = [5, 6, 7, 0, 1, 2, 3, 4];
  for (const k of order) if (KNOWN_GROUPS[k][1].test(base)) return { group: KNOWN_GROUPS[k][0], order: k };
  const clean = base
    .replace(/20\d\d\s*년?/g, '')
    .replace(/\d{1,2}\s*월/g, '')
    .replace(/강사료|증빙|자료|최종|수정|보험료/g, '')
    .replace(/[_()\[\]\s-]+/g, ' ')
    .trim();
  return { group: clean || '강사료', order: 100 };
}

const normName = s => String(s ?? '').replace(/\s/g, '');
const numVal = v => (typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[,\s원]/g, '')) || 0);

// 한 파일에서 강사별 총 지급액 읽기
function parseInsBook(wbk) {
  const rowsOf = n => XLSX.utils.sheet_to_json(wbk.Sheets[n], { header: 1, raw: true, defval: '' });
  const stopRow = r => r.some(c => /^합\s*계/.test(String(c).trim()));
  // 1순위: 「보험료 산출 양식」 시트의 성명 / 총 지급액
  const sn = wbk.SheetNames.find(n => /보험료\s*산출/.test(n));
  if (sn) {
    const rows = rowsOf(sn);
    const hi = rows.findIndex(r => T(r).includes('성명') && T(r).some(c => normName(c) === '총지급액'));
    if (hi >= 0) {
      const t = T(rows[hi]),
        iN = t.indexOf('성명'),
        iD = t.findIndex(c => normName(c) === '총지급액');
      const people = [];
      for (let i = hi + 1; i < rows.length; i++) {
        const r = rows[i];
        if (stopRow(r)) break;
        const nm = String(r[iN] ?? '').trim();
        if (!nm || nm === '-') continue;
        people.push({ name: nm, amt: numVal(r[iD]) });
      }
      return { people, src: `「${sn}」 시트` };
    }
  }
  // 2순위: 「강사 정보」 시트의 강사명 / 청구액
  for (const n of wbk.SheetNames) {
    const rows = rowsOf(n);
    const hi = findInfoHeader(rows);
    if (hi < 0) continue;
    const t = T(rows[hi]),
      iN = t.indexOf('강사명'),
      iD = t.findIndex(c => /^청구액/.test(c));
    if (iD < 0) continue;
    const people = [];
    for (let i = hi + 1; i < rows.length; i++) {
      const r = rows[i];
      if (stopRow(r)) break;
      const nm = String(r[iN] ?? '').trim();
      if (!nm || nm === '-') continue;
      people.push({ name: nm, amt: numVal(r[iD]) });
    }
    return { people, src: `「${n}」 시트 청구액` };
  }
  return null;
}

function addInsFiles(files) {
  const bad = [];
  let pending = files.length;
  const done = () => {
    if (--pending > 0) return;
    insFiles.sort((a, b) => a.order - b.order || a.seq - b.seq);
    updateDropText();
    renderFileList();
    render();
    if (bad.length) {
      showMsg('※ ' + bad.join(' / '), '#dc2626');
    }
  };
  files.forEach(f => {
    if (!/\.(xlsx|xls|xlsm)$/i.test(f.name)) {
      bad.push(`${f.name}: 엑셀 파일이 아닙니다`);
      return done();
    }
    if (insFiles.some(x => x.fname === f.name)) {
      bad.push(`${f.name}: 이미 추가된 파일입니다`);
      return done();
    }
    const r = new FileReader();
    r.onload = ev => {
      try {
        const wbk = XLSX.read(new Uint8Array(ev.target.result), { type: 'array' });
        const res = parseInsBook(wbk);
        if (!res) bad.push(`${f.name}: 「보험료 산출 양식」(성명·총 지급액) 시트를 찾지 못했습니다`);
        else {
          const g = guessGroup(f.name);
          insFiles.push({ fname: f.name, group: g.group, order: g.order, seq: insFiles.length + Math.random() / 10, ...res });
        }
      } catch (err) {
        bad.push(`${f.name}: 파일을 읽지 못했습니다`);
      }
      done();
    };
    r.readAsArrayBuffer(f);
  });
}

function renderFileList() {
  const box = $('flist');
  if (!insFiles.length) {
    box.innerHTML = '';
    return;
  }
  box.innerHTML =
    `<table class="flist"><tr><th>순서</th><th>파일</th><th>가져온 곳</th><th>그룹명 (J열)</th><th>인원</th><th>총 지급액</th><th></th></tr>` +
    insFiles
      .map(
        (f, i) => `<tr>
      <td>${i + 1}</td>
      <td class="l" title="${esc(f.fname)}">${esc(f.fname)}</td>
      <td>${esc(f.src)}</td>
      <td><input type="text" data-g="${i}" value="${esc(f.group).replace(/"/g, '&quot;')}"></td>
      <td>${f.people.length}명</td>
      <td class="r">${f.people.reduce((a, p) => a + p.amt, 0).toLocaleString('ko-KR')}</td>
      <td><button type="button" data-up="${i}">▲</button> <button type="button" data-dn="${i}">▼</button>
          <button type="button" class="del" data-del="${i}">삭제</button></td></tr>`
      )
      .join('') +
    `</table><div style="margin-top:6px"><button type="button" class="ghost" id="insClear">전체 비우기</button></div>`;
  box.querySelectorAll('input[data-g]').forEach(el =>
    el.addEventListener('input', () => {
      insFiles[+el.dataset.g].group = el.value;
      render();
    })
  );
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= insFiles.length) return;
    [insFiles[i], insFiles[j]] = [insFiles[j], insFiles[i]];
    renderFileList();
    render();
  };
  box.querySelectorAll('[data-up]').forEach(b => (b.onclick = () => move(+b.dataset.up, -1)));
  box.querySelectorAll('[data-dn]').forEach(b => (b.onclick = () => move(+b.dataset.dn, 1)));
  box.querySelectorAll('[data-del]').forEach(
    b =>
      (b.onclick = () => {
        insFiles.splice(+b.dataset.del, 1);
        updateDropText();
        renderFileList();
        render();
      })
  );
  $('insClear').onclick = () => {
    insFiles = [];
    updateDropText();
    renderFileList();
    render();
  };
}

/* 취합 파일 없이 불러온 파일(또는 입력 자료) 하나만 쓸 때도 그룹명(J열)을 고칠 수 있게 — 파일 이름별로 기억 */
let insGroupMemo = {};
try {
  insGroupMemo = JSON.parse(localStorage.getItem('insGroupByFile') || '{}') || {};
} catch (e) {
  insGroupMemo = {};
}
// 그룹명을 정할 이름: 불러온 파일 이름, 입력 자료면 「2026년 10월 사업명.xlsx」
const singleSrcName = () => loadedFname || singleText.replace(/^\s*(.*?)\s+—.*$/, '$1');
const singleKey = () => (srcInternal ? '입력 자료:' : '') + (loadedFname || singleSrcName());
function singleGroupName(nm) {
  const memo = insGroupMemo[singleKey()];
  if (memo !== undefined && String(memo).trim()) return String(memo).trim();
  return guessGroup(nm || singleSrcName() || '').group || '강사료';
}
function syncSingleGroupBox() {
  const box = $('flist');
  if (insFiles.length) return;
  if (!wb) {
    box.innerHTML = '';
    return;
  }
  const key = singleKey(),
    cur = box.querySelector('input#gSingle');
  if (cur && cur.dataset.key === key) return; // 입력 중에는 다시 그리지 않음
  const auto = guessGroup(singleSrcName() || '').group || '강사료';
  box.innerHTML = `<table class="flist"><tr><th>파일</th><th>그룹명 (J열)</th><th></th></tr><tr>
      <td class="l" title="${esc(loadedFname)}">${esc(srcInternal ? `수기 입력 (${singleSrcName().replace(/\.xlsx$/i, '')})` : singleSrcName())}</td>
      <td><input type="text" id="gSingle" data-key="${esc(key).replace(/"/g, '&quot;')}" value="${esc(singleGroupName()).replace(/"/g, '&quot;')}"></td>
      <td><button type="button" id="gSingleReset" title="파일 이름에서 자동으로 정한 「${esc(auto)}」(으)로">기본 그룹명</button></td></tr></table>
    <div class="hint tip" tabindex="0" style="margin-top:4px">파일이 하나여도 그룹명 수정 가능 · 이름별로 기억<i class="ti">i</i><span class="tipbody">파일이 하나여도 그룹명을 고칠 수 있습니다. 고친 이름은 파일 이름별로 이 브라우저에 기억됩니다. 다른 지역 파일을 더 넣으면 여러 그룹으로 취합합니다.</span></div>`;
  const inp = box.querySelector('#gSingle');
  inp.addEventListener('input', () => {
    const v = inp.value;
    if (v.trim()) insGroupMemo[key] = v;
    else delete insGroupMemo[key];
    lsSet('insGroupByFile', JSON.stringify(insGroupMemo));
    render();
  });
  box.querySelector('#gSingleReset').addEventListener('click', () => {
    delete insGroupMemo[key];
    lsSet('insGroupByFile', JSON.stringify(insGroupMemo));
    inp.value = auto;
    render();
  });
}

// 같은 이름은 처음 나온 그룹에 합산, 그룹 안에서는 가나다순
function buildIns() {
  const seen = new Map();
  const groups = insFiles.map(f => ({ name: f.group.trim(), people: [] }));
  // 불러온 파일과 같은 파일이면 체크 선택·차감을 반영
  const adj = insFiles.some(f => f.fname === loadedFname) ? insAdjust() : null;
  insFiles.forEach((f, gi) =>
    adjustPeople(f.people, f.fname === loadedFname ? adj : null).forEach(p => {
      const k = exactName(p.name); // 띄어쓰기까지 정확히 같은 이름만 합산 (앞뒤 공백만 무시)
      const o = seen.get(k);
      if (o) {
        o.amt += p.amt;
        o.parts.push({ g: groups[gi].name, amt: p.amt });
        if (!o.from.includes(groups[gi].name)) o.from.push(groups[gi].name);
      } else {
        const n = { name: p.name, amt: p.amt, from: [groups[gi].name], parts: [{ g: groups[gi].name, amt: p.amt }] };
        seen.set(k, n);
        groups[gi].people.push(n);
      }
    })
  );
  groups.forEach(g => g.people.sort((a, b) => a.name.localeCompare(b.name, 'ko')));
  return groups.filter(g => g.people.length);
}

// 양식 수식과 같은 계산 (엑셀에 미리 넣어 두는 결과값·화면 미리보기용)
// 필요경비율: 화면의 [필요경비율] 칸에서 입력 (%), 이 브라우저에 기억
const RATE_DEFAULT = 19.3;
function ratePct() {
  const v = parseFloat(String($('rate').value).replace(/[%\s]/g, ''));
  return isFinite(v) && v >= 0 && v < 100 ? v : RATE_DEFAULT;
}
const getRate = () => Math.round(ratePct() * 1000) / 100000; // 19.3 → 0.193
const rateLabel = () => String(Math.round(ratePct() * 1000) / 1000); // 19.3 → "19.3"
try {
  const sv = localStorage.getItem('insRatePct');
  if (sv) $('rate').value = sv;
} catch (e) {}
$('rate').addEventListener('input', () => {
  const ok = String(ratePct()) === String(parseFloat($('rate').value));
  $('rate').style.borderColor = ok ? '' : '#dc2626';
  try {
    localStorage.setItem('insRatePct', $('rate').value);
  } catch (e) {}
  render();
});
$('rateReset').addEventListener('click', () => {
  $('rate').value = RATE_DEFAULT;
  $('rate').style.borderColor = '';
  try {
    localStorage.removeItem('insRatePct');
  } catch (e) {}
  render();
});
const rdown10 = x => Math.floor(x / 10 + 1e-9) * 10;
function insCalc(d) {
  const e = d * getRate(),
    f = d - e;
  const g = rdown10(f < 800000 ? 0 : f <= 1330000 ? 10640 : f * 0.008);
  const h = f * 0.0033,
    i = rdown10(h);
  return { e, f, g, h, i };
}
// 한 사람의 보험료. 여러 기안을 합산한 사람(parts 2개 이상)은 기안별로 끝난 금액을 더함 → 기안별 명세와 집계가 항상 같음(10원 버림 차이 없음).
// 월 보수액(e·f)은 합산 금액, 합산 금액으로 판단한 고용보험료가 기안별 합과 다르면 gAll로 알려 줌(금액은 기안별 합 그대로)
function insOf(p) {
  const c = insCalc(p.amt);
  if (!(p.parts && p.parts.length > 1)) return c;
  const P = p.parts.map(x => ({ ...x, c: insCalc(x.amt) })),
    add = k => P.reduce((a, x) => a + x.c[k], 0);
  return { e: c.e, f: c.f, g: add('g'), h: add('h'), i: add('i'), gAll: c.g, parts: P };
}
// 합산한 사람 아래 줄: 기안별 금액·보험료, 고용보험 기준이 달라지면 알림
function insBrkHtml(c) {
  if (!c.parts) return '';
  const one = x => `${x.self ? '이 기안' : esc(x.g)} ${fmtN(x.amt)} (산재 ${fmtN(x.c.i)}${x.c.g ? ` · 고용 ${fmtN(x.c.g)}` : ''})`;
  return (
    `<div class="insx-brk">${c.parts.map(one).join(' + ')}</div>` +
    (c.gAll !== c.g
      ? `<div class="insx-brk insx-warn">합산하면 고용보험 ${fmtN(c.gAll)}원 대상 — 기안별로는 ${fmtN(c.g)}원 (기안이 끝나 금액은 그대로 둠)</div>`
      : '')
  );
}
// 처리 현황 기록의 보험료(p.rec)와 이 기안 몫 계산이 다르면 알림
function insRecHtml(p, c) {
  if (!p.rec) return '';
  const own = c.parts ? c.parts.find(x => x.self).c : c;
  if (p.rec.i === own.i && p.rec.g === own.g) return '';
  const t = (r, k) => `산재 ${fmtN(r.i)}${r.g || own.g ? ` · 고용 ${fmtN(r.g)}` : ''}`;
  return `<div class="insx-brk insx-warn" title="처리 현황 기록의 보험료가 이 기안 계산과 다릅니다">기록 ${t(p.rec)}<br>계산 ${t(own)}</div>`;
}
const GROUP_FILL = ['FFD9E1F2', 'FFE2EFDA', 'FFDDEBF7', 'FFFFF2CC', 'FFFCE4D6', 'FFDFCFE7', 'FFCCFFCC', 'FFFFCCCC'];

const insGroupsNow = () => (insFiles.length ? buildIns() : getInsGroups().groups || []);
function renderIns(gOverride, srcLabel) {
  const paper = $('paper'),
    msg = $('msg');
  // 취합 파일이 없으면 지금 작업 중인 자료(자료 입력 탭 또는 불러온 엑셀)로 미리보기
  if (!gOverride) syncSingleGroupBox();
  const groups = gOverride || insGroupsNow();
  if (!groups.length) {
    paper.innerHTML = '';
    if (!insFiles.length) {
      msg.textContent =
        '보험료를 계산할 자료가 없습니다. 「수기 입력」 메뉴에 수업을 입력하거나 강사료 엑셀을 불러오세요. 지역(사업)별 파일을 여러 개 넣으면 한 장으로 취합합니다.';
      msg.style.color = '';
    }
    return;
  }
  const fmt = v => (Math.round(v) === 0 ? '-' : Math.round(v).toLocaleString('ko-KR'));
  const fmtE = v => (v === 0 ? '-' : v.toLocaleString('ko-KR', { maximumFractionDigits: 0 }));
  let no = 0,
    html = '';
  const tot = { d: 0, e: 0, f: 0, g: 0, h: 0, i: 0 };
  groups.forEach((g, gi) =>
    g.people.forEach((p, pi) => {
      const c = insOf(p);
      no++;
      tot.d += p.amt;
      tot.e += c.e;
      tot.f += c.f;
      tot.g += c.g;
      tot.h += c.h;
      tot.i += c.i;
      const last = pi === g.people.length - 1;
      const bg = last ? `background:#${GROUP_FILL[gi % GROUP_FILL.length].slice(2)}` : '';
      const mark = p.from.length > 1 ? ` <span title="${esc(p.from.join(' + '))} 합산" style="color:#89171A">+</span>` : '';
      const brk = printing ? '' : insBrkHtml(c) + insRecHtml(p, c);
      html +=
        `<tr style="${bg}"><td>${no}</td><td>${esc(p.name)}${mark}${brk}</td><td class="num">${fmt(p.amt)}</td><td class="num">${fmtE(c.e)}</td>` +
        `<td class="num">${fmt(c.f)}</td><td class="num">${fmt(c.g)}</td><td class="num">${c.h.toLocaleString('ko-KR', { maximumFractionDigits: 2 })}</td>` +
        `<td class="num">${fmt(c.i)}</td><td class="grp" style="${bg}">${last ? esc(g.name) : ''}</td></tr>`;
    })
  );
  html +=
    `<tr class="sum"><td colspan="2">합계</td><td class="num">${fmt(tot.d)}</td><td class="num">${fmt(tot.e)}</td><td class="num">${fmt(tot.f)}</td>` +
    `<td class="num">${fmt(tot.g)}</td><td class="num">${fmt(tot.h)}</td><td class="num">${fmt(tot.i)}</td><td class="blank"></td></tr>` +
    `<tr class="sum"><td colspan="5">보험료 합계</td><td class="num">${fmt(tot.g * 2)}</td><td></td><td class="num">${fmt(tot.i * 2)}</td><td class="blank"></td></tr>` +
    `<tr class="sum"><td colspan="7" class="blank"></td><td class="num">${fmt(tot.g * 2 + tot.i * 2)}</td><td class="blank"></td></tr>`;
  const guide =
    `<div style="width:89%;margin:2mm 0 4mm 1%;padding:3mm 2mm;background:#fff2cc;border:1px solid #808080;text-align:center;font-size:12px;line-height:1.7">` +
    GUIDE_LINES.map((t, i) =>
      i === 1 ? `<div style="color:#f00;font-weight:bold;text-decoration:underline">${esc(t)}</div>` : `<div>${esc(t)}</div>`
    ).join('') +
    `</div>`;
  paper.innerHTML =
    guide +
    `<table class="data m-ins" style="width:100%">
    <colgroup><col style="width:9%"><col style="width:11%"><col style="width:11%"><col style="width:11%"><col style="width:11%"><col style="width:12%"><col style="width:12%"><col style="width:11%"><col style="width:12%"></colgroup>
    <thead><tr><th>연번</th><th>성명</th><th>총 지급액</th><th>필요경비(${rateLabel()}%)</th><th>월 보수액</th><th>고용보험료(0.8%)</th><th>산재보험료(0.33%)</th><th>원단위 절삭</th><th style="background:#fff;border:0"></th></tr></thead>
    <tbody>${html}</tbody></table>`;
  const merged = groups.flatMap(g => g.people).filter(p => p.from.length > 1),
    gWarn = merged.filter(p => insOf(p).gAll !== insOf(p).g);
  msg.textContent =
    `${insFiles.length ? insFiles.length + '개 파일 집계' : srcLabel ? srcLabel : srcHwp ? '지급신청서 자료' : srcInternal ? '프로그램에 입력한 자료' : '불러온 엑셀 파일'} · ${groups.length}개 그룹 · 강사 ${no}명 · 총 지급액 ${fmt(tot.d)}원 · 보험료 총액 ${fmt(tot.g * 2 + tot.i * 2)}원` +
    (merged.length
      ? ` · 여러 기안에 나와 합산한 강사 ${merged.length}명(보험료는 기안별 금액의 합): ` +
        merged.map(p => `${p.name}(${p.from.join('+')})`).join(', ')
      : '') +
    (gWarn.length ? ` · 합산하면 고용보험 기준이 달라지는 강사 ${gWarn.length}명: ${gWarn.map(p => p.name).join(', ')}` : '');
  msg.style.color = gWarn.length ? '#B54708' : '';
}

async function exportIns() {
  const groups = insGroupsNow();
  if (!groups.length) {
    alert('보험료를 계산할 자료가 없습니다.');
    return;
  }
  if (typeof ExcelJS === 'undefined') {
    alert('엑셀 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인하세요.');
    return;
  }

  const wbx = new ExcelJS.Workbook();
  wbx.calcProperties.fullCalcOnLoad = true; // 열 때 엑셀이 수식을 다시 계산
  const ws = fillInsSheet(wbx, groups);
  const rec = !insFiles.length && rvRecOn(); // 기록만 있는 달: 그 달·기안 이름으로
  savedMsg(
    await saveWithGuide(
      wbx,
      ws,
      rec ? `${ymText(rvRec.ym)} ${rvRec.name} 보험료 산출 양식(처리 현황 기록)` : insFiles.length ? '보험료 산출 양식(취합)' : '보험료 산출 양식',
      rec
    )
  );
}

function fillInsSheet(wbx, groups) {
  const ws = wbx.addWorksheet('보험료 산출 양식', {
    views: [{ state: 'frozen', xSplit: 1, ySplit: 9, topLeftCell: 'B10' }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true }
  });
  const W = { A: 3.875, B: 9, C: 13.75, D: 13, E: 19.125, F: 13, G: 22.125, H: 22.375, I: 21.375, J: 15.25 };
  Object.entries(W).forEach(([k, w]) => {
    ws.getColumn(k).width = w;
  });

  const font = { name: '맑은 고딕', size: 11 };
  const bold = { ...font, bold: true };
  const thin = { style: 'thin', color: { argb: 'FF000000' } };
  const box = { top: thin, left: thin, bottom: thin, right: thin };
  const center = { horizontal: 'center', vertical: 'middle' };
  const gray = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } };
  const ACC = '_-* #,##0_-;\\-* #,##0_-;_-* "-"_-;_-@_-';
  const ACC_E = '_-* #,##0_-;\\-* #,##0_-;_-* "-"???_-;_-@_-';
  const ACC_I = '_-* #,##0_-;\\-* #,##0_-;_-* "-"??_-;_-@_-';
  const SUMF = '#,##0_);[Red]\\(#,##0\\)';
  const cols = ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];

  // 머리글 (8~9행)
  const heads = {
    B: '연번',
    C: '성명',
    D: '총 지급액',
    E: '필요경비' + rateLabel(),
    F: '월 보수액',
    G: '고용보험료(0.8%)',
    H: '산재보험료(0.33%)',
    I: '원단위 절삭'
  };
  cols.forEach(k => {
    [8, 9].forEach(r => {
      const c = ws.getCell(`${k}${r}`);
      c.font = font;
      c.border = box;
      c.fill = gray;
      c.alignment = center;
    });
    ws.getCell(`${k}8`).value = heads[k];
    if (k !== 'E') ws.mergeCells(`${k}8:${k}9`);
  });
  ws.getCell('E9').value = getRate(); // 모든 행의 E열 수식(=D*$E$9)이 이 칸을 참조
  ws.getCell('E9').numFmt = '0.0%';

  // 데이터 (10행부터) — 양식과 같은 수식
  let r = 10,
    no = 0;
  groups.forEach((g, gi) =>
    g.people.forEach((p, pi) => {
      const c = insOf(p);
      no++;
      const set = (k, v, fmt) => {
        const x = ws.getCell(`${k}${r}`);
        x.value = v;
        x.font = font;
        x.border = box;
        if (fmt) x.numFmt = fmt;
        if ('BCDEF'.includes(k)) x.alignment = center;
        return x;
      };
      set('B', no);
      set('C', p.name).font = { ...font, color: { argb: 'FF434343' } };
      if (p.from.length > 1)
        ws.getCell(`C${r}`).note = {
          // 양식처럼 중복 강사 메모 + 기안별 금액(보험료는 기안별 금액의 합)
          texts: [
            { font: { bold: true, size: 9 }, text: '확인:\n' },
            { font: { size: 9 }, text: `${p.from.join(', ')} 강사 중복` },
            ...(c.parts
              ? [
                  {
                    font: { size: 9 },
                    text: `\n기안별: ${c.parts.map(x => `${x.self ? '이 기안' : x.g} ${fmtN(x.amt)}(산재 ${fmtN(x.c.i)}${x.c.g ? ` · 고용 ${fmtN(x.c.g)}` : ''})`).join(' + ')}\n보험료는 기안별 금액의 합${c.gAll !== c.g ? `\n합산하면 고용보험 ${fmtN(c.gAll)}원 대상` : ''}`
                  }
                ]
              : [])
          ]
        };
      set('D', p.amt, ACC);
      set('E', { formula: `D${r}*$E$9`, result: c.e }, ACC_E);
      set('F', { formula: `D${r}-E${r}`, result: c.f }, ACC);
      // 합산한 사람: 고용·산재 절삭은 기안별 금액마다 따로 한 뒤 더함(양식 수식과 같은 식, 필요경비율은 $E$9)
      const fOf = a => `${a}*(1-$E$9)`,
        gOf = f => `ROUNDDOWN(IF(${f}<800000,0,IF(${f}<=1330000,10640,${f}*0.8%)),-1)`;
      set('G', { formula: c.parts ? c.parts.map(x => gOf(fOf(x.amt))).join('+') : gOf(`F${r}`), result: c.g }, ACC);
      set('H', { formula: `F${r}*0.33%`, result: c.h }, ACC);
      set('I', { formula: c.parts ? c.parts.map(x => `ROUNDDOWN(${fOf(x.amt)}*0.33%,-1)`).join('+') : `ROUNDDOWN(H${r},-1)`, result: c.i }, ACC_I);
      if (pi === g.people.length - 1) {
        // 그룹 마지막 행: 색 + J열 그룹명
        const fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GROUP_FILL[gi % GROUP_FILL.length] } };
        [...cols, 'J'].forEach(k => {
          ws.getCell(`${k}${r}`).fill = fill;
        });
        const j = ws.getCell(`J${r}`);
        j.value = g.name;
        j.font = bold;
      }
      r++;
    })
  );
  const last = r - 1;

  // 합계 행
  const s = r;
  const tot = k => groups.flatMap(g => g.people).reduce((a, p) => a + (k === 'd' ? p.amt : insOf(p)[k]), 0);
  ws.mergeCells(`B${s}:C${s}`);
  ws.getCell(`B${s}`).value = '합계';
  cols.forEach(k => {
    const c = ws.getCell(`${k}${s}`);
    c.font = bold;
    c.border = box;
    c.fill = gray;
  });
  ws.getCell(`B${s}`).alignment = center;
  ['D', 'E', 'F', 'G', 'H', 'I'].forEach(k => {
    const c = ws.getCell(`${k}${s}`);
    c.value = { formula: `SUM(${k}10:${k}${last})`, result: tot(k.toLowerCase()) };
    c.numFmt = SUMF;
  });

  // 보험료 합계 행
  const s2 = s + 1;
  ws.mergeCells(`B${s2}:F${s2}`);
  ws.getCell(`B${s2}`).value = '보험료 합계';
  cols.forEach(k => {
    const c = ws.getCell(`${k}${s2}`);
    c.font = bold;
    c.border = box;
  });
  ws.getCell(`B${s2}`).fill = gray;
  ws.getCell(`B${s2}`).alignment = center;
  const g2 = tot('g') * 2,
    i2 = tot('i') * 2;
  ws.getCell(`G${s2}`).value = { formula: `G${s}*2`, result: g2 };
  ws.getCell(`G${s2}`).numFmt = '#,##0_ ';
  ws.getCell(`H${s2}`).numFmt = ACC;
  ws.getCell(`I${s2}`).value = { formula: `I${s}*2`, result: i2 };
  ws.getCell(`I${s2}`).numFmt = ACC;

  // 총 보험료
  const s3 = s + 2;
  ws.getCell(`I${s3}`).value = { formula: `G${s2}+I${s2}`, result: g2 + i2 };
  ws.getCell(`I${s3}`).numFmt = ACC;
  ws.getCell(`I${s3}`).font = font;

  ws.pageSetup.printArea = `A1:J${s3}`;

  return ws;
}
