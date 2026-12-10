/* =====================================================================
   보험료 집계 › 개인별 현황표 저장: 화면의 강사마다 「강사보험료 사용 현황표」 한 장(PDF)을 만들어 ZIP 하나로
   구성: 자료(책에서 번호·역할 → 강사별 자료) → 확인 창 → 그리기(canvas) → PDF(그림 한 장) → 저장
   설정: lsJson('insPs') = { gian:{묶음 → 운영기안 이름}, org:{묶음 → 구분}, mask }
   개인식별번호가 들어가는 파일이라 월별 지급 이력에는 넣지 않음(startDownload만)
   ===================================================================== */
const INS_PS = {
  title: '호서대 강사보험료 사용 현황표 (교육ㆍ연구 프로그램 개발ㆍ운영비)',
  orgs: ['초등학교', '센터'],
  kindG: '고용보험료(0.8%)',
  kindI: '산재보험료(0.33%)',
  // 표: 칸 이름 · 너비 비율 · 값(P 강사, L 보험료 줄, i 줄 번호)
  cols: [
    ['연번', 5.5, (P, L, i) => i + 1],
    ['사용일자', 8, P => P.ym],
    ['구분', 9, P => P.org],
    ['역할', 9, P => P.role],
    ['구분', 16, (P, L) => L.kind],
    ['이름', 10, P => P.name],
    ['개인식별번호', 16, P => P.jumin],
    ['총합', 12, (P, L) => insPsWon(L.amt)],
    ['운영기안', 32, P => P.gian],
    ['비고', 15, P => P.note]
  ],
  page: { w: 842, h: 595 }, // A4 가로(pt)
  dpi: 300
};
const insPsWon = v => '₩' + fmtN(v);
const insPsUniq = a => [...new Set(a.filter(Boolean))];
const insPsOrgOf = gian => (/초등학교/.test(gian) ? '초등학교' : '센터'); // 구분 기본값: 운영기안 이름에 「초등학교」가 있으면 초등학교, 아니면 센터
const insPsMaskName = n => (n.length <= 2 ? n.slice(0, 1) + 'O' : n.slice(0, 1) + 'O'.repeat(n.length - 2) + n.slice(-1)); // 파일 이름: 홍O동

/* --- 자료 --- */
// 엑셀 책에서 강사별 개인식별번호(「강사 정보」 시트)와 역할(「월별 수업 일수」 시트의 주강사·보조강사 칸)
function insBookExtra(wbk) {
  const jumin = new Map(),
    main = new Set(),
    sub = new Set();
  wbk.SheetNames.forEach(sn => {
    const rows = XLSX.utils.sheet_to_json(wbk.Sheets[sn], { header: 1, raw: false, defval: '' });
    const hi = findInfoHeader(rows);
    if (hi >= 0) {
      const t = T(rows[hi]),
        iN = t.indexOf('강사명'),
        iJ = t.findIndex(c => /주민(등록)?번호/.test(c));
      if (iJ >= 0)
        rows.slice(hi + 1).forEach(r => {
          const j = jkey(r[iJ]);
          if (hasName(r[iN]) && j.length === 13) jumin.set(exactName(r[iN]), j);
        });
    }
    const di = findDaysHeader(rows);
    if (di >= 0) {
      const head = T(rows[di]),
        iTot = head.findIndex(c => c.startsWith('총액')),
        iM = mainNameIdx(head),
        iS = head.findIndex((c, k) => k > (iTot >= 0 ? iTot : 8) && c === '보조강사');
      rows.slice(di + 1).forEach(r => {
        if (!/^\d+$/.test(String(r[0]).trim())) return;
        if (iM >= 0 && hasName(r[iM])) main.add(exactName(r[iM]));
        if (iS > 0 && hasName(r[iS])) sub.add(exactName(r[iS]));
      });
    }
  });
  return { jumin, main, sub };
}
// 지금 보험료 집계 화면의 자료에서 번호·역할을 찾을 곳: 책(취합 파일들, 또는 지금 자료 + 이 달 전체 보기의 다른 기안들) · 처리 현황 기록 줄 · 이 사업의 모든 강사 명부
function insPsSources() {
  const rec = !insFiles.length && rvRecOn();
  const works = typeof wsReady !== 'undefined' && wsReady ? wsBizList().map(w => (w.id === wsets.cur ? work : w.work)) : [work];
  return {
    books: insFiles.length
      ? insFiles.map(f => f.extra).filter(Boolean)
      : [...(wb && !rec ? [insBookExtra(wb)] : []), ...(insAllOn() ? (insAllOthers() || []).map(o => o.extra) : [])],
    recRows: rec ? (rvRecSpec() || {}).rows || [] : [],
    rosters: works.flatMap(W => (W && W.roster) || [])
  };
}
// 개인식별번호: 책의 강사 정보 → 없으면 명부에서 같은 이름(번호가 하나로 정해질 때만). 못 찾으면 { j:'', why }
function insPsJumin(name, S) {
  const k = exactName(name),
    b = S.books.find(x => x.jumin.get(k)); // 동명이인이라 비워 둔 번호('')는 건너뜀
  if (b) return { j: b.jumin.get(k) };
  const found = insPsUniq(S.rosters.filter(r => exactName(r.name) === dn(k)).map(r => jkey(r.jumin))).filter(j => j.length === 13);
  return found.length === 1 ? { j: found[0] } : { j: '', why: found.length ? '동명이인' : '명부에 번호 없음' };
}
// 역할: 수업 목록의 주강사·보조강사 칸(또는 기록의 역할). 알 수 없으면 주강사
function insPsRole(name, S) {
  const k = exactName(name),
    recKinds = S.recRows.filter(r => exactName(r.name) === k).map(r => r.kind || '');
  const sub = S.books.some(b => b.sub.has(k)) || recKinds.some(t => /보조/.test(t)),
    main = S.books.some(b => b.main.has(k)) || recKinds.some(t => t && t.replace(/보조강사/g, '').replace(/[·,\s]/g, ''));
  return sub && !main ? '보조강사' : sub ? '주강사·보조강사' : '주강사';
}
// 화면의 묶음(그룹·합산한 다른 기안) 이름과 사람 수
function insPsBundles(groups) {
  const m = new Map();
  groups.forEach(g => g.people.forEach(p => (p.from && p.from.length ? p.from : [g.name]).forEach(n => m.set(n, (m.get(n) || 0) + 1))));
  return [...m].map(([name, n]) => ({ name, n }));
}
// 강사별 현황표 자료. opt = { ym:'11월', gian:{묶음→이름}, org:{묶음→구분}, mask, note }
function insPsPeople(groups, opt) {
  const S = insPsSources();
  let no = 0;
  return groups.flatMap(g =>
    g.people.map(p => {
      const c = insOf(p),
        J = insPsJumin(p.name, S),
        from = p.from && p.from.length ? p.from : [g.name];
      return {
        no: ++no,
        name: dn(p.name),
        ym: opt.ym,
        org: insPsUniq(from.map(n => opt.org[n] || insPsOrgOf(opt.gian[n] || n))).join('·'),
        role: insPsRole(p.name, S),
        jumin: J.j ? showJumin(J.j, opt.mask) : '',
        why: J.why || '',
        gian: insPsUniq(from.map(n => opt.gian[n] || n)).join(' + '),
        note: opt.note || '',
        lines: [c.g ? { kind: INS_PS.kindG, amt: c.g } : null, { kind: INS_PS.kindI, amt: c.i }].filter(Boolean)
      };
    })
  );
}
// 운영기안 이름 기본값: 고쳐서 기억한 이름 → 지금 기안 하나만 보는 중이면 그 기안 이름 → 묶음 이름
function insPsGianDefault(bundle, saved) {
  if (saved[bundle]) return saved[bundle];
  const cur = !insFiles.length && typeof gianCurName === 'function' ? gianCurName() : '';
  return cur && bundle === (rvRecOn() ? rvRec.name : singleGroupName()) ? cur : bundle;
}
function insPsYm() {
  if (!insFiles.length && rvRecOn()) return { y: +rvRec.ym.slice(0, 4), m: +rvRec.ym.slice(5) };
  return curYM();
}

/* --- 확인 창 --- */
function exportInsPerson() {
  const groups = insGroupsNow();
  if (!groups.length) return alert('보험료를 계산할 자료가 없습니다.');
  if (noZip()) return;
  const { y, m } = insPsYm(),
    saved = lsJson('insPs'),
    bundles = insPsBundles(groups),
    nAll = groups.reduce((a, g) => a + g.people.length, 0);
  const sG = saved.gian || {},
    sO = saved.org || {};
  const miss = insPsPeople(groups, { ym: '', gian: {}, org: {} }).filter(P => P.why);
  const d = dlgGet('tmDlg', 'per insps');
  d.innerHTML = `<h3>개인별 현황표 저장 · ${y}년 ${m}월 · 강사 ${nAll}명</h3>
    <p class="td-sub">강사마다 「강사보험료 사용 현황표」 한 장(PDF)을 만들어 압축 파일 하나로 저장합니다. 파일 순번은 화면의 연번입니다.</p>
    <table class="ip-t"><thead><tr><th>묶음</th><th>운영기안에 넣을 이름</th><th>구분</th></tr></thead><tbody>
    ${bundles
      .map((b, i) => {
        const gian = insPsGianDefault(b.name, sG),
          org = sO[b.name] || insPsOrgOf(gian);
        return `<tr data-b="${i}"><td>${esc(b.name)} <span class="st-src">${b.n}명</span></td><td><input data-ipg value="${eAttr(gian)}" aria-label="운영기안 이름"></td>
          <td><select data-ipo${sO[b.name] ? '' : ' data-auto="1"'} aria-label="구분">${INS_PS.orgs.map(o => `<option${o === org ? ' selected' : ''}>${o}</option>`).join('')}</select></td></tr>`;
      })
      .join('')}</tbody></table>
    <div class="pr-row"><span>개인식별번호 표시</span>
      <label><input type="radio" name="ipMask" value="0"${saved.mask === '1' ? '' : ' checked'}> 전부</label>
      <label><input type="radio" name="ipMask" value="1"${saved.mask === '1' ? ' checked' : ''}> 뒷자리 가림 (900101-1******)</label></div>
    <div class="pr-row"><span>비고</span><input id="ipNote" placeholder="모든 사람에게 같게 (비워 둬도 됩니다)" style="flex:1"></div>
    ${miss.length ? `<p class="ip-miss"><b>개인식별번호를 찾지 못한 강사 ${miss.length}명</b> — 빈칸으로 저장합니다: ${miss.map(P => `${esc(P.name)}(${P.why})`).join(', ')}</p>` : ''}
    <p class="ip-warn">개인식별번호가 들어가는 파일입니다. 저장한 뒤 보관에 유의하세요.</p>
    <div class="tm-act"><button type="button" class="ghost" id="tmNo">취소</button><button type="button" id="tmOk">저장</button></div>`;
  // 운영기안 이름을 고치면 구분 기본값도 따라감(구분을 직접 고른 뒤에는 그대로)
  d.querySelectorAll('[data-ipg]').forEach(inp =>
    inp.addEventListener('input', () => {
      const sel = inp.closest('tr').querySelector('[data-ipo]');
      if (sel.dataset.auto) sel.value = insPsOrgOf(inp.value);
    })
  );
  d.querySelectorAll('[data-ipo]').forEach(sel => sel.addEventListener('change', () => delete sel.dataset.auto));
  d.querySelector('#tmNo').onclick = () => d.close();
  d.querySelector('#tmOk').onclick = async () => {
    const opt = {
      ym: m + '월',
      gian: {},
      org: {},
      mask: d.querySelector('[name=ipMask]:checked').value === '1',
      note: exactName(d.querySelector('#ipNote').value)
    };
    d.querySelectorAll('tr[data-b]').forEach(tr => {
      const b = bundles[+tr.dataset.b].name,
        sel = tr.querySelector('[data-ipo]');
      opt.gian[b] = exactName(tr.querySelector('[data-ipg]').value) || b;
      opt.org[b] = sel.value;
      if (opt.gian[b] !== insPsGianDefault(b, {})) sG[b] = opt.gian[b];
      else delete sG[b];
      if (!sel.dataset.auto) sO[b] = sel.value;
    });
    lsSetJson('insPs', { gian: sG, org: sO, mask: opt.mask ? '1' : '0' });
    const btn = d.querySelector('#tmOk');
    busyBtn(btn);
    try {
      const label = bundles.length === 1 ? opt.gian[bundles[0].name] : insAllOn() ? '전체 기안' : '취합';
      const name = await insPsSave(insPsPeople(groups, opt), `강사보험료 개인별 현황표_${y}년 ${m}월_${label}`, t => (btn.textContent = t));
      d.close();
      showMsg(`「${name}」(으)로 저장했습니다 · 강사 ${nAll}명${miss.length ? ` · 개인식별번호 빈칸 ${miss.length}명` : ''}`);
    } catch (e) {
      console.error(e);
      btn.textContent = '저장';
      btn.disabled = false;
      showMsg('개인별 현황표를 저장하지 못했습니다: ' + (e.message || e), '#B42318');
    }
  };
  d.showModal();
}

/* --- 그리기: 제목과 표를 쪽 너비 × 필요한 높이의 그림으로(단위 pt, INS_PS.dpi로 확대). { cv, top, h } --- */
function insPsCanvas(P) {
  const { page, dpi, cols } = INS_PS,
    S = dpi / 72,
    FONT = `'Malgun Gothic','맑은 고딕','Noto Sans CJK KR','Apple SD Gothic Neo',sans-serif`;
  const x0 = 46,
    tw = page.w - x0 * 2,
    titleH = 44,
    rh = 16,
    sumH = 19,
    rows = P.lines.length,
    h = titleH + rh * (rows + 1) + sumH + 4;
  const cv = document.createElement('canvas');
  cv.width = Math.round(page.w * S);
  cv.height = Math.round(h * S);
  const c = cv.getContext('2d');
  c.scale(S, S);
  c.fillStyle = '#fff';
  c.fillRect(0, 0, page.w, h);
  c.textBaseline = 'middle';
  // 글자: 칸 너비를 넘으면 글자 크기를 줄임
  const text = (t, x, y, w, { size = 9.5, bold = false, color = '#000', align = 'center' } = {}) => {
    const s = String(t ?? '');
    if (!s) return;
    let fs = size;
    const set = () => (c.font = `${bold ? 'bold ' : ''}${fs}px ${FONT}`);
    for (set(); c.measureText(s).width > w - 5 && fs > 5; set()) fs -= 0.5;
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(s, align === 'right' ? x + w - 3 : x + w / 2, y);
  };
  const box = (x, y, w, hh, fill, lw = 0.5) => {
    c.fillStyle = fill;
    c.fillRect(x, y, w, hh);
    c.lineWidth = lw;
    c.strokeStyle = '#000';
    c.strokeRect(x, y, w, hh);
  };
  text(INS_PS.title, 0, 20, page.w, { size: 17, bold: true, color: '#0C343D' });
  const total = cols.reduce((a, k) => a + k[1], 0),
    xs = [];
  cols.reduce((x, k) => (xs.push(x), x + (tw * k[1]) / total), x0);
  const wOf = i => (tw * cols[i][1]) / total,
    iAmt = cols.findIndex(k => k[0] === '총합');
  let y = titleH;
  cols.forEach((k, i) => {
    box(xs[i], y, wOf(i), rh, '#134F5C');
    text(k[0], xs[i], y + rh / 2, wOf(i), { bold: true, color: '#fff' });
  });
  y += rh;
  P.lines.forEach((L, li) => {
    cols.forEach((k, i) => {
      box(xs[i], y, wOf(i), rh, '#FFF7E6');
      text(k[2](P, L, li), xs[i], y + rh / 2, wOf(i), { align: i === iAmt ? 'right' : 'center' });
    });
    y += rh;
  });
  cols.forEach((k, i) => box(xs[i], y, wOf(i), sumH, '#CFE2F3'));
  text(insPsWon(P.lines.reduce((a, L) => a + L.amt, 0)), xs[iAmt], y + sumH / 2, wOf(iAmt), { size: 11.5, bold: true, align: 'right' });
  c.lineWidth = 1.2;
  c.strokeRect(x0, titleH, tw, rh * (rows + 1) + sumH);
  return { cv, top: 62, h };
}

/* --- PDF: 그림 한 장을 쪽의 (x, top)에 놓은 한 쪽짜리 문서. 그림은 무손실 압축(FlateDecode), 못 쓰는 브라우저는 JPEG --- */
async function pdfImageData(cv) {
  if (typeof CompressionStream === 'function') {
    const px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data,
      rgb = new Uint8Array(cv.width * cv.height * 3);
    for (let i = 0, j = 0; i < px.length; i += 4) {
      rgb[j++] = px[i];
      rgb[j++] = px[i + 1];
      rgb[j++] = px[i + 2];
    }
    const buf = await new Response(new Blob([rgb]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer();
    return { filter: 'FlateDecode', data: new Uint8Array(buf) };
  }
  const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.95));
  return { filter: 'DCTDecode', data: new Uint8Array(await blob.arrayBuffer()) };
}
async function pdfOneImage(cv, page, at) {
  const img = await pdfImageData(cv),
    te = new TextEncoder(),
    parts = [],
    offs = [];
  let len = 0;
  const put = x => {
    const u = typeof x === 'string' ? te.encode(x) : x;
    parts.push(u);
    len += u.length;
  };
  const obj = (n, dict, stream) => {
    offs[n] = len;
    put(`${n} 0 obj\n${dict}\n`);
    if (stream) {
      put('stream\n');
      put(stream);
      put('\nendstream\n');
    }
    put('endobj\n');
  };
  const draw = te.encode(`q ${at.w} 0 0 ${at.h} ${at.x} ${page.h - at.top - at.h} cm /Im0 Do Q`);
  put('%PDF-1.4\n%âãÏÓ\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.w} ${page.h}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  obj(
    4,
    `<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /${img.filter} /Length ${img.data.length} >>`,
    img.data
  );
  obj(5, `<< /Length ${draw.length} >>`, draw);
  const xref = len;
  put(
    `xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map(n => String(offs[n]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  );
  return new Blob(parts, { type: 'application/pdf' });
}

/* --- 저장: 사람마다 PDF → ZIP 하나. progress(글자)로 진행 표시, 저장한 파일 이름을 돌려줌 --- */
async function insPsSave(people, base, progress) {
  const zip = new JSZip();
  for (const P of people) {
    progress(`저장 중… ${P.no}/${people.length}`);
    const { cv, top, h } = insPsCanvas(P);
    zip.file(`${P.no}. 강사보험료${P.ym}_${insPsMaskName(P.name)}.pdf`, await pdfOneImage(cv, INS_PS.page, { x: 0, top, w: INS_PS.page.w, h }));
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' }), // PDF 안의 그림이 이미 압축돼 있음
    name = cleanFname(base) + '.zip';
  startDownload(blob, name);
  rememberSave(name, blob, 'dl');
  return name;
}
