/* =====================================================================
   강사 · 학교 · 기관 검색(sr…, 기안 상자 줄 오른쪽): 찾을 자료 모으기(srIndex) → 찾기(srFind) → 목록(srDrop) → 이동(srGo)
   ===================================================================== */
// 강사·학교·기관 검색 (기안 상자 줄 오른쪽): 지금 사업 구분의 모든 수기 기안(명부·달별 수업)과 처리 현황 기록(강사료)을 찾아
// 강사 / 학교·기관(수업의 학교명, 기안 이름)으로 나눠 보여 주고, 누르면 그 기안의 명부·그 달 수업(기록만 있으면 처리 현황)으로 이동
// 화면 상태: q 찾는 글 · open 결과 목록 열림
const SR = { q: '', open: false };
function srIndex() {
  const P = new Map(),
    S = new Map(),
    nm = v => String(v ?? '').trim();
  const cell = (M, key, gian) => {
    let o = M.get(key);
    if (!o) M.set(key, (o = { key, g: new Map() }));
    let gg = o.g.get(gian);
    if (!gg) o.g.set(gian, (gg = { man: false, ym: new Map() }));
    return gg;
  };
  const ymc = (gg, ym) => {
    let c = gg.ym.get(ym);
    if (!c) gg.ym.set(ym, (c = { mAmt: 0, hAmt: 0, hist: false, cnt: 0 }));
    return c;
  };
  if (typeof wsReady !== 'undefined' && wsReady)
    wsBizList().forEach(w => {
      const W = w.id === wsets.cur ? work : w.work;
      if (!W) return;
      (W.roster || []).forEach(r => {
        if (hasName(r.name)) cell(P, nm(r.name), w.name).man = true;
      });
      Object.entries(W.lessons || {}).forEach(([ym, L]) =>
        (L || []).forEach(x => {
          if (!lesHas(x)) return;
          const c = lesCalc(x);
          if (hasName(x.name)) {
            const a = cell(P, nm(x.name), w.name);
            a.man = true;
            ymc(a, ym).mAmt += c.tot;
          }
          if (c.hasSub) {
            const b = cell(P, nm(x.sName), w.name);
            b.man = true;
            ymc(b, ym).mAmt += c.sTot;
          }
          if (nm(x.school)) {
            const sc = cell(S, nm(x.school), w.name);
            sc.man = true;
            ymc(sc, ym).cnt++;
          }
        })
      );
      const gg = cell(S, w.name, w.name);
      gg.man = true;
      gg.isGian = true;
    });
  try {
    if (HIST)
      Object.values(HIST.groups).forEach(g => {
        if (g.biz !== biz || g.part !== 'lec') return;
        Object.entries(g.specs || {}).forEach(([gn, sp]) => {
          (sp.rows || []).forEach(r => {
            if (!hasName(r.name)) return;
            const c = ymc(cell(P, nm(r.name), gn), g.ym);
            c.hist = true;
            c.hAmt += +r.amt || 0;
          });
          (sp.lines || []).forEach(l => {
            if (nm(l.school)) ymc(cell(S, nm(l.school), gn), g.ym).cnt++;
          });
          const gc = cell(S, gn, gn);
          gc.isGian = true;
          ymc(gc, g.ym);
        });
      });
  } catch (er) {}
  return { P, S };
}
function srMonths(yms) {
  const ms = [...new Set(yms)].sort();
  if (!ms.length) return '';
  const idx = k => +k.slice(0, 4) * 12 + +k.slice(5) - 1,
    run = ms.every((k, i) => !i || idx(k) - idx(ms[i - 1]) === 1);
  return run && ms.length > 2 ? `${+ms[0].slice(5)}~${+ms[ms.length - 1].slice(5)}월` : ms.map(k => +k.slice(5)).join('·') + '월';
}
function srFind() {
  const q = SR.q.trim().toLowerCase();
  if (!q) return { P: [], S: [] };
  const { P, S } = srIndex();
  const sum = o => {
    let yms = [],
      amt = 0,
      cnt = 0,
      last = '',
      lastG = '';
    o.g.forEach((gg, gn) =>
      gg.ym.forEach((c, ym) => {
        yms.push(ym);
        amt += c.hist ? c.hAmt : c.mAmt;
        cnt += c.cnt;
        if (ym >= last) {
          last = ym;
          lastG = gn;
        }
      })
    );
    return { ...o, gians: [...o.g.keys()], yms, amt, cnt, last, lastG: lastG || [...o.g.keys()][0] };
  };
  const hit = o => o.key.toLowerCase().includes(q);
  const sortF = (a, b) => (b.last || '').localeCompare(a.last || '') || a.key.localeCompare(b.key, 'ko');
  return { P: [...P.values()].filter(hit).map(sum).sort(sortF), S: [...S.values()].filter(hit).map(sum).sort(sortF) };
}
function srDrop() {
  const { P, S } = srFind(),
    MAX = 8;
  const chips = (o, k) =>
    o.gians
      .map(g => `<button type="button" class="sr-g" data-srk="${k}" data-key="${eAttr(o.key)}" data-srg="${eAttr(g)}">${esc(g)}</button>`)
      .join('');
  const row = (o, k, meta) =>
    `<div class="sr-row" data-srk="${k}" data-key="${eAttr(o.key)}" data-srg="${eAttr(o.lastG)}"><span class="sr-n">${esc(o.key)}</span><span class="sr-gs">${chips(o, k)}</span><span class="sr-m">${meta}</span></div>`;
  const pm = o => [srMonths(o.yms), o.amt ? fmtN(o.amt) + '원' : o.yms.length ? '' : '명부만'].filter(Boolean).join(' · ');
  const sm = o => [srMonths(o.yms), o.cnt ? `수업 ${o.cnt}건` : ''].filter(Boolean).join(' · ') || '기안';
  const more = n => (n > MAX ? `<div class="sr-more">외 ${n - MAX}개 — 검색어를 더 넣어 보세요</div>` : '');
  if (!P.length && !S.length) return `<div class="sr-dd"><div class="sr-empty">「${esc(SR.q.trim())}」을(를) 찾지 못했습니다</div></div>`;
  return (
    `<div class="sr-dd">${
      P.length
        ? `<div class="sr-cap">강사 ${P.length}명</div>${P.slice(0, MAX)
            .map(o => row(o, 'p', pm(o)))
            .join('')}${more(P.length)}`
        : ''
    }` +
    `${
      S.length
        ? `<div class="sr-cap">학교·기관 ${S.length}곳</div>${S.slice(0, MAX)
            .map(o => row(o, 's', sm(o)))
            .join('')}${more(S.length)}`
        : ''
    }</div>`
  );
}
function srMark(kind, key) {
  setTimeout(() => {
    const sel = kind === 'ros' ? '#eRos input[data-t="ros"][data-f="name"]' : '#paper input[data-t="les"]';
    const fs = kind === 'ros' ? ['name'] : ['name', 'sName', 'school'];
    const trs = [...document.querySelectorAll(sel)].filter(i => fs.includes(i.dataset.f) && i.value.trim() === key).map(i => i.closest('tr'));
    [...new Set(trs)].forEach(tr => tr && tr.classList.add('sr-hit'));
    if (trs[0]) trs[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, 80);
}
function srGo(k, key, gian) {
  SR.open = false;
  GB.open = false;
  const { P, S } = srIndex(),
    o = (k === 'p' ? P : S).get(key),
    gg = o && o.g.get(gian);
  const e = gianEntries().find(x => x.name === gian);
  const ymsOf = gg ? [...gg.ym.keys()].sort() : [];
  if (e && e.man && gg && (gg.man || gg.isGian)) {
    // 수기 기안이 있으면 수기 입력 화면으로
    const W = e.man.id === wsets.cur ? work : e.man.work;
    const lesYms = Object.keys(W.lessons || {})
      .filter(ym =>
        (W.lessons[ym] || []).some(x =>
          k === 'p' ? [x.name, x.sName].some(v => String(v ?? '').trim() === key) : String(x.school ?? '').trim() === key
        )
      )
      .sort();
    const view = k === 'p' ? 'ros' : 'les';
    editView = view;
    lsSet('editView', editView);
    if (k === 'p') ROS.view = 'cur';
    if (mode !== 'edit') {
      const r = document.querySelector('#modes input[value="edit"]');
      if (r) {
        r.checked = true;
        r.dispatchEvent(new Event('change'));
      }
    }
    gianOpenEntry(gian, 'man');
    if (k === 's' && lesYms.length) {
      work.ym = lesYms[lesYms.length - 1];
      saveWork();
    }
    render();
    if (!(gg.isGian && k === 's' && !lesYms.length)) srMark(view, key);
    showMsg(
      k === 'p'
        ? `「${gian}」 강사 명부에서 ${key} 줄을 표시했습니다.`
        : lesYms.length
          ? `「${gian}」 ${+work.ym.slice(5)}월 수업에서 ${key} 줄을 표시했습니다.`
          : `「${gian}」을(를) 열었습니다.`
    );
    return;
  }
  // 처리 현황 기록에만 있으면 그 달 처리 현황에서 기안 명세를 펼침
  const hy = ymsOf.length ? ymsOf[ymsOf.length - 1] : '';
  if (hy) {
    STAT.ym = hy;
    STAT.openG.add(gian);
  }
  const r = document.querySelector('#modes input[value="stat"]');
  if (r) {
    r.checked = true;
    r.dispatchEvent(new Event('change'));
  }
  render();
  showMsg(`${key}: 수기 입력 자료가 없어 처리 현황 ${hy ? +hy.slice(5) + '월 ' : ''}「${gian}」 기록을 펼쳤습니다.`);
}
$('gianBar').addEventListener('input', e => {
  if (e.target.id !== 'srQ') return;
  SR.q = e.target.value;
  SR.open = true;
  GB.open = false;
  const pos = e.target.selectionStart;
  draftBar();
  const si = $('srQ');
  if (si && si !== e.target) {
    si.focus();
    si.setSelectionRange(pos, pos);
  }
});
$('gianBar').addEventListener('focusin', e => {
  if (e.target.id !== 'srQ') return;
  if (!HIST)
    histLoad()
      .then(() => {
        if (SR.open) draftBar();
      })
      .catch(() => {});
  if (SR.q.trim() && !SR.open) {
    SR.open = true;
    const box = e.target.parentElement;
    box.querySelectorAll('.sr-dd').forEach(x => x.remove());
    box.insertAdjacentHTML('beforeend', srDrop());
  }
}); // 칸은 그대로 두고 목록만 (다시 그리면 입력이 끊김)
$('gianBar').addEventListener('keydown', e => {
  if (e.target.id !== 'srQ') return;
  if (e.key === 'Escape') {
    SR.open = false;
    draftBar();
  }
  if (e.key === 'Enter') {
    const r = $('gianBar').querySelector('.sr-row');
    if (r) srGo(r.dataset.srk, r.dataset.key, r.dataset.srg);
  }
});
$('gianBar').addEventListener('click', e => {
  const x = e.target.closest('.sr-g,.sr-row');
  if (!x) {
    if (SR.open && !e.target.closest('.sr')) {
      SR.open = false;
      draftBar();
    }
    return;
  }
  srGo(x.dataset.srk, x.dataset.key, x.dataset.srg);
});
// 바깥을 누르면 닫기: 검색 목록 → 기안 목록(22c) 순서로 등록(이 순서를 바꾸지 않음)
document.addEventListener('click', e => {
  if (SR.open && !e.target.closest('#gianBar .sr')) {
    SR.open = false;
    draftBar();
  }
});
document.addEventListener('click', e => {
  if (GB.open && !e.target.closest('#gianBar')) {
    GB.open = false;
    GB.menu = '';
    draftBar();
  }
});
