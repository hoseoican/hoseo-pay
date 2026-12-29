/* ---------- 사용 방법 창 (2026.12.29-6): 사용자 매뉴얼 보기 · 내려받기 + 화면 따라 하기 ----------
   매뉴얼 PDF는 프로그램과 같은 주소의 manual/ 폴더(늘 같은 파일 이름)에 있어 새 탭에서 브라우저 PDF 보기로 열림.
   매뉴얼을 다시 만들면 manual/ 의 두 파일을 바꾸고 src/manual.json(판 · 기준 버전 · 쪽수)을 고침 — README 「사용자 매뉴얼」 */
const MANUAL = '@@json:manual.json@@';
const MAN_HOME = 'https://hoseoican.github.io/hoseo-pay/';
const MAN_KINDS = [
  { k: 'short', file: 'manual-short.pdf', name: '짧은 판', note: '자주 쓰는 기능' },
  { k: 'full', file: 'manual-full.pdf', name: '전체판', note: '모든 화면' }
];
// 인터넷 주소로 열었으면 그 주소 기준, 파일로 열었으면 공식 주소. ?v= 는 새 판이 바로 보이게(브라우저가 예전 파일을 기억하지 않게)
const manUrl = file =>
  new URL(`manual/${file}?v=${encodeURIComponent(MANUAL.v)}`, /^https?:/.test(location.protocol) ? location.href : MAN_HOME).href;
const manFile = m => `강사료 시스템 사용자 매뉴얼 V${MANUAL.v} (${m.name}).pdf`;
const manBase = () => `V${MANUAL.v} · 버전 ${MANUAL.app} 기준`;
function manRows() {
  return MAN_KINDS.map(m => {
    const u = eAttr(manUrl(m.file));
    return `<li class="mn-row"><span class="mn-t"><b>${m.name}</b><small>${m.note} · ${MANUAL[m.k]}쪽</small></span>
      <a class="mn-a go" href="${u}" target="_blank" rel="noopener" data-man="${m.k}" aria-label="${m.name} 보기 (새 탭)">보기</a>
      <a class="mn-a" href="${u}" download="${eAttr(manFile(m))}" data-mandl="${m.k}" aria-label="${m.name} 내려받기">내려받기</a></li>`;
  }).join('');
}
function manOpen() {
  const d = dlgGet('tmDlg', 'per mndlg');
  d.innerHTML = `<h3>사용 방법</h3>
    <section aria-labelledby="mnH1"><h4 id="mnH1">사용자 매뉴얼 <small>${manBase()}</small></h4>
      <ul class="mn-list">${manRows()}</ul>
      <p class="td-sub">[보기]는 새 탭에서 열립니다. 프로그램이 바뀌면 매뉴얼도 같은 자리에서 새 판으로 바뀝니다.</p></section>
    <section aria-labelledby="mnH2"><h4 id="mnH2">화면 따라 하기</h4>
      <div class="mn-row"><span class="mn-t"><small>사업 구분부터 다음 단계 띠까지, 화면의 주요 위치를 차례로 짚어 줍니다.</small></span><button type="button" class="ghost" id="mnTour">따라 하기 시작</button></div></section>
    <div class="tm-act"><button type="button" class="ghost" id="tmNo">닫기</button></div>`;
  d.querySelector('#tmNo').onclick = () => d.close();
  d.querySelector('#mnTour').onclick = () => {
    d.close();
    tourStart(true);
  };
  if (!d.open) d.showModal();
}
$('tourBtn').addEventListener('click', manOpen);
// 로그인 화면: 로그인 전에도 매뉴얼을 볼 수 있게
$('gateMan').innerHTML =
  `사용자 매뉴얼 <small>V${MANUAL.v}</small> ` +
  MAN_KINDS.map(
    m =>
      `<a href="${eAttr(manUrl(m.file))}" target="_blank" rel="noopener" data-man="${m.k}" aria-label="사용자 매뉴얼 ${m.name} 보기 (새 탭)">${m.name}</a>`
  ).join(' · ');
