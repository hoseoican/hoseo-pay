/* =====================================================================
   공용 강사 명단 › 인력 명단 불러오기(운영관리 인력 명단 엑셀): 처음 한 번 강사를 모으는 용도
   - 머리글 이름으로 칸을 찾음: 이름(성명 · 강사명) · 구분 · 연락처 · 이메일 · 소속 · 주소 · 개인식별번호(주민) · 은행 · 계좌
   - 같은 사람: 개인식별번호 → 없으면 이름 + 연락처 뒤 4자리(한쪽 연락처가 비었으면 이름이 하나뿐일 때만)
   - 처리: 새로 추가 / 빈칸 채움 / 값 다름(줄마다 명단 값 그대로 · 엑셀 값으로) / 사업 표시만 추가 / 변화 없음
   - 저장: tutorPool 'imp:사업|사람키' 조각(고른 사업 = 활동 사업, 값이 있는 칸만) → 동기화(19b pp|…, 공용)
   - 엑셀 파일 자체는 저장하지 않음
   ===================================================================== */
const PIMP_COLS = [
  ['name', /^(이름|성명|강사명|강사\s*이름)$/],
  ['role', /^(구분|역할|강사\s*구분)$/],
  ['tel', /연락처|휴대\s*폰|휴대전화|전화/],
  ['email', /이메일|메일|e-?mail/i],
  ['org', /^(소속|소속\s*대학|대학|소속\s*기관)$/],
  ['addr', /주소/],
  ['jumin', /주민|개인\s*식별/],
  ['bank', /^은행/],
  ['acct', /계좌/]
];
let PIMP = null;
const pimpTel4 = v =>
  String(v || '')
    .replace(/\D/g, '')
    .slice(-4);
const pimpMask = (f, v) =>
  f === 'jumin' ? showJumin(String(v).replace(/\D/g, ''), true) : f === 'acct' || f === 'tel' ? String(v).replace(/\d{4}$/, '****') : v;
// 엑셀 → 줄 [{name, role, f:{tel, org, ...}}]
function pimpParse(buf) {
  const wb = XLSX.read(buf, { type: 'array' });
  for (const sn of wb.SheetNames) {
    const A = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: false, defval: '' });
    const hi = A.slice(0, 12).findIndex(r => r.some(c => PIMP_COLS[0][1].test(String(c).trim())));
    if (hi < 0) continue;
    const H = A[hi].map(c => String(c).trim()),
      col = {};
    PIMP_COLS.forEach(([k, re]) => {
      const i = H.findIndex(h => re.test(h));
      if (i >= 0) col[k] = i;
    });
    const note = H.findIndex(h => /비고/.test(h));
    const rows = A.slice(hi + 1)
      .filter(r => hasName(exactName(r[col.name])) && !(note >= 0 && /^예\s*:/.test(String(r[note]).trim())))
      .map(r => {
        const g = k => (col[k] == null ? '' : exactName(r[col[k]]));
        const f = {};
        ['jumin', 'org', 'tel', 'bank', 'acct', 'addr', 'email'].forEach(k => (f[k] = g(k)));
        if (f.jumin) {
          const d = f.jumin.replace(/\D/g, '');
          f.jumin = d.length === 13 ? d.slice(0, 6) + '-' + d.slice(6) : f.jumin;
        }
        return { name: g('name'), role: /보조/.test(g('role')) ? '보조강사' : g('role') ? '주강사' : '', f };
      });
    return { sheet: sn, rows, cols: Object.keys(col) };
  }
  throw new Error('「이름」(또는 성명) 머리글이 있는 시트를 찾지 못했습니다');
}
// 명단과 맞춰 처리 정하기
function pimpPlan(rows, b) {
  const P = poolPeople(),
    F = ['jumin', 'org', 'tel', 'bank', 'acct', 'addr'];
  return rows.map((x, i) => {
    const j = x.f.jumin.replace(/\D/g, '');
    let p = j.length === 13 ? P.find(q => q.key === 'j' + j) : null;
    if (!p) {
      const same = P.filter(q => q.name === x.name);
      const t4 = pimpTel4(x.f.tel);
      p = same.find(q => t4 && pimpTel4(q.best.tel) === t4) || (same.length === 1 && (!t4 || !pimpTel4(same[0].best.tel)) ? same[0] : null);
    }
    const fill = [],
      diff = [];
    if (p)
      F.forEach(f => {
        const v = x.f[f];
        if (!v) return;
        if (!p.best[f]) fill.push(f);
        else if (v.replace(/\s/g, '') !== String(p.best[f]).replace(/\s/g, '')) diff.push(f);
      });
    const tag = !!p && !p.biz.includes(b);
    const st = !p ? 'new' : diff.length ? 'diff' : fill.length ? 'fill' : tag ? 'tag' : 'same';
    const nameTaken = !p && P.some(q => q.key === 'n' + x.name);
    const key = p ? p.key : j.length === 13 ? 'j' + j : 'n' + x.name + (nameTaken ? '#' + (pimpTel4(x.f.tel) || i) : '');
    return { i, x, p, key, st, fill, diff, pick: {}, on: st !== 'same' };
  });
}
const PIMP_ST = {
  new: ['새로 추가', 'new'],
  fill: ['빈칸 채움', 'fill'],
  diff: ['값 다름', 'dif'],
  tag: ['사업 표시 추가', 'fill'],
  same: ['변화 없음', 'same']
};
const PIMP_L = { jumin: '개인식별번호', org: '소속', tel: '연락처', bank: '은행', acct: '계좌', addr: '주소' };
function pimpDraw() {
  const d = $('tmDlg'),
    R = PIMP.rows,
    n = st => R.filter(r => r.st === st).length,
    on = R.filter(r => r.on).length;
  d.querySelector('#piSum').innerHTML = ['new', 'fill', 'diff', 'tag', 'same']
    .filter(s => n(s))
    .map(s => `<span class="pi-c">${PIMP_ST[s][0]} <b>${n(s)}</b></span>`)
    .join('');
  d.querySelector('#piBody').innerHTML =
    R.map(r => {
      const what =
        r.st === 'new'
          ? Object.keys(PIMP_L)
              .filter(f => r.x.f[f])
              .map(f => PIMP_L[f])
              .join(' · ') || '이름만'
          : r.st === 'same'
            ? '<span class="muted">명단과 같음</span>'
            : [
                ...r.fill.map(f => `${PIMP_L[f]} 채움`),
                ...r.diff.map(f => `${PIMP_L[f]} ${esc(pimpMask(f, r.p.best[f]))} → ${esc(pimpMask(f, r.x.f[f]))}`),
                ...(r.st === 'tag' ? ['활동 사업 표시'] : [])
              ].join('<br>');
      const act = r.diff.length
        ? r.diff
            .map(
              f =>
                `<select data-pip="${r.i}|${f}" aria-label="${eAttr(r.x.name)} ${PIMP_L[f]}"><option value="">${PIMP_L[f]}: 명단 값 그대로</option><option value="x"${r.pick[f] ? ' selected' : ''}>${PIMP_L[f]}: 엑셀 값으로</option></select>`
            )
            .join('')
        : `<span class="pi-t ${PIMP_ST[r.st][1]}">${PIMP_ST[r.st][0]}</span>`;
      return `<tr${r.on ? '' : ' class="off"'}><td><input type="checkbox" data-pic="${r.i}"${r.on ? ' checked' : ''} aria-label="${eAttr(r.x.name)} 반영"></td><td><b>${esc(r.x.name)}</b></td><td>${esc(r.x.role)}</td><td>${what}</td><td>${act}</td></tr>`;
    }).join('') || '<tr><td colspan="5">불러올 강사가 없습니다</td></tr>';
  d.querySelector('#piOk').textContent = on ? `${on}명 반영` : '반영할 강사 없음';
}
async function poolImpFile(f) {
  if (!f) return;
  if (!poolEditOk()) return alert('열람 전용 계정은 불러올 수 없습니다.');
  let parsed;
  try {
    parsed = pimpParse(await f.arrayBuffer());
  } catch (e) {
    return alert('인력 명단을 읽지 못했습니다: ' + (e.message || e));
  }
  const bizs = BIZ.filter(x => x.on && poolCan(x.key));
  if (!bizs.length) return alert('불러올 수 있는 사업이 없습니다.');
  const b0 = bizs.some(x => x.key === biz) ? biz : bizs[0].key;
  PIMP = { file: f.name, parsed, b: b0, rows: pimpPlan(parsed.rows, b0) };
  const d = dlgGet('tmDlg', 'tidy pimpd');
  d.setAttribute('aria-labelledby', 'piTitle');
  d.innerHTML = `<h3 id="piTitle">인력 명단 불러오기 <small>${esc(f.name)} · 강사 ${parsed.rows.length}명</small></h3>
    <div class="pi-top"><label for="piBiz">활동 사업</label><select id="piBiz">${bizs.map(x => `<option value="${eAttr(x.key)}"${x.key === b0 ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
      <span class="st-src">불러온 강사는 공용 강사 명단(전체)에 들어가고, 이 사업이 활동 사업으로 표시됩니다</span></div>
    <div class="pi-sum" id="piSum"></div>
    <div class="pi-wrap" tabindex="0" role="region" aria-label="불러올 강사"><table class="pi-t"><colgroup><col style="width:44px"><col style="width:14%"><col style="width:11%"><col><col style="width:30%"></colgroup><thead><tr><th><input type="checkbox" id="piAll" aria-label="모두 고르기"></th><th>이름</th><th>구분</th><th>내용</th><th>처리</th></tr></thead><tbody id="piBody"></tbody></table></div>
    <div class="td-act"><span class="st-src">개인식별번호 · 계좌 · 통장 사본 · 서명은 불러온 뒤 명단에서 직접 넣어요</span><span style="flex:1"></span><button type="button" class="ghost" id="piNo">취소</button><button type="button" id="piOk">반영</button></div>`;
  const q = s => d.querySelector(s);
  q('#piBiz').onchange = () => {
    PIMP.b = q('#piBiz').value;
    PIMP.rows = pimpPlan(PIMP.parsed.rows, PIMP.b);
    pimpDraw();
  };
  q('#piAll').onchange = () => {
    PIMP.rows.forEach(r => (r.on = q('#piAll').checked));
    pimpDraw();
  };
  q('#piBody').onchange = e => {
    const t = e.target;
    if (t.dataset.pic != null) PIMP.rows[+t.dataset.pic].on = t.checked;
    if (t.dataset.pip) {
      const [i, f] = t.dataset.pip.split('|');
      PIMP.rows[+i].pick[f] = t.value === 'x';
    }
    pimpDraw();
  };
  q('#piNo').onclick = () => {
    d.close();
    PIMP = null;
  };
  q('#piOk').onclick = () => pimpApply(q('#piOk'));
  pimpDraw();
  if (!d.open) d.showModal();
}
function pimpApply(btn) {
  const R = PIMP.rows.filter(r => r.on);
  if (!R.length) return;
  const bn = bizCfg(PIMP.b).name,
    c = st => R.filter(r => r.st === st).length;
  const lines = [
    c('new') && `새로 추가 ${c('new')}명`,
    c('fill') && `빈칸 채움 ${c('fill')}명`,
    c('diff') && `값 다름 ${c('diff')}명(엑셀 값으로 고른 칸만 바뀜)`,
    c('tag') && `사업 표시만 추가 ${c('tag')}명`
  ].filter(Boolean);
  if (!confirm(`공용 강사 명단에 ${R.length}명을 반영할까요?\n활동 사업: ${bn}\n\n${lines.join('\n')}`)) return;
  busyBtn(btn, '저장 중…');
  const D = { ...POOL.data },
    at = Date.now();
  R.forEach(r => {
    const k = 'imp:' + PIMP.b + '|' + r.key,
      old = (D[k] && D[k].f) || {},
      f = {};
    ROS_F.forEach(([x]) => {
      const v = r.x.f[x];
      const take = !r.p || r.fill.includes(x) || (r.diff.includes(x) && r.pick[x]);
      f[x] = take && v ? v : old[x] || '';
    });
    D[k] = { key: r.key, name: r.x.name, f, at, role: r.x.role, email: r.x.f.email || '' };
  });
  poolSet(D);
  const n = R.length,
    d = $('tmDlg');
  setTimeout(() => {
    d.close();
    PIMP = null;
    rosView = 'all';
    render();
    showMsg(`인력 명단에서 ${n}명을 공용 강사 명단에 반영했습니다 · 활동 사업 ${bn}`);
  }, 250);
}
onPaper('click', '[data-act="poolImp"]', 'edit', () => $('poolImpFile').click());
document.addEventListener('change', e => {
  if (e.target && e.target.id === 'poolImpFile') {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    poolImpFile(f);
  }
});
