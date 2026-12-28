/* ---------- 파일 불러오기 ---------- */
function loadFile(f) {
  if (!f) return;
  if (!/\.(xlsx|xls|xlsm)$/i.test(f.name)) {
    $('msg').textContent = '엑셀 파일(.xlsx, .xlsm, .xls)만 사용할 수 있습니다.';
    return;
  }
  const r = new FileReader();
  r.onload = ev => {
    let w2;
    try {
      w2 = XLSX.read(new Uint8Array(ev.target.result), { type: 'array' });
    } catch (err) {
      $('msg').textContent = '파일을 읽지 못했습니다. 다른 파일로 시도해 보세요.';
      return;
    }
    // 산학 대량청구 양식 파일이면 강사료 파일 대신 양식으로 등록
    if (isPayTemplate(w2)) {
      setPayTemplate(ev.target.result, f.name, w2, true);
      return;
    }
    if (isBackupWb(w2)) {
      applyRestored(backupWbToWork(w2));
      return;
    }
    // 불러온 강사료 파일 = 기안 하나 (앞의 기안 검토 내용은 그대로 보관)
    draftAdd(w2, f.name, ev.target.result);
  };
  r.readAsArrayBuffer(f);
}

/* 여러 파일을 넣으면 보험료 취합, 한 개면 기존 방식 */
function loadFiles(list) {
  const files = Array.from(list || []);
  if (!files.length) return;
  if (files.every(isImgFile)) {
    showMsg('그림은 자료 등록 › 강사 명부에서 그 강사의 서명 또는 통장 사본 칸에 놓아 주세요.', '#B42318');
    return;
  }
  // 강사 카드(PDF) → 강사 명부
  if (files.every(f => /\.pdf$/i.test(f.name))) {
    cardImport(files);
    return;
  }
  // 한글 인건비 지급 신청서(.hwpx) → AISW 자료로
  if (files.some(f => /\.hwpx?$/i.test(f.name))) {
    addHwpFiles(files);
    return;
  }
  // 백업 파일(.zip · 예전 수기 백업 .json): 「데이터 백업·복원」 창에서 복원(확인 창이 뜸)
  if (/\.(zip|json)$/i.test(files[0].name)) {
    bkRestore(files[0]);
    return;
  }
  if (mode === 'edit' && ROS.view === 'all' && editView === 'ros' && /\.(xlsx|xls|csv)$/i.test(files[0].name)) {
    poolImpFile(files[0]); // 공용 강사 명단을 보고 있으면 인력 명단 불러오기(13f)
    return;
  }
  if (mode === 'edit') {
    lesImpDrop(files[0]); // [엑셀에서 수업 가져오기]와 같은 창(11)
    return;
  }
  if (files.length === 1 && mode === 'ins' && /백업/.test(files[0].name)) {
    loadFile(files[0]); // 예전 수기 백업 엑셀 → 불러오기
    return;
  }
  if (files.length > 1 && mode !== 'ins') setMode('ins');
  if (mode === 'ins') addInsFiles(files);
  else loadFile(files[0]);
}

$('file').addEventListener('change', e => {
  loadFiles(e.target.files);
  e.target.value = '';
});
$('drop').addEventListener('click', () => $('file').click());
$('drop').addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target === $('drop')) {
    e.preventDefault();
    $('file').click();
  }
});
// 파일을 화면 위로 끌어왔을 때 덮개에 보일 글: 지금 화면에서 놓으면 무엇이 되는지
function dropHint() {
  if (mode === 'hwp') return `[${bizName()}] 인건비 지급신청서(.hwpx · .hwp)를 놓으면 등록합니다`;
  if (mode === 'ins') return '강사료 엑셀을 놓으면 보험료를 취합합니다(여러 개 가능)';
  if (mode === 'edit')
    return editView === 'ros'
      ? ROS.view === 'all'
        ? '인력 명단 엑셀을 놓으면 공용 강사 명단에 불러옵니다'
        : '강사 카드(PDF)를 놓으면 명부에 넣습니다 · 엑셀을 놓으면 수업을 가져옵니다'
      : `엑셀을 놓으면 「엑셀에서 수업 가져오기」 창이 열립니다 · 강사 카드(PDF)는 명부에 넣습니다`;
  if (mode === 'stat') return '백업 파일(.zip)을 놓으면 「데이터 백업·복원」으로 복원합니다';
  return bizCfg().ways.xls
    ? '강사료 엑셀을 놓으면 새 기안으로 불러옵니다 · 지급신청서(.hwpx)는 등록합니다'
    : '지급신청서(.hwpx · .hwp)를 놓으면 등록합니다';
}

let dragDepth = 0;
const hasFiles = e => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
// 서명 · 통장 사본 창이 열려 있으면 창 어디에 놓아도 그 창으로(d.takeFile — 13c · 13e)
const dropDlg = () => {
  const d = $('tmDlg');
  return d && d.open && d.takeFile ? d : null;
};
function dragOff() {
  dragDepth = 0;
  $('overlay').className = '';
  $('drop').classList.remove('over');
  rosDragOff();
}
window.addEventListener('dragenter', e => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth++;
  if (dropDlg()) return;
  const cellText = rosDragOn(e.dataTransfer); // 강사 명부: 그림 · PDF는 서명 · 통장 사본 칸에 바로(13g)
  $('overlayText').textContent = cellText || dropHint();
  $('overlay').className = cellText ? 'on slim' : 'on';
  $('drop').classList.add('over');
});
window.addEventListener('dragover', e => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  rosDragOver(e);
});
window.addEventListener('dragleave', e => {
  if (!hasFiles(e)) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) dragOff();
});
window.addEventListener('drop', e => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  const files = [...e.dataTransfer.files],
    cell = dropCell,
    d = dropDlg();
  dragOff();
  if (d) d.takeFile(files[0]);
  else if (!rosDrop(cell, files)) loadFiles(files);
});

$('sheet').addEventListener('change', () => {
  const m = modeOfSheet($('sheet').value);
  if (m && m !== mode) setMode(m);
  loadNote();
  render();
});
$('note').addEventListener('input', () => {
  if (wb && mode === 'days') noteMemo[$('sheet').value] = $('note').value;
});
$('title').addEventListener('input', () => {
  if (mode === 'info' || mode === 'days') {
    titleUser = $('title').value;
    curTitle();
  }
});
['title', 'note', 'stampOn', 'stamps', 'mask', 'maskAcc', 'maskTel'].forEach(id => {
  $(id).addEventListener('input', render);
  $(id).addEventListener('change', render);
});

/* ---------- 미리보기 체크박스 ---------- */
// 강사정보에서 체크를 바꾸면 월별 수업일수 시트에서 같은 사람(주강사)의 행도 같이 바꿈
let linkMsg = '';
function linkDays(names, on) {
  if (!wb || !names.length) return 0;
  const exact = v => String(v ?? '').trim(); // 띄어쓰기까지 정확히 같은 이름만 연동 (앞뒤 공백만 제거)
  const want = new Set(names.map(exact).filter(Boolean));
  let cnt = 0;
  wb.SheetNames.forEach(sn => {
    const rows = sheetRows(sn);
    const hi = findDaysHeader(rows);
    if (hi < 0) return;
    const iM = mainNameIdx(T(rows[hi]));
    if (iM < 0) return;
    for (let i = hi + 1; i < rows.length; i++) {
      const first = String(rows[i][0]).trim();
      if (!/^\d+$/.test(first)) {
        if (first === '합계') break;
        continue;
      }
      if (!want.has(exact(rows[i][iM]))) continue;
      const key = 'days|' + sn + '|' + i;
      if (on) {
        if (linkedOff.has(key)) {
          linkedOff.delete(key);
          excluded.delete(key);
          cnt++;
        }
      } else if (!excluded.has(key)) {
        excluded.add(key);
        linkedOff.add(key);
        cnt++;
      }
    }
  });
  return cnt;
}
$('paper').addEventListener('change', e => {
  const t = e.target;
  const setOn = (k, on, zero) => {
    const key = selKey() + k;
    linkedOff.delete(key);
    if (on) {
      excluded.delete(key);
      if (zero) forcedOn.add(key);
    } // 0원 행을 직접 체크하면 0원으로 남김
    else {
      excluded.add(key);
      forcedOn.delete(key);
    }
  };
  let els = [];
  if (t.classList.contains('rowchk')) els = [t];
  else if (t.classList.contains('allchk')) els = [...$('paper').querySelectorAll('input.rowchk')];
  else return;
  els.forEach(el => setOn(el.dataset.k, t.checked, el.dataset.z === '1'));
  if (mode === 'info') {
    const n = linkDays(
      els.map(el => el.dataset.n || ''),
      t.checked
    );
    linkMsg = n ? ` · 월별 출강 내역에서 같은 강사${isTrain() ? '' : '(주강사)'} ${n}행도 함께 ${t.checked ? '다시 선택' : '해제'}했습니다` : '';
  }
  render();
  linkMsg = '';
});

/* ---------- 이름 검색 (버튼을 눌러야 적용) ---------- */
let appliedQ = '';
function applySearch() {
  appliedQ = $('q').value;
  render();
}
$('qGo').addEventListener('click', applySearch);
$('q').addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    applySearch();
  }
});
$('qClear').addEventListener('click', () => {
  $('q').value = '';
  appliedQ = '';
  render();
  $('q').focus();
});
