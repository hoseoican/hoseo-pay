// 버전: 고칠 때마다 날짜(와 같은 날 여러 번이면 -2, -3)를 바꿔 주세요
const APP_VERSION = '2026.12.21-10';
// 상태 줄(#msg)에 알림: color 를 비우면 기본색, 예) showMsg('저장했습니다'), showMsg('※ 확인하세요', '#b45309')
function showMsg(text, color = '') {
  const m = $('msg');
  m.style.color = color;
  m.textContent = text;
}
// 오래 걸리는 버튼: 누른 뒤 글자를 「저장 중…」 등으로 바꾸고 다시 못 누르게 (작업이 끝나면 화면을 다시 그리므로 되돌리지 않음)
function busyBtn(btn, label = '저장 중…') {
  btn.textContent = label;
  btn.disabled = true;
}
document.addEventListener('DOMContentLoaded', () => {
  const t = '버전 ' + APP_VERSION;
  ['verSide', 'verFoot'].forEach(id => {
    const e = document.getElementById(id);
    if (e) e.textContent = t;
  });
  document.title = document.title.replace(/ \(버전.*\)$/, '');
});
// 공통 도우미
const fmtJumin = j => (j.length === 13 ? j.slice(0, 6) + '-' + j.slice(6) : j);
const showJumin = (j, mask) => (mask && j.length === 13 ? j.slice(0, 6) + '-' + j.slice(6, 7) + '******' : fmtJumin(j));
const b64u8 = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));
function noZip() {
  if (typeof JSZip !== 'undefined') return false;
  alert('압축 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인하세요.');
  return true;
}
/* --- 브라우저 설정(localStorage): 모든 읽기·쓰기는 이 함수들로. 막힌 브라우저에서도 멈추지 않고, 백업 대상 키를 바꾸면 자동 백업 예약 --- */
function lsGet(k, d = null) {
  try {
    const v = localStorage.getItem(k);
    return v === null ? d : v;
  } catch (e) {
    return d;
  }
}
function lsSet(k, v) {
  try {
    localStorage.setItem(k, v);
  } catch (e) {}
  if (typeof bkLsKey === 'function' && bkLsKey(k)) bkDirty();
}
function lsDel(k) {
  try {
    localStorage.removeItem(k);
  } catch (e) {}
  if (typeof bkLsKey === 'function' && bkLsKey(k)) bkDirty();
}
function lsJson(k, d = {}) {
  try {
    return JSON.parse(lsGet(k, 'null')) || d;
  } catch (e) {
    return d;
  }
}
const lsSetJson = (k, v) => lsSet(k, JSON.stringify(v));
// 예상하지 못한 오류가 나면 조용히 멈추지 않고 상태 줄에 알림
function showErr(e) {
  try {
    const m = document.getElementById('msg');
    if (m) {
      m.style.color = '#dc2626';
      m.textContent = '※ 처리 중 오류가 났습니다: ' + (e && e.message ? e.message : e) + ' — 화면을 새로 고친 뒤 다시 해 보세요.';
    }
  } catch (x) {}
}
window.addEventListener('error', e => showErr(e.error || e.message));
window.addEventListener('unhandledrejection', e => showErr(e.reason));
let wb = null;
let mode = 'info';
// 사업 구분: nb = 앵커늘봄학교 고도화 1권역, aisw = AISW교육센터, 그 밖 = 사업 관리에서 만든 사업(설정은 bizCfg — 00b) / srcHwp = 지금 표가 한글 신청서 자료로 만들어졌는지(늘봄·AISW 공통)
let biz = 'nb',
  srcHwp = false,
  aiswLoaded = false,
  aiswBuilt = null,
  hwpFlash = '';
let aisw = { ym: '', apps: [] };
const titles = { info: '2026년 10월 강사료 강사정보', days: '' };
const $ = id => document.getElementById(id);
// 화면(#paper) 안의 요소 이벤트: 누른 곳에서 sel에 맞는 요소를 찾아 fn(요소, 이벤트)
// onPaper('click', sel, fn) · 그 화면에서만: onPaper('click', sel, 'stat', fn)
function onPaper(type, sel, onlyMode, fn) {
  if (typeof onlyMode === 'function') [fn, onlyMode] = [onlyMode, null];
  $('paper').addEventListener(type, e => {
    if (onlyMode && mode !== onlyMode) return;
    const t = e.target.closest && e.target.closest(sel);
    if (t) fn(t, e);
  });
}
// 대화창: 같은 id의 <dialog>가 없으면 만들고 돌려줌. cls를 주면 class를 그것으로 바꿈
function dlgGet(id = 'tmDlg', cls) {
  let d = $(id);
  if (!d) {
    d = document.createElement('dialog');
    d.id = id;
    document.body.appendChild(d);
  }
  if (cls !== undefined) d.className = cls;
  return d;
}
const canPick = typeof window.showSaveFilePicker === 'function';
$('title').value = titles.info;
// 제목 기본값 = 불러온 파일 이름(확장자 제외). 강사정보·월별 수업일수 모두. 직접 고친 제목은 다른 파일을 불러오기 전까지 유지
let titleSrc = '';
function defaultTitles() {
  const base = String(loadedFname || '')
    .replace(/\.(xlsx|xlsm|xls)$/i, '')
    .trim();
  if (!base || base === titleSrc) return;
  titleSrc = base;
  titleUser = null; // 새 파일을 불러오면 직접 고친 제목은 풀고 파일 이름으로
  titles.info = base;
  titles.days = base;
  if (mode === 'info' || mode === 'days') $('title').value = base;
}
// 강사 인적사항·월별 출강 내역은 제목 하나를 같이 씀(한쪽에서 고치면 다른 쪽도 같음, 통합 저장·PDF도 같은 제목)
// 기본값: 불러온 엑셀이면 파일 이름, 수기 입력·지급신청서 자료면 「○○○○년 ○월 (사업) 강사료」
let titleUser = null;
function titleAuto() {
  const base = String(loadedFname || '')
    .replace(/\.(xlsx|xlsm|xls)$/i, '')
    .trim();
  if (wb && base && !srcInternal && !srcHwp) return base;
  const { y, m } = curYM();
  return `${y}년 ${m}월 ${bizCfg().word} 강사료`;
}
function curTitle() {
  const t = titleUser ?? titleAuto();
  titles.info = t;
  titles.days = t;
  return t;
}
// 저장 파일명 / 폴더 직접 고르기
$('fnameLoaded').addEventListener('click', () => {
  if (!loadedFname) {
    $('msg').textContent = '먼저 엑셀 파일을 불러오세요.';
    return;
  }
  $('fname').value = loadedFname.replace(/\.(xlsx|xlsm|xls)$/i, '');
  $('fname').focus();
});
// 엑셀 파일을 불러오면 저장 파일명 기본값 = 불러온 파일 이름 그대로 (저장 창에서 폴더·이름은 고칠 수 있음)
let autoFname = '';
function setAutoFname(v) {
  $('fname').value = v;
  autoFname = v;
}
function clearAutoFname() {
  if (autoFname && $('fname').value.trim() === autoFname) $('fname').value = '';
  autoFname = '';
}
$('fnameClear').addEventListener('click', () => {
  $('fname').value = '';
  $('fname').focus();
});
if (!canPick) {
  $('pick').checked = false;
  $('pick').disabled = true;
  $('pickHint').textContent =
    '이 브라우저는 폴더 고르기를 지원하지 않아 [다운로드] 폴더에 위 파일명으로 저장됩니다. (크롬·엣지에서는 폴더·파일명을 직접 고를 수 있습니다)';
} else {
  // 기본값 = 꺼짐([다운로드] 폴더로 저장 → 다운로드 기록에 남음). 이 PC에서 직접 켠 적이 있으면 그 값을 기억
  if (lsGet('pickSave') === '1') $('pick').checked = true;
  $('pick').addEventListener('change', () => {
    lsSet('pickSave', $('pick').checked ? '1' : '0');
  });
}
// 엑셀 기능에 필요한 라이브러리(인터넷에서 받아 옴)를 못 불러왔으면 처음부터 알림
let libMissing = false;
(() => {
  const miss = [
    ['XLSX', '엑셀 읽기'],
    ['ExcelJS', '엑셀 저장'],
    ['JSZip', '양식 파일 채우기']
  ]
    .filter(([k]) => typeof window[k] === 'undefined')
    .map(([k, v]) => `${v}(${k})`);
  if (!miss.length) return;
  libMissing = true;
  const row = $('saveInfoRow');
  row.style.display = 'flex';
  row.classList.add('bad');
  $('reDl').style.display = 'none';
  $('saveInfo').innerHTML =
    `※ <b>이 PC에서는 엑셀 기능을 쓸 수 없습니다</b> — ${esc(miss.join(', '))} 프로그램을 인터넷(cdn.jsdelivr.net)에서 불러오지 못했습니다. 인터넷 연결을 확인하거나, 기관 보안 프로그램·방화벽이 이 주소를 막고 있는지 전산 담당자에게 확인해 주세요. (불러오기·저장 버튼이 동작하지 않습니다)`;
})();
$('stampOn').checked = false; // 도장칸은 기본 꺼짐
// 개인정보 가리기는 페이지를 열 때마다 항상 체크된 상태로 시작
['mask', 'maskAcc', 'maskTel'].forEach(id => {
  $(id).checked = true;
});
