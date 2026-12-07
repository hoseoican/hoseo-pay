/* =====================================================================
   데이터 백업·복원 (IndexedDB 전체 + 이 프로그램의 설정)
   ===================================================================== */
function bkSkip(k) {
  return /^(dbSynced|bkDir)$/.test(k);
} // 백업·자동 저장 대상에서 뺄 IndexedDB 키
function bkLsKey(k) {
  // 이 프로그램의 설정 키(같은 주소의 다른 프로그램 설정은 건드리지 않음)
  return /^(appBoss|appFmt|appOrg|appOrgByName|appTitle|appFeeTitle|biz|hwOutCv|insGroupByFile|payBankByName|payClassByName|payClassDefault|payFeeFmt|payFmt|payKind|regLec|regFee|insRatePct|pickSave)(_aisw)?$/.test(
    k
  );
}
function bkCfg() {
  try {
    return Object.assign({ mode: 'off', last: '' }, JSON.parse(localStorage.getItem('bkCfg') || '{}'));
  } catch (e) {
    return { mode: 'off', last: '' };
  }
}
const bkCfgSet = c => {
  try {
    localStorage.setItem('bkCfg', JSON.stringify(c));
  } catch (e) {}
};
function bkDay(d = new Date()) {
  const z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
var bkTimer = null;
function bkDirty() {
  try {
    const c = bkCfg();
    if (c.mode === 'off' || (c.mode === 'daily' && c.last && c.last.slice(0, 10) === bkDay())) return;
    clearTimeout(bkTimer);
    bkTimer = setTimeout(() => bkAuto(), 120000);
  } catch (e) {}
}
async function bkEnc(v, bins) {
  if (v instanceof Blob) {
    bins.push(v);
    return { $bin: bins.length - 1, t: 'Blob', type: v.type };
  }
  if (v instanceof ArrayBuffer) {
    bins.push(new Blob([v]));
    return { $bin: bins.length - 1, t: 'ArrayBuffer' };
  }
  if (ArrayBuffer.isView(v)) {
    bins.push(new Blob([v]));
    return { $bin: bins.length - 1, t: v.constructor.name };
  }
  if (v instanceof Date) return { $date: v.toISOString() };
  if (Array.isArray(v)) {
    const o = [];
    for (const x of v) o.push(await bkEnc(x, bins));
    return o;
  }
  if (v && typeof v === 'object') {
    if (typeof FileSystemHandle !== 'undefined' && v instanceof FileSystemHandle) return null;
    const o = {};
    for (const k of Object.keys(v)) o[k] = await bkEnc(v[k], bins);
    return o;
  }
  return v;
}
async function bkDec(v, zip) {
  if (Array.isArray(v)) {
    const o = [];
    for (const x of v) o.push(await bkDec(x, zip));
    return o;
  }
  if (v && typeof v === 'object') {
    if ('$date' in v) return new Date(v.$date);
    if ('$bin' in v) {
      const f = zip.file('bin/' + v.$bin);
      const ab = f ? await f.async('arraybuffer') : new ArrayBuffer(0);
      if (v.t === 'Blob') return new Blob([ab], { type: v.type || '' });
      if (v.t === 'ArrayBuffer') return ab;
      const C = self[v.t];
      return C ? new C(ab) : new Uint8Array(ab);
    }
    const o = {};
    for (const k of Object.keys(v)) o[k] = await bkDec(v[k], zip);
    return o;
  }
  return v;
}
async function bkMake() {
  if (noZip()) throw new Error('압축 라이브러리를 불러오지 못했습니다');
  const bins = [],
    kv = {};
  for (const k of await idb.keys()) {
    if (bkSkip(k)) continue;
    kv[k] = await bkEnc(await idb.get(k), bins);
  }
  const ls = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (bkLsKey(k)) ls[k] = localStorage.getItem(k);
    }
  } catch (e) {}
  const zip = new JSZip();
  const nApps = ((kv.aiswData && kv.aiswData.apps) || []).length;
  zip.file(
    'backup.json',
    JSON.stringify({ app: 'hoseo-pay', format: 1, version: APP_VERSION, created: new Date().toISOString(), apps: nApps, kv, ls })
  );
  bins.forEach((b, i) => zip.file('bin/' + i, b));
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}
function bkShow(warn) {
  const c = bkCfg(),
    last = c.last ? atText(c.last) : '';
  $('bkState').innerHTML = `데이터 백업·복원<small>${warn ? esc(warn) : last ? '마지막 ' + esc(last) : '백업한 적 없음'}</small>`;
  $('bkBtn').className = 'dbbtn bkbtn' + (warn ? ' warn' : c.last ? ' on' : '');
  $('bkLast').textContent = c.last ? `마지막 백업 ${bkDay(new Date(c.last))} ${atText(c.last).split(' ').pop()}` : '백업한 적 없음';
  document.querySelectorAll('input[name=bkMode]').forEach(r => {
    r.checked = r.value === c.mode;
  });
}
function bkDone() {
  const c = bkCfg();
  c.last = new Date().toISOString();
  bkCfgSet(c);
  bkShow();
}
const bkMsg = (t, bad) => {
  $('bkMsg').textContent = t;
  $('bkMsg').style.color = bad ? '#B42318' : '';
};
async function bkHasData() {
  try {
    return (await idb.keys()).some(k => !bkSkip(k));
  } catch (e) {
    return false;
  }
}
async function bkAuto() {
  const c = bkCfg();
  try {
    if (c.mode === 'dir') {
      const h = await idb.get('bkDir').catch(() => null);
      if (!h) {
        bkShow('자동 백업 폴더를 다시 선택하세요');
        return;
      }
      if ((await h.queryPermission({ mode: 'readwrite' })) !== 'granted') {
        bkShow('자동 백업: 폴더 권한 허용 필요');
        return;
      }
      const blob = await bkMake(),
        name = `강사료시스템_백업_${bkDay()}.zip`;
      const fh = await h.getFileHandle(name, { create: true }),
        w = await fh.createWritable();
      await w.write(blob);
      await w.close();
      const old = bkDay(new Date(Date.now() - 14 * 864e5));
      for await (const [n, x] of h.entries()) {
        const m = /^강사료시스템_백업_(\d{4}-\d{2}-\d{2})\.zip$/.exec(n);
        if (x.kind === 'file' && m && m[1] < old) await h.removeEntry(n).catch(() => {});
      }
      bkDone();
    } else if (c.mode === 'daily') {
      if (c.last && c.last.slice(0, 10) === bkDay()) return;
      if (!(await bkHasData())) return;
      startDownload(await bkMake(), `강사료시스템_백업_${bkDay()}.zip`);
      bkDone();
    }
  } catch (e) {
    console.error(e);
    bkShow('자동 백업 실패');
  }
}
$('bkBtn').addEventListener('click', async () => {
  bkShow();
  bkMsg('');
  const h = await idb.get('bkDir').catch(() => null);
  $('bkDirName').textContent = h ? `「${h.name}」` : '';
  if (typeof window.showDirectoryPicker !== 'function') {
    const r = document.querySelector('input[name=bkMode][value=dir]');
    r.disabled = true;
    $('bkPickDir').disabled = true;
    $('bkDirName').textContent = '이 브라우저는 폴더 저장을 지원하지 않습니다(Chrome·Edge 사용)';
  }
  if (bkCfg().mode === 'dir' && h && (await h.queryPermission({ mode: 'readwrite' })) !== 'granted')
    $('bkDirName').textContent = `「${h.name}」 — [폴더 선택]을 눌러 권한을 다시 허용하세요`;
  $('bkDlg').showModal();
});
$('bkNow').addEventListener('click', async () => {
  bkMsg('백업 파일을 만드는 중…');
  try {
    const blob = await bkMake(),
      d = new Date(),
      name = `강사료시스템_백업_${bkDay(d)}_${pad2(d.getHours())}${pad2(d.getMinutes())}.zip`;
    let how = 'dl';
    if (canPick && $('pick').checked) {
      try {
        const fh = await window.showSaveFilePicker({
          suggestedName: name,
          types: [{ description: '백업 파일', accept: { 'application/zip': ['.zip'] } }]
        });
        const w = await fh.createWritable();
        await w.write(blob);
        await w.close();
        how = 'pick';
      } catch (e) {
        if (e && e.name === 'AbortError') {
          bkMsg('백업을 취소했습니다.');
          return;
        }
      }
    }
    if (how === 'dl') startDownload(blob, name);
    bkDone();
    bkMsg(`「${name}」(으)로 저장했습니다${how === 'dl' ? ' — [다운로드] 폴더(Ctrl+J)' : ''}.`);
  } catch (e) {
    console.error(e);
    bkMsg('백업하지 못했습니다: ' + (e.message || e), true);
  }
});
document.querySelectorAll('input[name=bkMode]').forEach(r =>
  r.addEventListener('change', async () => {
    const c = bkCfg();
    c.mode = r.value;
    bkCfgSet(c);
    if (r.value === 'dir' && !(await idb.get('bkDir').catch(() => null))) {
      bkMsg('[폴더 선택]으로 백업을 저장할 폴더를 고르세요.');
    } else
      bkMsg(
        r.value === 'off'
          ? '자동 백업을 껐습니다.'
          : r.value === 'daily'
            ? '하루 한 번 자동으로 백업 파일을 내려받습니다.'
            : '자료가 바뀌면 2분 뒤 고른 폴더에 저장합니다.'
      );
    bkShow();
    if (r.value !== 'off') bkDirty();
  })
);
$('bkPickDir').addEventListener('click', async () => {
  try {
    let h = await idb.get('bkDir').catch(() => null);
    if (h && (await h.queryPermission({ mode: 'readwrite' })) !== 'granted' && (await h.requestPermission({ mode: 'readwrite' })) === 'granted') {
      /* 같은 폴더 권한만 다시 허용 */
    } else h = await window.showDirectoryPicker({ mode: 'readwrite', id: 'hoseo-pay-backup' });
    await idb.set('bkDir', h);
    const c = bkCfg();
    c.mode = 'dir';
    bkCfgSet(c);
    $('bkDirName').textContent = `「${h.name}」`;
    bkShow();
    bkMsg('저장 중…');
    await bkAuto();
    bkMsg(`「${h.name}」 폴더에 백업했습니다. 이후 자료가 바뀌면 2분 뒤 자동 저장합니다.`);
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    console.error(e);
    bkMsg('폴더를 고르지 못했습니다: ' + (e.message || e), true);
  }
});
$('bkRestoreBtn').addEventListener('click', () => {
  $('bkFile').value = '';
  $('bkFile').click();
});
$('bkFile').addEventListener('change', async () => {
  const f = $('bkFile').files[0];
  if (!f) return;
  const over = document.querySelector('input[name=bkHow]:checked').value === 'over';
  try {
    if (noZip()) return;
    const zip = await JSZip.loadAsync(await f.arrayBuffer()),
      jf = zip.file('backup.json');
    if (!jf) throw new Error('이 프로그램의 백업 파일이 아닙니다');
    const B = JSON.parse(await jf.async('string'));
    if (B.app !== 'hoseo-pay') throw new Error('이 프로그램의 백업 파일이 아닙니다');
    const when = B.created ? `${bkDay(new Date(B.created))} ${atText(B.created).split(' ').pop()}` : '';
    if (
      !confirm(
        `백업 파일: ${when} (버전 ${B.version || '?'}) · 지급신청서 ${B.apps || 0}건\n\n` +
          (over ? '지금 이 PC의 자료를 모두 지우고 백업 내용으로 바꿉니다. 계속할까요?' : '지금 자료에 백업에만 있는 내용을 더합니다. 계속할까요?')
      )
    )
      return;
    bkMsg('복원 중…');
    const kv = {};
    for (const k of Object.keys(B.kv || {})) kv[k] = await bkDec(B.kv[k], zip);
    if (over) {
      for (const k of await idb.keys()) if (!bkSkip(k)) await idb.del(k);
      for (const k of Object.keys(kv)) await idb.set(k, kv[k]);
      try {
        Object.keys(localStorage)
          .filter(bkLsKey)
          .forEach(k => localStorage.removeItem(k));
      } catch (e) {}
      Object.entries(B.ls || {}).forEach(([k, v]) => {
        try {
          localStorage.setItem(k, v);
        } catch (e) {}
      });
    } else {
      for (const k of Object.keys(kv)) {
        const cur = await idb.get(k).catch(() => undefined),
          v = kv[k];
        if (cur === undefined || cur === null) {
          await idb.set(k, v);
          continue;
        }
        if (k === 'aiswData') {
          const ids = new Set((cur.apps || []).map(a => a.id));
          cur.apps = [...(cur.apps || []), ...(v.apps || []).filter(a => !ids.has(a.id))];
          cur.cv = { ...(v.cv || {}), ...(cur.cv || {}) };
          await idb.set(k, cur);
        } else if (k === 'workData') {
          const key = r => (r.name || '') + '|' + String(r.jumin || '').replace(/\D/g, '');
          const have = new Set((cur.roster || []).map(key));
          cur.roster = [...(cur.roster || []), ...(v.roster || []).filter(r => !have.has(key(r)))];
          cur.lessons = cur.lessons || {};
          Object.entries(v.lessons || {}).forEach(([m, L]) => {
            if (!cur.lessons[m] || !cur.lessons[m].length) cur.lessons[m] = L;
          });
          await idb.set(k, cur);
        } else if (k === 'payHist') {
          cur.groups = cur.groups || {};
          if (v.alias) {
            cur.alias = cur.alias || {};
            Object.entries(v.alias).forEach(([b, m]) => {
              cur.alias[b] = { ...m, ...(cur.alias[b] || {}) };
            });
          }
          if (v.period) {
            cur.period = cur.period || {};
            Object.entries(v.period).forEach(([b, m]) => {
              cur.period[b] = { ...m, ...(cur.period[b] || {}) };
            });
          }
          if (v.rowMove) {
            cur.rowMove = cur.rowMove || {};
            Object.entries(v.rowMove).forEach(([b, m]) => {
              cur.rowMove[b] = { ...m, ...(cur.rowMove[b] || {}) };
            });
          }
          Object.entries(v.groups || {}).forEach(([gk, g]) => {
            const c = cur.groups[gk];
            if (!c) {
              cur.groups[gk] = g;
              return;
            }
            const ids = new Set((c.files || []).map(x => x.id));
            c.files = [...(c.files || []), ...(g.files || []).filter(x => !ids.has(x.id))];
            c.specs = c.specs || {};
            if (c.spec && !c.specMoved) {
              c.specs[''] = c.spec;
              c.specMoved = true;
            }
            const gs = g.specs || (g.spec ? { '': g.spec } : {});
            Object.entries(gs).forEach(([k, sp]) => {
              if (!c.specs[k] || sp.at > c.specs[k].at) c.specs[k] = sp;
            });
            if (g.done) {
              c.done = c.done || {};
              Object.entries(g.done).forEach(([k, d]) => {
                c.done[k] = { ...d, ...(c.done[k] || {}) };
              });
            }
          });
          await idb.set(k, cur);
        } else if (k === 'workSets') {
          const have = new Set((cur.list || []).map(d => d.id));
          cur.list = [...(cur.list || []), ...(v.list || []).filter(d => !have.has(d.id))];
          await idb.set(k, cur);
        } else if (k === 'drafts') {
          const have = new Set((cur.list || []).map(d => d.id));
          cur.list = [...(cur.list || []), ...(v.list || []).filter(d => !have.has(d.id))];
          await idb.set(k, cur);
        } else if (k === 'hwpOutTpl' && typeof cur === 'object') {
          await idb.set(k, { ...v, ...cur });
        } // 그 밖의 키(양식·파일)는 지금 것을 그대로
      }
      Object.entries(B.ls || {}).forEach(([k, v]) => {
        try {
          const c = localStorage.getItem(k);
          if (c === null || c === '' || c === '[]' || c === '{}') {
            localStorage.setItem(k, v);
            return;
          }
          const a = JSON.parse(c),
            b = JSON.parse(v);
          if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b))
            localStorage.setItem(k, JSON.stringify({ ...b, ...a }));
        } catch (e) {}
      });
    }
    bkMsg('복원했습니다. 화면을 다시 엽니다…');
    setTimeout(() => location.reload(), 800);
  } catch (e) {
    console.error(e);
    bkMsg('복원하지 못했습니다: ' + (e.message || e), true);
  }
});
bkShow();
setTimeout(() => {
  const c = bkCfg();
  if (c.mode === 'daily') bkAuto();
  else if (c.mode === 'dir')
    idb
      .get('bkDir')
      .then(
        h =>
          h &&
          h.queryPermission({ mode: 'readwrite' }).then(p => {
            if (p !== 'granted') bkShow('자동 백업: 폴더 권한 허용 필요');
          })
      )
      .catch(() => {});
}, 8000);
if (lsGet('payKind', 'lec') === 'fee') setAppPart('fee');
// 처음 접속: 「지급신청서 등록」 / 다시 접속: 마지막에 보던 화면
(() => {
  let m = 'edit';
  try {
    m = localStorage.getItem('lastMode') || 'edit';
  } catch (e) {}
  if (!MODE_META[m] || (isFee() && !FEE_MODES.includes(m))) m = isFee() ? 'hwp' : 'edit';
  setMode(m);
})();
