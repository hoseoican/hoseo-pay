/* =====================================================================
   처리 현황 동작: 바꾸기(달 · 지출 표시 · 재지급 구분 · 줄 옮기기) · 누르기 · 그 달 엑셀 저장 단추 · [하기]
   사용 현황표 기록 표와 워크북 만들기는 21b
   ===================================================================== */
/* --- 처리 현황: 바꾸기(달 · 지출 표시 · 재지급 구분 · 줄 옮기기) --- */
$('paper').addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'stYm') {
    STAT.ym = t.value;
    render();
    return;
  }
  if (mode !== 'stat') return;
  if (t.dataset.mvr !== undefined && STAT.move) {
    const i = +t.dataset.mvr;
    if (t.checked) STAT.move.sel.add(i);
    else STAT.move.sel.delete(i);
    render();
    return;
  }
  if (t.dataset.mvt && STAT.move) {
    STAT.move.to = t.value;
    render();
    if (t.value === '__new__') {
      const x = document.querySelector('[data-mvnew]');
      if (x) x.focus();
    }
    return;
  }
  if (t.dataset.mvnew && STAT.move) {
    STAT.move.nw = t.value;
    return;
  }
  if (t.dataset.bdate !== undefined) {
    STAT.payDate[t.dataset.bdate] = t.value;
    return;
  }
  if (t.dataset.rowkind !== undefined) {
    // 대표 지출일과 다른 날 지출한 사람: 재지급 / 정상(추가 지급)
    const H = await histLoad(),
      og = H.groups[histKey(biz, isFee() ? 'fee' : 'lec', STAT.ym)];
    const sp = og && og.specs[t.dataset.rowkind],
      r = sp && sp.rows[+t.dataset.ri];
    if (!r) return;
    const to = t.value === 'normal' ? '정상(추가 지급)' : '재지급';
    if (!confirm(`${dn(r.name)} (${dText(rowPd(sp, r))} 지출)을 「${to}」(으)로 바꿀까요?`)) {
      render();
      return;
    }
    r.payKind = t.value === 'normal' ? 'normal' : 'repay';
    await histSave();
    render();
    showMsg(`${dn(r.name)} 지출 구분을 「${to}」(으)로 바꿨습니다`);
    return;
  }
  if (t.dataset.rowpay !== undefined) {
    const H = await histLoad(),
      og = H.groups[histKey(biz, isFee() ? 'fee' : 'lec', STAT.ym)];
    const gk = t.dataset.rowpay,
      sp = og && og.specs[gk],
      r = sp && sp.rows[+t.dataset.ri];
    if (!r) return;
    specPaySync(sp);
    const pl0 = rowPlan(sp, r);
    r.paid = t.checked;
    r.payDate = t.checked ? pl0 || STAT.payDate[gk] || pdayDef() : '';
    specPaySync(sp);
    await histSave();
    render();
  }
});
onPaper('click', 'button,[data-open],[data-sm],[data-kpi]', 'stat', async t => {
  if (t.dataset.kpi !== undefined) {
    STAT.kpiOpen = !t.dataset.kpi || STAT.kpiOpen === t.dataset.kpi ? '' : t.dataset.kpi;
    render();
    return;
  }
  if (t.dataset.mvg !== undefined) {
    STAT.move = { gk: t.dataset.mvg, sel: new Set(t.dataset.mvi.split(',').filter(Boolean).map(Number)), to: (STAT.move && STAT.move.to) || '' };
    STAT.openG.add(t.dataset.mvg);
    render();
    return;
  }
  if (t.dataset.mvstart !== undefined) {
    STAT.move = { gk: t.dataset.mvstart, sel: new Set(), to: '' };
    render();
    return;
  }
  if (t.dataset.mvcancel) {
    STAT.move = null;
    render();
    return;
  }
  if (t.dataset.mvgo !== undefined) {
    statMoveGo(t);
    return;
  }
  if (t.dataset.dedv) {
    STAT.dedView = t.dataset.dedv;
    lsSet('statDedView', STAT.dedView);
    render();
    return;
  }
  if (t.dataset.sm) {
    STAT.ym = t.dataset.sm;
    render();
    return;
  }
  if (t.dataset.smy) {
    const y = +STAT.ym.slice(0, 4) + +t.dataset.smy;
    STAT.ym = `${y}-${STAT.ym.slice(5)}`;
    render();
    return;
  }
  if (t.dataset.tomanual) {
    histToManual();
    return;
  }
  const H = await histLoad(),
    part = isFee() ? 'fee' : 'lec',
    openYm = STAT.ym,
    og = H.groups[histKey(biz, part, openYm)];
  if (t.dataset.do) {
    statDo(t.dataset.dg || '', t.dataset.do);
    return;
  }
  if (t.dataset.ds) {
    // 진행 표 단계 칸: 직접 완료 표시 / 지우기
    const gk = t.dataset.dg || '',
      st = t.dataset.ds,
      nm = (statSteps().find(x => x[0] === t.dataset.ds) || [])[1] || '',
      g0 = H.groups[histKey(biz, part, STAT.ym)];
    if (!g0) return;
    const lab = `${ymText(STAT.ym)} 「${gianLabel(gk)}」 · ${nm}`,
      off = !!t.dataset.dv;
    if (t.dataset.dn) {
      // 대량청구 안 함: 지급 청구 세 단계를 「해당 없음」으로 / 표시 지우기(다른 단계의 완료 표시는 그대로)
      const who = `${ymText(STAT.ym)} 「${gianLabel(gk)}」`;
      if (
        !confirm(
          off
            ? `${who}\n「대량청구 안 함」 표시를 지울까요?`
            : `${who}\n대량청구 없이 처리하는 기안으로 표시할까요?\n일괄등록 · 지급신청서(증빙) · 인력 등록 칸이 「해당 없음」이 됩니다. 필요한 단계는 칸에 올려 [하기]로 할 수 있습니다.`
        )
      )
        return;
      busyBtn(t);
      g0.done = g0.done || {};
      const D = (g0.done[gk] = g0.done[gk] || {});
      NA_STEPS.forEach(k => {
        if (off) isNa(D[k]) && delete D[k];
        else if (!D[k]) D[k] = 'na:' + new Date().toISOString();
      });
      if (!Object.keys(D).length) delete g0.done[gk];
      await histSave();
      render();
      showMsg(`${who} ${off ? '「대량청구 안 함」 표시를 지웠습니다' : '대량청구 안 함으로 표시했습니다'}`);
      return;
    }
    if (
      !confirm(
        off ? `${lab}\n직접 넣은 완료 표시를 지울까요?` : `${lab}\n이 단계를 완료로 표시할까요? (이 프로그램에서 파일을 저장하지 않고 처리한 경우)`
      )
    )
      return;
    busyBtn(t);
    g0.done = g0.done || {};
    const D = (g0.done[gk] = g0.done[gk] || {});
    if (off) {
      delete D[st];
      if (!Object.keys(D).length) delete g0.done[gk];
    } else D[st] = new Date().toISOString();
    await histSave();
    render();
    showMsg(`${lab} ${off ? '완료 표시를 지웠습니다' : '완료로 표시했습니다'}`);
    return;
  }
  if (t.dataset.go) {
    const m = t.dataset.go;
    if (m !== 'hwp' && m !== 'edit') {
      if (bizApp() || srcHwp || (!wb && aiswLoaded && hwpUsable())) maybeApplyAisw();
      else maybeApplyInternalJump();
    }
    setMode(m);
    render();
    showJumpNote();
    return;
  }
  if (t.dataset.open) {
    STAT.ym = t.dataset.open;
    render();
    return;
  }
  if (!og) return;
  if (t.dataset.planall !== undefined || t.dataset.unplan !== undefined) {
    // 지출 예정일 지정 / 지우기 (미지출 줄만)
    const gk = t.dataset.planall ?? t.dataset.unplan,
      sp = og.specs[gk];
    if (!sp) return;
    specPaySync(sp);
    const un = sp.rows.filter(r => !rowPaid(sp, r));
    if (t.dataset.planall !== undefined) {
      const pl = specPlan(sp),
        d = STAT.payDate[gk] || (pl && pl.d) || pdayDef();
      if (!confirm(`${gianLabel(gk)}: 미지출 ${un.length}명의 지출 예정일을 ${dText(d)}(으)로 지정할까요?\n(지출 처리는 하지 않습니다)`)) return;
      busyBtn(t);
      un.forEach(r => {
        r.payDate = d;
      });
      await histSave();
      render();
      showMsg(`${ymText(openYm)} 「${gianLabel(gk)}」 미지출 ${un.length}명 지출 예정일 ${dText(d)}`);
    } else {
      const has = un.filter(r => r.payDate);
      if (!confirm(`${gianLabel(gk)}: 미지출 ${has.length}명의 지출 예정일을 지울까요?`)) return;
      busyBtn(t);
      has.forEach(r => {
        r.payDate = '';
      });
      await histSave();
      render();
    }
    return;
  }
  if (t.dataset.payplan !== undefined) {
    // 예정일대로 지출 처리: 예정일이 된 미지출 줄을 각자 적어 둔 예정일에 지출한 것으로
    const gk = t.dataset.payplan,
      sp = og.specs[gk];
    if (!sp) return;
    specPaySync(sp);
    const due = planDue(sp),
      days = [...new Set(due.map(r => r.payDate))].sort(),
      rest = sp.rows.filter(r => !rowJoint(r) && !rowPaid(sp, r)).length - due.length;
    if (!due.length) return;
    const dueNames = new Set(due.map(r => sameName(r.name))),
      tied = Object.entries(og.specs).flatMap(([k, o]) =>
        (o.rows || []).filter(r => r.jointBy === gk && dueNames.has(sameName(r.name))).map(() => k)
      ); // 이 기안에서 함께 지급한 다른 기안 줄
    if (
      !confirm(
        `${ymText(openYm)} 「${gianLabel(gk)}」\n예정일이 된 미지출 ${due.length}명을 예정일(${days.map(dText).join(', ')})에 지출한 것으로 표시할까요?\n\n실제 지출일이 다르면 [취소]를 누르고 명세에서 날짜를 고쳐 주세요.` +
          (rest ? `\n예정일이 없거나 아직 안 된 ${rest}명은 미지출로 남습니다.` : '') +
          (tied.length ? `\n함께 지급한 「${[...new Set(tied)].map(gianLabel).join(', ')}」 ${tied.length}명도 같이 지출 처리됩니다.` : '')
      )
    )
      return;
    busyBtn(t);
    due.forEach(r => {
      r.paid = true;
    });
    specPaySync(sp);
    await histSave();
    render();
    showMsg(`${ymText(openYm)} 「${gianLabel(gk)}」 ${due.length}명을 예정일대로 지출 처리했습니다.`);
    return;
  }
  if (t.dataset.payall !== undefined || t.dataset.unpayall !== undefined) {
    const gk = t.dataset.payall ?? t.dataset.unpayall,
      sp = og.specs[gk];
    if (!sp) return;
    specPaySync(sp);
    if (t.dataset.payall !== undefined) {
      const pl = specPlan(sp),
        d = STAT.payDate[gk] || (pl && pl.d) || pdayDef(),
        n = sp.rows.filter(r => !r.paid).length;
      if (!confirm(`${gianLabel(gk)}: 미지출 ${n}명을 ${dText(d)} 지출로 표시할까요?`)) return;
      busyBtn(t);
      sp.rows.forEach(r => {
        if (!r.paid) {
          r.paid = true;
          r.payDate = d;
        }
      });
    } else {
      const n = sp.rows.filter(r => r.paid).length;
      if (!confirm(`${gianLabel(gk)}: 지출로 표시한 ${n}명을 모두 미지출로 되돌릴까요?`)) return;
      busyBtn(t);
      sp.rows.forEach(r => {
        r.paid = false;
        r.payDate = '';
      });
    }
    specPaySync(sp);
    await histSave();
    render();
    return;
  }
  if (t.dataset.delspec !== undefined) {
    const gk = t.dataset.delspec;
    if (!og.specs[gk] || !confirm(`${ymText(openYm)} 「${gianLabel(gk)}」 지급 명세를 삭제할까요? (저장한 파일 기록은 그대로)`)) return;
    busyBtn(t, '삭제 중…');
    delete og.specs[gk];
    await histSave();
    render();
    return;
  }
  if (t.dataset.dl) {
    const f = og.files.find(x => x.id === t.dataset.dl),
      b = f && (await idb.get('hf:' + f.id).catch(() => null));
    if (!b) {
      alert('파일 내용을 찾지 못했습니다. 저장 파일 내용은 그 파일을 저장한 PC에만 남습니다(다른 PC에는 파일 이름 기록만 동기화됩니다).');
      return;
    }
    startDownload(b, f.name);
    $('msg').textContent = `「${f.name}」을(를) [다운로드] 폴더로 보냈습니다.`;
    return;
  }
  if (t.dataset.del) {
    const f = og.files.find(x => x.id === t.dataset.del);
    if (!f || !confirm(`「${f.name}」 기록을 삭제할까요?`)) return;
    og.files = og.files.filter(x => x !== f);
    await idb.del('hf:' + f.id).catch(() => {});
    await histSave();
    render();
    return;
  }
  if (t.dataset.delg) {
    if (
      !confirm(
        `${ymText(openYm)} ${isFee() ? '자문료' : '강사료'} 지급 명세(기안 ${Object.keys(og.specs).length}개)와 저장한 파일 ${og.files.length}개 기록을 모두 삭제할까요?`
      )
    )
      return;
    for (const f of og.files) await idb.del('hf:' + f.id).catch(() => {});
    delete H.groups[histKey(biz, part, openYm)];
    await histSave();
    render();
    return;
  }
  if (t.dataset.specx) await statXlsx(t, og);
});
// 요약 카드(청구액 · 공제 · 실지급액)를 키보드로 누르기
$('paper').addEventListener('keydown', e => {
  if (mode === 'stat' && (e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('div[data-kpi]')) {
    e.preventDefault();
    e.target.click();
  }
});

/* --- 그 달 엑셀 저장 단추: 강사료 = [사용 현황표 엑셀 저장](센터 양식), 자문료 = [이 달 명세 엑셀 저장](화면 명세와 같은 표) --- */
const statXlsxName = () => (isFee() ? '이 달 명세 엑셀 저장' : '사용 현황표 엑셀 저장');
async function statXlsx(btn, g) {
  if (typeof (isFee() ? XLSX : ExcelJS) === 'undefined') {
    alert('엑셀 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인하세요.');
    return;
  }
  const label = btn.textContent;
  busyBtn(btn);
  try {
    await new Promise(r => setTimeout(r, 400)); // 「저장 중…」이 눈에 보이게(파일이 작으면 바로 끝남)
    await (isFee() ? feeSpecSave(g) : ledgerSave(g));
  } catch (e) {
    alert(`저장하지 못했습니다. 다시 눌러 주세요.\n(${e.message || e})`);
  } finally {
    btn.textContent = label; // 화면을 다시 그리지 않으므로 단추를 되돌림
    btn.disabled = false;
  }
}
const statXlsxYm = g => `${g.ym.replace('-', '년')}월`;
async function ledgerSave(g) {
  const { buf, nL, nI } = await ledgerBook([g], g);
  const nm = `강사료_사용현황표_${bizName()}_${statXlsxYm(g)}.xlsx`;
  startDownload(new Blob([buf], { type: XLSX_MIME }), nm);
  showMsg(`「${nm}」(으)로 저장했습니다 · 강사료 ${nL}줄 · 보험료 ${nI}줄 · 공제 내역 시트 — [다운로드] 폴더(Ctrl+J)`);
}
async function feeSpecSave(g) {
  const all = specList(g).flatMap(([gk, sp]) => (specView(g, gk, sp).rows || []).map(y => ({ ...y, gk, xPd: rowPd(sp, y), xPaid: rowPaid(sp, y) }))); // 화면 명세와 같은 값(기안별)
  const ins = all.some(y => y.ins1 || y.ins2);
  const head = [
    '순번',
    '기안',
    '지출일자',
    '지출여부',
    '성명',
    '생년월일',
    '역할·구분',
    '프로그램',
    '청구액',
    '소득세',
    '지방소득세',
    ...(ins ? ['산재', '고용'] : []),
    '실지급액',
    '은행',
    '계좌번호',
    '산출 내역'
  ];
  const aoa = [
    [`${ymText(g.ym)} ${bizName()} 자문료 지급 명세`],
    [],
    head,
    ...all.map((y, i) => {
      const pd = y.xPd,
        paid = y.xPaid;
      return [
        i + 1,
        gianLabel(y.gk),
        pd ? dText(pd) : '',
        paid ? '지출' : '미지출',
        y.name,
        String(y.jumin).slice(0, 6),
        y.kind,
        y.prog || '',
        y.amt,
        y.it,
        y.lt,
        ...(ins ? [y.ins1, y.ins2] : []),
        y.net,
        y.bank,
        y.acct,
        y.detail
      ];
    })
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = head.map(h => ({ wch: h === '산출 내역' ? 60 : h === '프로그램' ? 30 : h === '기안' ? 18 : 11 }));
  const w = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(w, ws, '지급 명세');
  const wsD = XLSX.utils.aoa_to_sheet([[`${ymText(g.ym)} ${bizName()} 자문료 공제 내역`], [], ...dedAoa(g, ins)]);
  wsD['!cols'] = [{ wch: 24 }, ...DED_HEAD(ins).map(() => ({ wch: 13 }))];
  XLSX.utils.book_append_sheet(w, wsD, '공제 내역');
  const nm = `지급명세_${bizName()}_자문료_${statXlsxYm(g)}.xlsx`;
  startDownload(new Blob([XLSX.write(w, { type: 'array', bookType: 'xlsx' })], { type: XLSX_MIME }), nm);
  showMsg(`「${nm}」(으)로 저장했습니다 · ${all.length}명 — [다운로드] 폴더(Ctrl+J)`);
}

// 「진행」 표의 [하기] · [이어서 하기]: 그 기안 · 그 달 자료를 열고 그 단계 화면으로. 자료가 이 PC에 없으면(기록만 있는 달) 왜 못 여는지 알림
async function statDo(gk, step) {
  const ym = STAT.ym,
    name = (statSteps().find(x => x[0] === step) || [])[1] || '',
    go = () => {
      RV.rec = null;
      rvMode(step);
      showMsg(`「${gianLabel(gk)}」 ${ymText(ym)} · ${name} 화면입니다.`);
    };
  if (isFee() || gk === '지급신청서') {
    // 지급신청서 자료(자문료 · 신청서로 받는 강사료): 귀속 연월을 그 달로
    if (!bizApps().some(a => a.ym === ym && !!a.fee === isFee()))
      return showMsg(`${ymText(ym)}에 등록한 지급신청서가 이 PC에 없습니다 — 「자료 등록」에서 신청서를 올리면 이어서 할 수 있습니다.`, '#B42318');
    if (aisw.ym !== ym) {
      aisw.ym = ym;
      saveAisw();
      refreshAisw();
      updateDropText();
    }
    if (!isFee()) applyAisw();
    return go();
  }
  const { les, ex } = rvData(gk, ym);
  if (les.length) {
    gianOpenEntry(gk, 'man');
    work.ym = ym;
    selLes.clear();
    saveWork();
    maybeApplyInternal();
    return go();
  }
  if (ex) {
    await draftOpen(ex.id);
    return go();
  }
  showMsg(
    `「${gianLabel(gk)}」 ${ymText(ym)} 자료가 이 PC에 없습니다(처리 현황 기록만 있는 달). 수기 입력에서 그 달 수업을 넣거나 엑셀을 불러오면 이어서 할 수 있습니다.`,
    '#B42318'
  );
}
