/* =====================================================================
   사업 설정표: 사업마다 달라지는 것을 한곳에 (화면 곳곳에서 biz === 'aisw' 로 나누던 것을 bizCfg()로)
   - 기본 두 사업(nb = 앵커늘봄학교 고도화 1권역, aisw = AISW교육센터)은 BIZ_BASE, 관리자가 고친 값 · 새로 만든 사업은 bizList(IndexedDB, 서버 동기화 19b 'bz|list')
   - 자료의 사업 열쇠(nb · aisw · 새 사업 b…)는 바꾸지 않음 — 이름 · 설정만 여기서 바꿈
   - 문구 안의 {연도}는 지금 달의 연도(bizText)
   - 사업 관리 화면은 19f_bizmgr.js. 담당자는 자기 사업의 BIZ_MINE 칸만(bizOv), 관리자는 전부
   ===================================================================== */
const BIZ_FIELDS = {
  group: '묶음',
  name: '이름',
  full: '정식 명칭',
  word: '파일 · 제목에 쓰는 짧은 이름',
  appLec: '지급신청서 제목(강사료)',
  appFee: '지급신청서 제목(자문료)',
  payFmt: '대량청구 청구내역 서식(강사료)',
  payFeeFmt: '대량청구 청구내역 서식(자문료)',
  acqHead: '집행현황(취득신고) 제목 앞말',
  org: '지급신청서 소속 기본값',
  appFmt: '지급신청서 내용 서식',
  boss: '지급신청서 서명란',
  payClass: '대량청구 기본 학급'
};
const BIZ_BASE = {
  nb: {
    key: 'nb',
    group: '초등돌봄·교육',
    name: '앵커늘봄학교 고도화 1권역',
    full: '앵커늘봄학교 고도화 1권역',
    word: '초등돌봄·교육',
    ways: { xls: true, man: true, app: true },
    app: false, // 강사료 자료를 주로 한글 지급신청서로 받는가(지급신청서 자료를 먼저 적용)
    ins: true, // 산재 · 고용보험 공제
    kind: 'class', // 수업 자료 모양: class 학교 수업 / train 연수 · 강의(아래 LES_KIND)
    unit: '', // 연수 · 강의의 기본 단가(원) — 빈칸이면 LES_KIND.train.unit
    mark: 'O', // 지급신청서 비고 확인 표시
    appLec: '(2차년도)앵커 늘봄학교 고도화 방과후강사 인건비 지급 신청서', // 사업명 「앵커 늘봄학교 고도화」는 고유명사
    appFee: '(2차년도)앵커 늘봄학교 고도화 자문료 지급 신청서',
    payFmt: '<25.P4C.25.N2>_{지출일}_앵커늘봄_외부인건비(지자체)_{월}월_{이름}({학급}_2학기)',
    payFeeFmt: '<25.P4C.25.N2>_{지출일}_앵커늘봄_자문료(지자체)_{월}월_{이름}',
    acqHead: '초등돌봄·교육 방과후학교',
    org: '프리랜서',
    appFmt: '{월}월 집합형 돌봄({구분})', // 지급신청서 「내용」: {월} · {구분}(주강사/보조강사)
    boss: '', // 지급신청서 서명란(사업책임자 이름) — 빈칸이면 이름 자리를 비운 문구(09 APP_DEF.boss)
    payClass: '초등학교', // 대량청구 청구내역의 {학급} 기본값
    hwpTag: '', // 개인별 한글 신청서 「내용」의 사업 이름을 바꿀 말(빈칸 = 양식 그대로)
    logo: 'nb',
    on: true,
    order: 10
  },
  aisw: {
    key: 'aisw',
    group: 'AISW교육센터',
    name: 'AISW교육센터',
    full: 'AISW교육센터',
    word: 'AISW교육센터',
    ways: { xls: true, man: true, app: true },
    app: true,
    ins: false,
    kind: 'class',
    unit: '',
    mark: '○',
    appLec: '{연도}년 디지털새싹 강사 인건비 지급 신청서',
    appFee: '{연도}년 디지털새싹 자문료 지급 신청서',
    payFmt: '{연도}년 디지털새싹 {월}월 외부강사료',
    payFeeFmt: '{연도}년 디지털새싹 {월}월 자문료',
    acqHead: '디지털새싹',
    org: '',
    appFmt: '{월}월 집합형 돌봄({구분})',
    boss: '',
    payClass: '초등학교',
    hwpTag: '디지털새싹',
    logo: 'aisw',
    on: true,
    order: 90
  }
};
// 처음 쓰는 사업 설정표: 기본 두 사업 + 초등돌봄·교육 세부 사업 두 개(1권역 설정을 복사해 이름만 바꿈 — 관리자가 사업 관리에서 고침)
const BIZ_SEED = [
  { from: 'nb', key: 'vac', name: '방학집중형', full: '2026년 초등학교 방과후 프로그램 공급사업(방학집중형)', word: '방학집중형', order: 20 },
  { from: 'nb', key: 'rural', name: '소외지역형', full: '2027년 초등학교 방과후 프로그램 공급사업(소외지역형)', word: '소외지역형', order: 30 }
];
// 사업 설정표 = 저장해 둔 목록(없으면 기본) — 화면이 바로 쓸 수 있게 localStorage에도 사본(bizListC), 원본은 IndexedDB 'bizList'
function bizSeed() {
  return [BIZ_BASE.nb, ...BIZ_SEED.map(({ from, ...s }) => ({ ...JSON.parse(JSON.stringify(BIZ_BASE[from])), hwpTag: '', ...s })), BIZ_BASE.aisw];
}
function bizNorm(list) {
  const out = (Array.isArray(list) && list.length ? list : bizSeed()).map(x => {
    const base = BIZ_BASE[x.key] || BIZ_BASE.nb;
    return { ...base, ...x, ways: { ...base.ways, ...(x.ways || {}) } };
  });
  ['nb', 'aisw'].forEach(k => out.some(x => x.key === k) || out.push({ ...BIZ_BASE[k] })); // 기본 두 사업은 지울 수 없음
  return out.sort(bizCmp);
}
// 목록 순서는 언제나 가나다순: 묶음 → 이름(한글 다음 영문). 사업 구분 줄 · 사업 관리 목록 · 복사할 사업이 모두 이 순서
const bizKo = (a, b) => String(a || '').localeCompare(String(b || ''), 'ko');
function bizCmp(a, b) {
  return bizKo(a.group, b.group) || bizKo(a.name, b.name);
}
const bizGroups = () => [...new Set(BIZ.map(x => x.group || '').filter(Boolean))].sort(bizKo); // 지금 있는 묶음(사업이 없는 묶음은 저절로 빠짐)
// 담당자도 고치는 칸(자기 사업만) — 사업마다 따로 저장(IndexedDB 'bizOv', 동기화 19b 'bz|사업' = 그 사업 담당자가 씀)
// 나머지(묶음 · 이름 · 정식 명칭 · 로고 · 수업 자료 모양 · 추가 · 종료 · 순서)는 관리자만 → 'bz|list'
const BIZ_MINE = [
  'word',
  'appLec',
  'appFee',
  'payFmt',
  'payFeeFmt',
  'acqHead',
  'org',
  'appFmt',
  'boss',
  'payClass',
  'ways',
  'ins',
  'mark',
  'unit',
  'hwpLine'
];
let BIZ_LIST = bizNorm(lsJson('bizListC')),
  BIZ_OV = lsJson('bizOvC') || {};
function bizApplyOv(list) {
  return list.map(x => {
    const o = BIZ_OV[x.key];
    let y = x;
    if (o) {
      y = { ...x, _by: o.by || '', _at: o.at || 0 };
      BIZ_MINE.forEach(f => {
        if (o[f] !== undefined) y[f] = f === 'ways' ? { ...x.ways, ...o.ways } : o[f];
      });
    }
    return y.kind === 'train' && y.ins ? { ...y, ins: false } : y; // 연수 · 강의 모양(아래 LES_KIND)은 보험 공제를 하지 않음 — 담당자 칸에 예전 값이 남아 있어도
  });
}
let BIZ = bizApplyOv(BIZ_LIST);
const bizCfg = (b = biz) => BIZ.find(x => x.key === b) || BIZ.find(x => x.key === 'nb') || BIZ[0];
/* 수업 자료 모양(사업 설정 kind): 수업 자료를 무엇으로 부르고 어떤 칸을 쓰는가
   - class 학교 수업: 주강사 · 학교명 · 프로그램 + 보조강사 칸, 내역 검토에 보험료 집계 · 취득신고
   - train 연수 · 강의: 강사 · 장소 · 연수 프로그램명, 보조강사 칸 없음, 보험 공제 없음(내역 검토는 인적사항 · 출강 내역만), 기본 단가는 사업 설정(unit)
   낱말은 이 두 벌만 씁니다 — 「월별 수업 일수」 시트를 머리글로 찾는 곳(01 findDaysHeader · 11 가져오기 · 15 · 18 · 22b)이 lesHead · lesIdx로 두 벌을 모두 알아봄 */
const LES_KIND = {
  class: { label: '학교 수업', main: '주강사', place: '학교명', prog: '프로그램', sub: true },
  train: {
    label: '연수 · 강의',
    main: '강사',
    place: '장소',
    prog: '연수 프로그램명',
    sub: false,
    unit: 100000,
    line: '{학년도}년도 앵커늘봄학교 {학기} 프로그램 강사연수'
  }
};
const lesKind = (b = biz) => (LES_KIND[bizCfg(b).kind] ? bizCfg(b).kind : 'class');
const lesW = (b = biz) => LES_KIND[lesKind(b)];
const isTrain = (b = biz) => lesKind(b) === 'train';
// 연수 · 강의 사업의 개인별 한글 지급신청서 「내용」 첫 줄(사업 설정 hwpLine) — 양식 문구(「… 주강사 업무」) 대신 이 문구 + 줄마다 「- 연수 프로그램명」
// 문구는 사업 설정에 적은 것, 비우면 기본 문구(LES_KIND.train.line). {학년도} · {학기}는 귀속 연월로 채움
// 자동: 3~7월 1학기 · 8월 여름방학 · 9~12월 2학기 · 1~2월 겨울방학(앞 학년도). 7월 · 12월은 학기와 방학이 겹치는 달(TERM_MIXED) — 기안마다 바꿀 수 있음(18f)
const TERMS = ['1학기', '여름방학', '2학기', '겨울방학'];
const TERM_MIXED = { 7: '여름방학', 12: '겨울방학' }; // 겹치는 달 → 자동(학기) 말고 될 수 있는 값
const termOf = (y, m) => ({
  year: +m >= 1 && +m <= 2 ? +y - 1 : +y,
  term: +m <= 2 ? '겨울방학' : +m <= 7 ? '1학기' : +m === 8 ? '여름방학' : '2학기'
});
function trainLine(b = biz, y, m, term) {
  if (!isTrain(b)) return '';
  const t = String(bizCfg(b).hwpLine || '').trim() || LES_KIND.train.line;
  if (!+y || !+m) return t;
  const o = termOf(y, m);
  return t.replace(/\{학년도\}/g, o.year).replace(/\{학기\}/g, TERMS.includes(term) ? term : o.term);
}
const trainUnit = (b = biz) => +String(bizCfg(b).unit ?? '').replace(/[^\d]/g, '') || LES_KIND.train.unit; // 연수 · 강의 기본 단가
// 머리글 칸 c가 그 뜻(main 강사 · place 장소 · prog 프로그램)인가 — 두 벌 가운데 어느 낱말이든
const lesHead = (c, f) => Object.values(LES_KIND).some(w => w[f] === String(c ?? '').trim());
const lesIdx = (head, f, a = 0, b = head.length - 1) => head.findIndex((c, k) => k >= a && k <= b && lesHead(c, f));
const bizApp = (b = biz) => !!bizCfg(b).app; // 강사료 자료를 주로 지급신청서로(예전 biz === 'aisw' 자리)
const bizText = t => String(t || '').replace(/\{연도\}/g, typeof aiswYM === 'function' ? aiswYM().y : new Date().getFullYear());
const bizOk = b => BIZ.some(x => x.key === b);
// 처리 방식(사업 관리에서 고름): 자료 등록 단계 막대 · 왼쪽 「자료 등록」이 고른 방식만. 자문료는 늘 지급신청서 등록(자문료는 수기 입력이 없음)
const bizWayOk = m => (m === 'hwp' ? isFee() || bizCfg().ways.app : m === 'edit' || m === 'ros' ? !isFee() && bizCfg().ways.man : true);
function bizSetList(list, save = true) {
  BIZ_LIST = bizNorm(list.map(({ _by, _at, ...x }) => x));
  lsSetJson('bizListC', BIZ_LIST);
  BIZ = bizApplyOv(BIZ_LIST);
  if (save) return idb.set('bizList', BIZ_LIST);
}
// 사업 하나의 담당자 칸(o = null 이면 지움) / 통째로(동기화로 받은 것)
function bizSetOv(key, o, save = true) {
  if (o) BIZ_OV[key] = o;
  else delete BIZ_OV[key];
  return bizSetOvAll(BIZ_OV, save);
}
function bizSetOvAll(ov, save = true) {
  BIZ_OV = { ...(ov || {}) };
  lsSetJson('bizOvC', BIZ_OV);
  BIZ = bizApplyOv(BIZ_LIST);
  if (save) return idb.set('bizOv', BIZ_OV);
}
const bizMinePick = x => Object.fromEntries(BIZ_MINE.map(f => [f, f === 'ways' ? { ...x.ways } : x[f]]));
// 왼쪽 「사업 구분」: 묶음별로, 종료된 사업은 접어 둠
function bizSelDraw() {
  let me = null; // 19c가 아직 안 읽혔으면(시작 순서) 거르지 않음
  try {
    me = DB.me;
  } catch (e) {}
  const can = x => !me || dbCan(x.key), // 로그인했으면 접근할 수 있는 사업만
    live = BIZ.filter(x => x.on && can(x)),
    ended = BIZ.filter(x => !x.on && can(x)),
    groups = [...new Set(live.map(x => x.group || ''))];
  const lab = x =>
    `<label${x.key === biz ? ' class="on"' : ''}><input type="radio" name="biz" value="${esc(x.key)}"${x.key === biz ? ' checked' : ''}>${esc(x.name)}</label>`;
  $('bizSel').innerHTML =
    groups
      .map(g => {
        const items = live.filter(x => (x.group || '') === g);
        return (g && items.some(x => x.name !== g) ? `<span class="bz-g">${esc(g)}</span>` : '') + items.map(lab).join(''); // 묶음 이름 = 사업 이름 하나뿐이면 제목 생략
      })
      .join('') +
    (ended.length
      ? `<details class="bz-end"${ended.some(x => x.key === biz) ? ' open' : ''}><summary>종료된 사업 ${ended.length}개</summary>${ended.map(lab).join('')}</details>`
      : '');
}
