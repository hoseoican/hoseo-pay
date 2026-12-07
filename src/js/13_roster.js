/* --- 강사 명부: 이 기안 명부 / 전체 명부(지금 사업 구분의 모든 수기 기안을 한 사람당 한 줄로) ---
   기안끼리는 따로 둠: 「이 기안 명부」에서 고치면 그 기안만. 「전체 명부」에서 고치면 그 강사가 든 모든 기안에 함께 반영 */
var rosView = 'cur',
  rosQ = '',
  rosSel = '';
function raRender(el) {
  const pos = el.selectionStart;
  render();
  const q = $('raQ');
  if (q) {
    q.focus();
    q.setSelectionRange(pos, pos);
  }
}
document.addEventListener('compositionend', e => {
  if (e.target && e.target.id === 'raQ') {
    rosQ = e.target.value;
    raRender(e.target);
  }
});
const ROS_F = [
  ['jumin', '개인식별번호'],
  ['org', '소속'],
  ['tel', '연락처'],
  ['bank', '은행명'],
  ['acct', '계좌번호'],
  ['addr', '주소']
];
function rosKey(r) {
  const j = String(r.jumin || '').replace(/\D/g, '');
  return j.length === 13 ? 'j' + j : 'n' + exactName(r.name);
}
function rosAll() {
  const m = new Map();
  (typeof wsReady !== 'undefined' && wsReady ? wsBizList() : []).forEach(w =>
    (w.work.roster || []).forEach(r => {
      if (!hasName(r.name)) return;
      let k = rosKey(r);
      if (k[0] === 'n' && !m.has(k)) {
        const hit = [...m.values()].find(p => p.name === exactName(r.name) && p.key[0] === 'j');
        if (hit) k = hit.key;
      } // 주민번호 없는 같은 이름 → 주민번호 있는 사람에 붙임
      if (k[0] === 'j' && !m.has(k) && m.has('n' + exactName(r.name))) {
        const p = m.get('n' + exactName(r.name));
        m.delete(p.key);
        p.key = k;
        m.set(k, p);
      }
      const p = m.get(k) || { key: k, name: exactName(r.name), vals: {}, gians: [], refs: [] };
      ROS_F.forEach(([f]) => {
        const v = exactName(r[f]);
        if (v) {
          p.vals[f] = p.vals[f] || new Map();
          p.vals[f].set(v, (p.vals[f].get(v) || 0) + 1);
        }
      });
      if (!p.gians.includes(w.name)) p.gians.push(w.name);
      p.refs.push({ w, r });
      m.set(k, p);
    })
  );
  const out = [...m.values()];
  out.forEach(p => {
    p.best = {};
    p.diff = [];
    ROS_F.forEach(([f]) => {
      const mv = p.vals[f];
      if (!mv) {
        p.best[f] = '';
        return;
      }
      const arr = [...mv.entries()].sort((a, b) => b[1] - a[1]);
      p.best[f] = arr[0][0];
      if (arr.length > 1) p.diff.push(f);
    });
    p.blank = ['jumin', 'tel', 'bank', 'acct'].filter(f => !p.best[f]);
  });
  return out.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}
function rosAllHtml() {
  const all = rosAll(),
    mask = $('eSec').checked,
    q = rosQ.trim();
  const list = all.filter(p => !q || p.name.includes(q) || p.gians.some(g => g.includes(q)));
  const nBlank = all.filter(p => p.blank.length).length,
    nDiff = all.filter(p => p.diff.length).length;
  const mAcct = v => (mask && v ? v.replace(/\d(?=[\d-]{4})/g, '*') : v);
  const row = p => {
    const stt = p.diff.length
      ? `<span class="ra-w">${p.diff.map(f => ROS_F.find(x => x[0] === f)[1]).join('·')} 다름</span>`
      : p.blank.length
        ? `<span class="ra-b">빈칸 ${p.blank.length}</span>`
        : '<span class="ra-ok">완료</span>';
    return `<tr class="${p.key === rosSel ? 'on' : ''}${p.diff.length ? ' diff' : ''}" data-rall="${eAttr(p.key)}"><td><b>${esc(p.name)}</b></td><td>${p.best.jumin ? esc(showJumin(p.best.jumin.replace(/\D/g, ''), mask)) : '<span class="ra-b">없음</span>'}</td><td>${esc(p.best.org) || '<span class="ra-b">없음</span>'}</td><td>${esc(p.best.tel) || '<span class="ra-b">없음</span>'}</td><td>${p.best.bank || p.best.acct ? esc(`${p.best.bank} ${mAcct(p.best.acct)}`) : '<span class="ra-b">없음</span>'}</td><td class="ra-ad" title="${eAttr(p.best.addr || '')}">${esc(p.best.addr) || '<span class="ra-b">없음</span>'}</td><td>${p.gians.map(g => `<span class="ra-g">${esc(g)}</span>`).join(' ')}</td><td>${stt}</td></tr>`;
  };
  let ed = '';
  const sp = all.find(p => p.key === rosSel);
  if (sp) {
    const fld = ([f, l]) => {
      const opts = sp.vals[f] ? [...sp.vals[f].keys()] : [];
      return `<label>${l}${opts.length > 1 ? ` <select data-rpick="${f}">${opts.map(v => `<option${v === sp.best[f] ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>` : ''}<input data-rf="${f}" value="${eAttr(sp.best[f])}"${f === 'addr' ? ' class="ra-addr"' : ''} autocomplete="off"></label>`;
    };
    ed = `<div class="ra-ed"><div class="ra-eh"><b>${esc(sp.name)} 고치기</b><span class="st-src">저장하면 소속 기안 ${sp.gians.length}곳(${esc(sp.gians.join(', '))}) 명부에 함께 반영</span><span style="flex:1"></span><button type="button" class="ghost" data-rclose="1">닫기</button><button type="button" data-rsave="1">저장</button></div>
      <div class="ra-ef">${ROS_F.map(fld).join('')}</div>${sp.diff.length ? '<div class="st-src" style="margin-top:6px">값이 다른 칸은 목록에서 맞는 값을 고르면 입력 칸에 들어갑니다.</div>' : ''}</div>`;
  }
  return `<div class="ra-top"><span class="st-src">${all.length}명 · 빈칸 있음 ${nBlank} · 정보 다름 ${nDiff}</span><input type="search" id="raQ" placeholder="이름·기안 찾기" value="${eAttr(rosQ)}" autocomplete="off"></div>
    ${ed}<div class="escroll"><table class="data ra-t"><thead><tr><th>이름</th><th>개인식별번호</th><th>소속</th><th>연락처</th><th>은행·계좌</th><th>주소</th><th>소속 기안</th><th>상태</th></tr></thead><tbody>${list.map(row).join('') || '<tr><td colspan="8">강사가 없습니다</td></tr>'}</tbody></table></div>`;
}
function rosAllSave() {
  const p = rosAll().find(x => x.key === rosSel);
  if (!p) return;
  const v = {};
  document.querySelectorAll('#paper input[data-rf]').forEach(i => {
    v[i.dataset.rf] = i.value.trim();
  });
  const ch = ROS_F.filter(([f]) => (v[f] || '') !== (p.best[f] || '') || p.diff.includes(f));
  if (!ch.length) {
    $('msg').textContent = '바뀐 내용이 없습니다.';
    return;
  }
  if (!confirm(`${p.name} 강사의 ${ch.map(x => x[1]).join('·')}을(를) 소속 기안 ${p.gians.length}곳(${p.gians.join(', ')}) 명부에 함께 반영할까요?`))
    return;
  const btn = document.querySelector('#paper [data-rsave]');
  if (btn) {
    busyBtn(btn);
  }
  p.refs.forEach(({ r }) => {
    ch.forEach(([f]) => {
      r[f] = v[f] || '';
    });
  });
  if (v.jumin) rosSel = rosKey({ jumin: v.jumin, name: p.name });
  saveWork();
  wsetsPersist();
  setTimeout(() => {
    render();
    showMsg(`${p.name} 강사 정보를 저장했습니다 · 기안 ${p.gians.length}곳에 반영`);
  }, 250);
}
// 이 기안 명부: 전체 명부에서 가져오기(이름을 고르면 빈칸을 채우거나 새로 추가)
// 가져오기·빈칸 채우기용 사람 목록: 수기 기안 명부(전체 명부) + 엑셀 기안 「강사 정보」 시트 + 등록한 지급신청서 (지금 사업 구분, 읽기만)
// 주민번호 13자리가 같으면 같은 사람. 주민번호 없는 기록은 같은 이름의 주민번호 있는 사람이 한 명뿐이면 그 사람에 붙임. 값은 수기 명부 > 엑셀(최근 파일) > 신청서 순
// 엑셀 기안 파일의 「강사 정보」 읽은 결과를 기억(기안 id → 파일 시각이 같으면 다시 읽지 않음). 파일을 바꾸면 draftAdd 가 지움
const rosXlsCache = new Map();
async function rosXlsRoster(d) {
  const sig = `${d.fname || ''}|${d.at || ''}`,
    c = rosXlsCache.get(d.id);
  if (c && c.sig === sig) return c.ros;
  const buf = await idb.get('dbuf:' + d.id);
  if (!buf) return null;
  const { ros } = lesImpParse(XLSX.read(buf, { type: 'array' }));
  rosXlsCache.set(d.id, { sig, ros });
  return ros;
}
async function rosPeople() {
  const recs = [];
  rosAll().forEach(p => recs.push({ name: p.name, src: '수기', rank: 0, at: '', f: { ...p.best }, gians: p.gians }));
  for (const d of drafts.filter(x => x.biz === biz)) {
    try {
      const ros = await rosXlsRoster(d);
      if (!ros) continue;
      ros.forEach(r =>
        recs.push({
          name: r.name,
          src: '엑셀',
          rank: 1,
          at: d.at || '',
          f: { jumin: r.jumin, org: r.org || '', tel: r.tel, bank: r.bank, acct: r.acct, addr: r.addr },
          gians: [d.name]
        })
      );
    } catch (e) {
      console.error(e);
    }
  }
  try {
    bizApps().forEach(a =>
      recs.push({
        name: a.name,
        src: '신청서',
        rank: 2,
        at: '',
        f: { jumin: a.jumin, org: a.org || '', tel: a.tel, bank: a.bank, acct: a.acct, addr: a.addr },
        gians: []
      })
    );
  } catch (e) {}
  const P = [],
    byKey = new Map(),
    noJ = [];
  recs.forEach(r => {
    r.name = exactName(r.name);
    if (!hasName(r.name)) return;
    const j = String(r.f.jumin || '').replace(/\D/g, '');
    r.f.jumin = j;
    if (j.length === 13) {
      const k = 'j' + j;
      let p = byKey.get(k);
      if (!p) {
        p = { key: k, name: r.name, rs: [] };
        byKey.set(k, p);
        P.push(p);
      }
      p.rs.push(r);
    } else noJ.push(r);
  });
  noJ.forEach(r => {
    const same = P.filter(p => p.name === r.name && p.key[0] === 'j');
    let p = same.length === 1 ? same[0] : byKey.get('n' + r.name);
    if (!p) {
      p = { key: 'n' + r.name, name: r.name, rs: [] };
      byKey.set(p.key, p);
      P.push(p);
    }
    p.rs.push(r);
  });
  P.forEach(p => {
    const rs = p.rs.slice().sort((a, b) => a.rank - b.rank || (b.at || '').localeCompare(a.at || ''));
    p.best = {};
    ROS_F.forEach(([f]) => {
      const r = rs.find(x => exactName(x.f[f]));
      p.best[f] = r ? exactName(r.f[f]) : '';
    });
    if (p.key[0] === 'j') p.best.jumin = p.key.slice(1);
    p.srcs = [...new Set(rs.filter(x => ROS_F.some(([f]) => exactName(x.f[f]))).map(x => x.src))];
    if (!p.srcs.length) p.srcs = [rs[0].src]; // 값을 준 곳만
    p.gians = [...new Set(rs.flatMap(x => x.gians || []))];
    p.blank = ['jumin', 'tel', 'bank', 'acct'].filter(f => !p.best[f]);
  });
  return P.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}
// 빈칸 자동 채우기: 이 기안 명부의 같은 이름(띄어쓰기까지) → 사람이 하나로 정해지면 빈칸만 채움, 동명이인(주민번호가 다른 사람 둘 이상)은 건너뜀
async function rosAutoFill(btn) {
  if (btn) {
    busyBtn(btn, '찾는 중…');
  }
  let P;
  try {
    P = await rosPeople();
  } finally {
    if (btn) {
      btn.textContent = '빈칸 자동 채우기';
      btn.disabled = false;
    }
  }
  const plan = [],
    amb = [],
    none = [],
    cnt = {};
  work.roster
    .filter(r => hasName(r.name))
    .forEach(r => {
      const blanks = ROS_F.map(([f]) => f).filter(f => !exactName(r[f]));
      if (!blanks.length) return;
      const nm = exactName(r.name),
        rj = String(r.jumin || '').replace(/\D/g, '');
      let c = P.filter(p => p.name === nm);
      if (rj.length === 13) c = c.filter(p => p.key === 'j' + rj);
      const wj = c.filter(p => p.key[0] === 'j');
      const pick = wj.length === 1 ? wj[0] : wj.length > 1 ? null : c.length === 1 ? c[0] : null;
      if (wj.length > 1) {
        amb.push(dn(nm));
        return;
      }
      const fill = pick ? blanks.filter(f => pick.best[f]) : [];
      if (!fill.length) {
        none.push(dn(nm));
        return;
      }
      fill.forEach(f => {
        cnt[f] = (cnt[f] || 0) + 1;
      });
      plan.push({ r, pick, fill });
    });
  let d = $('tmDlg');
  if (!d) {
    d = document.createElement('dialog');
    d.id = 'tmDlg';
    document.body.appendChild(d);
  }
  d.className = 'tidy rfill';
  const cntTxt = ROS_F.filter(([f]) => cnt[f])
    .map(([f, l]) => `${l} ${cnt[f]}`)
    .join(' · ');
  const nmList = A => (A.length ? esc(A.slice(0, 12).join(', ') + (A.length > 12 ? ` 외 ${A.length - 12}명` : '')) : '–');
  d.innerHTML = `<h3>이 기안 명부 빈칸 채우기 <small>${esc(tlName())} · ${work.roster.filter(r => hasName(r.name)).length}명</small></h3>
    <p class="td-sub">수기 기안 명부·엑셀 기안 「강사 정보」·등록한 지급신청서에서 이름이 띄어쓰기까지 같은 사람을 찾아, <b>비어 있는 칸만</b> 채웁니다(이미 적힌 칸은 그대로).</p>
    <div class="rf-l"><div><b class="rf-ok">채울 수 있음</b><span>${plan.length}명${cntTxt ? ` (${cntTxt})` : ''}</span></div>
      <div><b class="rf-amb">동명이인 — 직접 골라야 함</b><span>${amb.length}명 · ${nmList(amb)}</span></div>
      <div><b class="rf-no">찾지 못함</b><span>${none.length}명 · ${nmList(none)}</span></div></div>
    ${plan.length ? `<details class="rf-d"><summary>채울 사람 보기</summary><div>${plan.map(x => `<span>${esc(dn(x.r.name))} <small>${x.fill.map(f => ROS_F.find(y => y[0] === f)[1]).join('·')} ← ${esc(x.pick.srcs.join('·'))}</small></span>`).join('')}</div></details>` : ''}
    <div class="td-act"><span style="flex:1"></span><button type="button" class="ghost" id="tmNo">${plan.length ? '취소' : '닫기'}</button>${plan.length ? `<button type="button" id="tmOk">${plan.length}명 채우기</button>` : ''}</div>`;
  d.querySelector('#tmNo').onclick = () => d.close();
  const ok = d.querySelector('#tmOk');
  if (ok)
    ok.onclick = async () => {
      busyBtn(ok, '채우는 중…');
      await new Promise(r => setTimeout(r, 30));
      plan.forEach(x =>
        x.fill.forEach(f => {
          x.r[f] = x.pick.best[f];
        })
      );
      saveWork();
      d.close();
      render();
      showMsg(
        `명부 빈칸 ${plan.length}명 채움${cntTxt ? ` (${cntTxt})` : ''}` +
          (amb.length ? ` · 동명이인 ${amb.length}명은 「전체 명부에서 가져오기」로 고르세요` : '') +
          (none.length ? ` · 찾지 못함 ${none.length}명` : '')
      );
    };
  d.showModal();
}
async function rosPickOpen() {
  const all = await rosPeople();
  if (!all.length) {
    alert('전체 명부·엑셀 기안·지급신청서에 강사가 없습니다.');
    return;
  }
  let d = $('rpDlg');
  if (!d) {
    d = document.createElement('dialog');
    d.id = 'rpDlg';
    document.body.appendChild(d);
  }
  const draw = q => {
    const mine = new Map(work.roster.filter(r => hasName(r.name)).map(r => [exactName(r.name), r]));
    const l = all.filter(p => !q || p.name.includes(q));
    d.querySelector('.rp-l').innerHTML =
      l
        .map(p => {
          const m = mine.get(p.name),
            need = m && ROS_F.some(([f]) => !exactName(m[f]) && p.best[f]);
          return `<label><input type="checkbox" value="${eAttr(p.key)}"${m && !need ? ' disabled' : ''}>${esc(p.name)}<small>${m ? (need ? '이 기안에 있음 · 빈칸 채우기' : '이 기안에 있음') : esc(p.gians.join(', '))}${p.blank.length ? ' · 빈칸 ' + p.blank.length : ''} · ${esc(p.srcs.join('·'))}</small></label>`;
        })
        .join('') || '<div class="st-src" style="padding:8px">찾는 강사가 없습니다</div>';
  };
  d.innerHTML = `<h3>전체 명부에서 가져오기</h3><input type="search" class="rp-q" placeholder="이름 찾기" autocomplete="off"><div class="rp-l tm-list"></div><div class="tm-act"><span class="st-src">고른 강사의 개인식별번호·연락처·계좌·주소를 이 기안 명부에 넣습니다(이미 있는 칸은 그대로)</span><span style="flex:1"></span><button type="button" class="ghost" data-x="1">닫기</button><button type="button" data-ok="1">가져오기</button></div>`;
  d.id = 'rpDlg';
  d.className = 'rp';
  draw('');
  d.querySelector('.rp-q').oninput = e => draw(e.target.value.trim());
  d.querySelector('[data-x]').onclick = () => d.close();
  d.querySelector('[data-ok]').onclick = () => {
    const keys = [...d.querySelectorAll('.rp-l input:checked')].map(x => x.value);
    if (!keys.length) {
      d.close();
      return;
    }
    let add = 0,
      fill = 0;
    keys.forEach(k => {
      const p = all.find(x => x.key === k);
      if (!p) return;
      const r = work.roster.find(x => exactName(x.name) === p.name);
      if (r) {
        let c = false;
        ROS_F.forEach(([f]) => {
          if (!exactName(r[f]) && p.best[f]) {
            r[f] = p.best[f];
            c = true;
          }
        });
        if (c) fill++;
      } else {
        work.roster.push({ name: p.name, ...Object.fromEntries(ROS_F.map(([f]) => [f, p.best[f] || ''])) });
        add++;
      }
    });
    d.close();
    saveWork();
    render();
    showMsg(
      `전체 명부에서 ${add ? `${add}명 추가` : ''}${add && fill ? ' · ' : ''}${fill ? `${fill}명 빈칸 채움` : ''}${!add && !fill ? '가져올 내용이 없었습니다' : ''}.`
    );
  };
  d.showModal();
  d.querySelector('.rp-q').focus();
}
$('paper').addEventListener('click', e => {
  if (mode !== 'edit') return;
  const t = e.target.closest('[data-rosv],[data-rall],[data-rsave],[data-rclose],[data-act="rosPick"],[data-act="rosFill"]');
  if (!t) return;
  if (t.dataset.act === 'rosFill') {
    rosAutoFill(t);
    return;
  }
  if (t.dataset.rosv) {
    rosView = t.dataset.rosv;
    rosSel = '';
    render();
    return;
  }
  if (t.dataset.act === 'rosPick') {
    rosPickOpen();
    return;
  }
  if (t.dataset.rsave) {
    rosAllSave();
    return;
  }
  if (t.dataset.rclose) {
    rosSel = '';
    render();
    return;
  }
  if (t.dataset.rall) {
    rosSel = rosSel === t.dataset.rall ? '' : t.dataset.rall;
    render();
  }
});
$('paper').addEventListener('input', e => {
  if (e.target.id === 'raQ') {
    rosQ = e.target.value;
    if (e.isComposing) return;
    raRender(e.target);
  } // 한글 조합 중에는 다시 그리지 않음(자모가 따로 들어가는 문제) → 조합이 끝나면 그림
});
$('paper').addEventListener('change', e => {
  const s = e.target.closest && e.target.closest('[data-rpick]');
  if (!s) return;
  const i = document.querySelector(`#paper input[data-rf="${s.dataset.rpick}"]`);
  if (i) i.value = s.value;
});
