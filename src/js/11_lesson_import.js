/* --- 엑셀에서 수업 가져오기 (수기 입력): 강사료 엑셀의 「월별 수업 일수」를 달별로 나눠 지금 기안에 넣음 ---
   달 = 프로그램 앞 「(3월)」 표시 → 없으면 창에서 고른 달(기본: 파일 이름의 ○월, 없으면 지금 보는 달). 「강사 정보」 시트는 명부(빈 칸만 채움) */
function lesImpPick() {
  let f = $('lesImpFile');
  if (!f) {
    f = document.createElement('input');
    f.type = 'file';
    f.id = 'lesImpFile';
    f.accept = '.xlsx,.xlsm,.xls';
    f.hidden = true;
    document.body.appendChild(f);
    f.addEventListener('change', async () => {
      const file = f.files[0];
      f.value = '';
      if (file) lesImpOpen(file.name, await file.arrayBuffer());
    });
  }
  f.click();
}
// 수기 입력 화면에 엑셀을 끌어다 놓았을 때: 대량청구 양식이면 양식 등록, 예전 수기 백업이면 불러오기, 그 밖에는 [엑셀에서 수업 가져오기]와 같은 창
async function lesImpDrop(file) {
  if (!/\.(xlsx|xls|xlsm)$/i.test(file.name)) return showMsg('엑셀 파일(.xlsx, .xlsm, .xls)만 가져올 수 있습니다.');
  const buf = await file.arrayBuffer();
  let w2;
  try {
    w2 = XLSX.read(new Uint8Array(buf), { type: 'array' });
  } catch (e) {
    return showMsg('파일을 읽지 못했습니다.');
  }
  if (isPayTemplate(w2)) return setPayTemplate(buf, file.name, w2, true);
  if (isBackupWb(w2)) return applyRestored(backupWbToWork(w2));
  lesImpOpen(file.name, buf);
}
function lesImpParse(wbk) {
  const rows = [],
    ros = new Map(),
    nm = v => String(v ?? '').trim();
  wbk.SheetNames.forEach(sn => {
    const R = XLSX.utils.sheet_to_json(wbk.Sheets[sn], { header: 1, raw: false, defval: '' });
    let H = null;
    R.forEach(r => {
      const t = T(r);
      if (t.includes('연번') && lesIdx(t, 'prog') >= 0 && t.includes('일자')) {
        // 머리글(한 시트에 여러 번 나와도 됨). 강사 · 장소 · 프로그램 칸은 두 모양의 낱말을 모두 알아봄(00b lesIdx)
        const first = (k, from = 0) => t.findIndex((c, i) => i >= from && c === k);
        const iM0 = lesIdx(t, 'main'),
          iNo = first('연번'),
          iMain = iM0 >= 0 ? iM0 : iNo + 1,
          iTot = first('총액');
        const iSub = t.findIndex((c, i) => i > iTot && /보조\s*강사/.test(c));
        const lab = iM0 >= 0 ? '주강사' : /보조\s*강사/.test(t[iMain] || '') ? '보조강사' : '주강사'; // 주강사 열이 없고 첫 이름 열이 「보조강사」면 보조강사 파일
        H = {
          lab,
          iNo,
          iMain,
          iSch: lesIdx(t, 'place'),
          iProg: lesIdx(t, 'prog'),
          iD: first('일자'),
          iT: first('시간'),
          iA: first('금액'),
          iC: first('차수'),
          iTot,
          iSub,
          iSD: iSub >= 0 ? first('일자', iSub) : -1,
          iST: iSub >= 0 ? first('시간', iSub) : -1,
          iSA: iSub >= 0 ? first('금액', iSub) : -1,
          iSTot: iSub >= 0 ? first('총액', iSub) : -1
        };
        return;
      }
      if (t.includes('연번') && t.includes('강사명')) {
        H = null;
        return;
      }
      if (!H) return;
      if (r.some(c => /^합\s*계/.test(nm(c)))) {
        H = null;
        return;
      }
      const name = nm(r[H.iMain]),
        prog = nm(r[H.iProg]),
        dates = nm(r[H.iD]);
      if (!hasName(name) && !(H.iSub >= 0 && hasName(nm(r[H.iSub])))) return;
      const mm = /^\s*[\(\[]\s*(\d{1,2})\s*월\s*[\)\]]\s*/.exec(prog);
      const nD = dateList(dates).length,
        cha = toNum(r[H.iC]);
      const per = nD && cha && cha % nD === 0 ? String(cha / nD) : '';
      const L = {
        name: hasName(name) ? name : '',
        school: nm(r[H.iSch]),
        program: mm ? prog.slice(mm[0].length).trim() : prog,
        dates,
        time: nm(r[H.iT]),
        amt: nm(r[H.iA]) ? fmtN(toNum(r[H.iA])) : '',
        per
      };
      if (H.iSub >= 0 && hasName(nm(r[H.iSub]))) {
        L.sName = nm(r[H.iSub]);
        L.sDates = nm(r[H.iSD]);
        L.sTime = nm(r[H.iST]);
        L.sAmt = nm(r[H.iSA]) ? fmtN(toNum(r[H.iSA])) : '';
      }
      rows.push({ m: mm ? +mm[1] : 0, L, xTot: toNum(r[H.iTot]), xSTot: L.sName && H.iSTot >= 0 ? toNum(r[H.iSTot]) : 0, lab: H.lab });
    });
    const hi = findInfoHeader(R);
    if (hi >= 0) {
      const t = T(R[hi]),
        ix = k => t.indexOf(k);
      for (let i = hi + 1; i < R.length; i++) {
        const r = R[i];
        if (r.some(c => /^합\s*계/.test(nm(c)))) break;
        const n = nm(r[ix('강사명')]);
        if (!hasName(n)) continue;
        ros.set(exactName(n), {
          name: n,
          jumin: nm(r[ix('주민번호')]).replace(/\D/g, ''),
          tel: nm(r[ix('연락처')]),
          bank: nm(r[ix('은행명')]),
          acct: nm(r[ix('계좌번호')]),
          addr: ix('주소') >= 0 ? nm(r[ix('주소')]) : '',
          org: ix('소속') >= 0 ? nm(r[ix('소속')]) : ''
        });
      }
    }
  });
  return { rows, ros };
}
function lesImpOpen(fname, buf) {
  let wbk;
  try {
    wbk = XLSX.read(new Uint8Array(buf), { type: 'array' });
  } catch (e) {
    alert('엑셀 파일을 읽지 못했습니다.');
    return;
  }
  const { rows, ros } = lesImpParse(wbk);
  if (!rows.length) {
    alert('이 파일에서 「월별 수업 일수」(연번·프로그램·일자 머리글)의 수업 줄을 찾지 못했습니다.');
    return;
  }
  const fm = /(\d{1,2})\s*월/.exec(fname),
    fy = /(20\d\d)/.exec(fname);
  const noMonth = rows.filter(x => !x.m).length;
  const st = { defM: fm && +fm[1] >= 1 && +fm[1] <= 12 ? +fm[1] : +work.ym.slice(5), sy: fy ? +fy[1] : syOf(work.ym), how: 'add' };
  if (fy && rows.some(x => (x.m || st.defM) <= 2) && !rows.some(x => (x.m || st.defM) >= 3)) st.sy = +fy[1] - 1; // 1·2월만 있는 「2027년 1월」 파일 → 2026학년도
  const d = dlgGet('tmDlg', 'tidy limp');
  const nSub = rows.filter(x => x.lab === '보조강사').length;
  st.lab = nSub > rows.length / 2 ? '보조강사' : '주강사';
  st.tab = '';
  const ymOf = M => `${M >= 3 ? st.sy : st.sy + 1}-${pad2(M)}`;
  const totOf = x => {
    const c = lesCalc(x.L);
    return c.tot + c.sTot;
  };
  const draw = () => {
    const by = new Map();
    rows.forEach((x, i) => {
      const k = ymOf(x.m || st.defM);
      (by.get(k) || by.set(k, []).get(k)).push(i);
    });
    const ks = [...by.keys()].sort();
    if (!ks.includes(st.tab)) st.tab = ks[0];
    const have = k => (work.lessons[k] || []).filter(lesHas).length;
    const otherHas = Object.keys(work.lessons || {}).some(k => !ks.includes(k) && have(k));
    const newR = [...new Set(rows.flatMap(x => [x.L.name, x.L.sName].filter(hasName).map(exactName)))].filter(
      n => !work.roster.some(r => exactName(r.name) === n)
    ).length;
    const tabTxt = k => {
      const I = by.get(k);
      return `${+k.slice(5)}월 ${I.length}건 · <span data-tt="${k}">${fmtN(I.reduce((a, i) => a + totOf(rows[i]), 0))}</span>원${have(k) ? ` <em>기존 ${have(k)}건</em>` : ''}`;
    };
    // 칸 이름(화면 낭독용): 「2번 줄 장소」 — 표 머리글과 같은 낱말
    const LBL = {
      name: isTrain() ? lesW().main : st.lab,
      school: lesW().place,
      program: lesW().prog,
      dates: '일자',
      time: '시간',
      amt: '단가',
      per: '차시'
    };
    const inp = (i, f, w, no) =>
      `<input data-li="${i}" data-f="${f}" value="${eAttr(rows[i].L[f] ?? '')}" style="width:${w}px" aria-label="${no}번 줄 ${eAttr(LBL[f])}" autocomplete="off">`;
    const bad = i => {
      const x = rows[i],
        c = lesCalc(x.L);
      return (!!x.xTot && Math.round(c.tot) !== Math.round(x.xTot)) || (!!x.xSTot && Math.round(c.sTot) !== Math.round(x.xSTot));
    }; // 주강사 총액 ↔ 엑셀 총액, 보조강사 총액 ↔ 엑셀 보조 총액
    d.innerHTML = `<h3>엑셀에서 수업 가져오기</h3>
      <p class="td-sub">${esc(fname)} → 기안 「${esc(tlName())}」 · <button type="button" class="st-lnk" data-sy="-1">‹</button> ${st.sy}학년도 <button type="button" class="st-lnk" data-sy="1">›</button></p>
      <div class="li-lab"${isTrain() ? ' hidden' : ''}><span>이 파일의 강사 구분</span><select id="liLab"><option${st.lab === '주강사' ? ' selected' : ''}>주강사</option><option${st.lab === '보조강사' ? ' selected' : ''}>보조강사</option></select>
        <span class="st-src">${nSub ? '머리글이 「보조강사」라 보조강사로 넣습니다' : '머리글 기준 주강사'} · 기안 「${esc(tlName())}」의 강사 구분이 이것으로 정해집니다${otherHas && (work.mainLabel || '주강사') !== st.lab ? ` <b style="color:#b45309">(다른 달 수업도 ${st.lab}로 바뀜)</b>` : ''}</span></div>
      <div class="li-tabs">${ks.map(k => `<button type="button" data-lt="${k}" class="${k === st.tab ? 'on' : ''}">${tabTxt(k)}</button>`).join('')}</div>
      <div class="li-tbl"><table><thead><tr><th>${esc(isTrain() ? lesW().main : st.lab)}</th><th>${esc(lesW().place)}</th><th>${esc(lesW().prog)}</th><th>일자</th><th>시간</th><th class="num">단가</th><th class="num">차시</th><th class="num">총액</th></tr></thead><tbody>
        ${by
          .get(st.tab)
          .map(
            (i, n) =>
              `<tr class="${bad(i) ? 'bad' : ''}"><td>${inp(i, 'name', 64, n + 1)}${rows[i].L.sName ? `<div class="li-sub" title="같은 줄의 보조강사 · 일자 ${eAttr(rows[i].L.sDates || '')} · 시간 ${eAttr(rows[i].L.sTime || '')}">보조 ${esc(rows[i].L.sName)}</div>` : ''}</td><td>${inp(i, 'school', 110, n + 1)}</td><td>${inp(i, 'program', 150, n + 1)}</td><td>${inp(i, 'dates', 90, n + 1)}</td><td>${inp(i, 'time', 92, n + 1)}</td><td>${inp(i, 'amt', 64, n + 1)}</td><td>${inp(i, 'per', 30, n + 1)}</td><td class="num" data-rt="${i}" title="${rows[i].xTot ? '엑셀 총액 ' + fmtN(rows[i].xTot + (rows[i].xSTot || 0)) + (rows[i].xSTot ? ` (보조 ${fmtN(rows[i].xSTot)} 포함)` : '') : ''}">${fmtN(totOf(rows[i]))}</td></tr>`
          )
          .join('')}
      </tbody></table></div>
      <div class="td-sub" style="margin:8px 0;display:flex;flex-direction:column;gap:6px;color:var(--ink)">
        ${noMonth ? `<span>달 표시가 없는 줄 ${noMonth}건 → <select id="liM" aria-label="달 표시가 없는 줄을 넣을 달">${[3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2].map(M => `<option value="${M}"${M === st.defM ? ' selected' : ''}>${M}월</option>`).join('')}</select> 에 넣음</span>` : ''}
        <span>강사 명부: ${newR ? `새로 ${newR}명 추가 · ` : ''}이미 있는 사람은 빈 칸(개인식별번호·계좌 등)만 채움${ros.size ? '' : ' (「강사 정보」 시트 없음 — 이름만 추가)'} · 빨간 줄 = 엑셀 총액과 다름</span>
        ${ks.some(k => have(k)) ? `<span>이미 수업이 있는 달 <label><input type="radio" name="liHow" value="add"${st.how === 'add' ? ' checked' : ''}> 이어 붙이기</label> <label><input type="radio" name="liHow" value="rep"${st.how === 'rep' ? ' checked' : ''}> 바꾸기</label></span>` : ''}</div>
      <div class="td-act"><span style="flex:1"></span><button type="button" class="ghost" id="tmNo">닫기</button><button type="button" id="tmOk">${ks.length}개월 가져오기</button></div>`;
    d.querySelector('#tmNo').onclick = () => d.close();
    d.querySelectorAll('[data-sy]').forEach(
      b =>
        (b.onclick = () => {
          st.sy += +b.dataset.sy;
          draw();
        })
    );
    d.querySelectorAll('[data-lt]').forEach(
      b =>
        (b.onclick = () => {
          st.tab = b.dataset.lt;
          draw();
        })
    );
    d.querySelector('#liLab').onchange = e => {
      st.lab = e.target.value;
      draw();
    };
    const sm = d.querySelector('#liM');
    if (sm)
      sm.onchange = () => {
        st.defM = +sm.value;
        draw();
      };
    d.querySelectorAll('input[name=liHow]').forEach(
      x =>
        (x.onchange = () => {
          st.how = x.value;
        })
    );
    d.querySelector('.li-tbl').addEventListener('input', e => {
      // 고치면 그 줄 총액·달 합계만 다시 계산(칸은 그대로)
      const x = e.target.closest('[data-li]');
      if (!x) return;
      const i = +x.dataset.li;
      rows[i].L[x.dataset.f] = x.value;
      const td = d.querySelector(`[data-rt="${i}"]`);
      if (td) td.textContent = fmtN(totOf(rows[i]));
      x.closest('tr').classList.toggle('bad', bad(i));
      const tt = d.querySelector(`[data-tt="${st.tab}"]`);
      if (tt) tt.textContent = fmtN(by.get(st.tab).reduce((a, j) => a + totOf(rows[j]), 0));
    });
    d.querySelector('#tmOk').onclick = async () => {
      const rep = st.how === 'rep' && ks.some(k => have(k));
      if (
        rep &&
        !confirm(
          `이미 수업이 있는 달(${ks
            .filter(k => have(k))
            .map(k => ymText(k))
            .join(', ')})의 수업을 지우고 엑셀 내용으로 바꿀까요?`
        )
      )
        return;
      if (
        otherHas &&
        !isTrain() &&
        (work.mainLabel || '주강사') !== st.lab &&
        !confirm(`기안 「${tlName()}」의 강사 구분을 「${st.lab}」(으)로 바꿉니다. 다른 달 수업도 ${st.lab}로 표시됩니다. 계속할까요?`)
      )
        return;
      const ok = d.querySelector('#tmOk');
      busyBtn(ok, '가져오는 중…');
      await new Promise(r => setTimeout(r, 30));
      let nBad = 0;
      ks.forEach(k => {
        const add = by.get(k).map(i => {
          if (bad(i)) nBad++;
          return { ...rows[i].L };
        });
        const keep = rep ? [] : (work.lessons[k] || []).filter(x => Object.values(x).some(v => String(v ?? '').trim()));
        work.lessons[k] = [...keep, ...add];
      });
      if (!isTrain()) work.mainLabel = st.lab; // 연수 · 강의 모양은 강사 구분이 없음
      let nNew = 0,
        nFill = 0;
      const names = [...new Set(rows.flatMap(x => [x.L.name, x.L.sName].filter(hasName)))];
      names.forEach(n => {
        const k = exactName(n),
          info = ros.get(k) || { name: n },
          o = work.roster.find(r => exactName(r.name) === k);
        if (!o) {
          work.roster.push({
            name: n,
            jumin: info.jumin || '',
            tel: info.tel || '',
            bank: info.bank || '',
            acct: info.acct || '',
            addr: info.addr || '',
            org: info.org || ''
          });
          nNew++;
        } else {
          let f = false;
          ROS_F.forEach(([fk]) => {
            if (!String(o[fk] ?? '').trim() && info[fk]) {
              o[fk] = info[fk];
              f = true;
            }
          });
          if (f) nFill++;
        }
      });
      work.ym = ks[ks.length - 1];
      selLes.clear();
      saveWork();
      d.close();
      render();
      showMsg(
        `엑셀에서 ${ks.map(k => +k.slice(5) + '월').join('·')} 수업 ${rows.length}건을 ${isTrain() ? '' : st.lab + '로 '}넣었습니다 · 명부 새로 ${nNew}명${nFill ? `, 빈 칸 채움 ${nFill}명` : ''}` +
          (nBad ? ` · ※ 엑셀 총액과 계산 금액이 다른 줄 ${nBad}건 — 일자·차시를 확인하세요` : ' · 금액이 엑셀 총액과 같습니다'),
        nBad ? '#b45309' : ''
      );
    };
  };
  draw();
  d.showModal();
}
function copySpecTo(src) {
  const sp = tlSpec(src),
    lines = tlSpecLines(sp),
    [sy, sm] = src.split('-').map(Number),
    { y, m } = ymParts();
  if (!lines.length) {
    alert('복사할 수업이 없습니다.');
    return;
  }
  if (
    !confirm(
      `${sy}년 ${sm}월 기록의 수업 ${lines.length}줄을 ${y}년 ${m}월 수업으로 복사할까요?\n강사·프로그램·단가만 옮기고 일자·시간은 비워 둡니다.` +
        (curLessons().length ? `\n※ ${m}월에 이미 있는 수업 ${curLessons().length}건은 복사한 내용으로 바뀝니다.` : '')
    )
  )
    return;
  const rows = [];
  lines
    .filter(l => l.role !== '보조강사')
    .forEach(l =>
      rows.push({
        name: l.name,
        school: l.school || '',
        program: l.prog || '',
        dates: '',
        time: '',
        amt: l.unit ? fmtN(l.unit) : '',
        per: '',
        stale: true
      })
    );
  lines
    .filter(l => l.role === '보조강사')
    .forEach(l => {
      const r = rows.find(x => x.program === (l.prog || '') && !x.sName);
      if (r) {
        r.sName = l.name;
        r.sAmt = l.unit ? fmtN(l.unit) : '';
      } else
        rows.push({
          name: '',
          school: l.school || '',
          program: l.prog || '',
          dates: '',
          time: '',
          amt: '',
          per: '',
          sName: l.name,
          sAmt: l.unit ? fmtN(l.unit) : '',
          stale: true
        });
    });
  const have = new Set(work.roster.map(r => exactName(r.name)));
  lines.forEach(l => {
    if (!have.has(l.name)) {
      work.roster.push({ name: l.name, jumin: '', tel: '', bank: '', acct: '', addr: '' });
      have.add(l.name);
    }
  });
  work.lessons[work.ym] = rows;
  saveWork();
  render();
  $('msg').textContent = `${sy}년 ${sm}월 기록에서 수업 ${rows.length}건을 복사했습니다 — 일자·시간을 입력하세요.`;
}

// 수기 입력한 달 → 처리 현황 명세(파일 저장 없이). 지금 수기 기안 이름·귀속 연월로, 그 기안의 검토(체크 해제) 상태를 반영
var histSyncing = false;
async function syncMonthToHist(btn) {
  if (isFee()) return;
  if (!hasLessons()) {
    alert(`${+work.ym.slice(5)}월에 입력한 수업이 없습니다.`);
    return;
  }
  const it = wsetNow(),
    gian = it ? it.name : tlName(),
    ym = work.ym,
    msg = $('msg');
  const label = btn ? btn.textContent : '';
  if (btn) {
    busyBtn(btn, '반영 중…');
  }
  msg.style.color = '';
  msg.textContent = `${ymText(ym)} 「${gian}」 처리 현황에 반영 중…`;
  await new Promise(r => setTimeout(r, 30));
  const keep = {
    wb,
    srcInternal,
    srcHwp,
    lastSig,
    excluded,
    linkedOff,
    forcedOn,
    noteMemo,
    loadedFname,
    singleText,
    sheetHtml: $('sheet').innerHTML,
    sheetVal: $('sheet').value,
    fname: autoFname,
    titleUser,
    mode
  };
  let sp = null;
  histSyncing = true;
  try {
    lastSig = '';
    applyInternal();
    const st = (it && it.state) || {};
    excluded = new Set(st.ex || []);
    linkedOff = new Set(st.lo || []);
    forcedOn = new Set(st.fo || []);
    let b = null,
      lines = [];
    try {
      b = buildPayRows();
    } catch (e) {
      console.error(e);
    }
    try {
      lines = daysLines();
    } catch (e) {
      console.error(e);
    }
    sp = specOf(b, lines);
  } finally {
    ({ wb, srcInternal, srcHwp, lastSig, excluded, linkedOff, forcedOn, noteMemo, loadedFname, singleText, titleUser } = keep);
    $('sheet').innerHTML = keep.sheetHtml;
    $('sheet').value = keep.sheetVal;
    autoFname = keep.fname;
    mode = keep.mode;
    histSyncing = false;
  }
  const done = t => {
    render();
    const b2 = $('tlBox') && $('tlBox').querySelector('[data-tlsync]');
    if (b2) b2.disabled = false;
    if (btn) {
      btn.textContent = label;
      btn.disabled = false;
    }
    msg.style.color = '';
    msg.textContent = t;
  };
  if (!sp) {
    done('처리 현황에 넣을 명세를 만들지 못했습니다(강사 명부·수업을 확인하세요).');
    return;
  }
  const H = await histLoad(),
    key = histKey(biz, 'lec', ym);
  const g = H.groups[key] || { biz, part: 'lec', ym, specs: {}, files: [] };
  const prev = g.specs && g.specs[gian];
  if (
    prev &&
    !confirm(
      `${ymText(ym)} 「${gian}」에 이미 ${prev.src === 'ledger' ? '사용 현황표' : '처리 현황'} 기록이 있습니다.\n지금 기록: ${specSumTxt(prev)}\n수기 입력: ${specSumTxt(sp)}\n\n수기 입력 내용으로 바꿀까요? (같은 강사의 지출 표시는 이어받음)`
    )
  ) {
    done('반영하지 않았습니다.');
    return;
  }
  specCarryPay(sp, prev);
  sp.from = 'manual';
  H.groups[key] = g;
  g.specs = g.specs || {};
  g.specs[gian] = sp;
  g.updated = new Date().toISOString();
  await histSave();
  done(`${ymText(ym)} 「${gian}」을(를) 처리 현황에 반영했습니다 · ${specSumTxt(sp)}`);
}
