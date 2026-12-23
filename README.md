# 호서대학교 강사료·자문료 통합 처리 시스템

브라우저에서 여는 HTML 한 파일(`index.html`)짜리 프로그램입니다. GitHub Pages로 배포합니다. 자료는 각 PC 브라우저(IndexedDB·localStorage)에 암호화해 저장되고, 데이터베이스(Supabase)를 연결하면 암호문으로만 올라가 다른 PC와 같이 씁니다.

## 고치는 방법
1. `src/` 안의 파일을 고칩니다. **`index.html`은 직접 고치지 않습니다**(빌드 결과물).
2. 버전 올리기: `src/js/00_core.js`의 `APP_VERSION`(날짜, 같은 날 여러 번이면 -2, -3 …)
3. `python3 build.py` → `index.html`이 새로 만들어집니다(파이썬 표준 라이브러리만 사용).
4. `python3 tests/run_all.py`로 회귀 시험(준비는 `tests/README.md`).
   - 코드 모양 맞추기(선택): `npx prettier@3 --write "src/js/*.js"` (설정 `.prettierrc.json`)
5. `src/`와 `index.html`을 함께 커밋합니다. `python3 build.py --check`로 둘이 맞는지 확인할 수 있습니다.

## 구조
```
build.py                 src/ → index.html (include·asset 펼치기)
src/index.html           틀: <head>, 외부 라이브러리(XLSX·ExcelJS·JSZip CDN), include 목록
src/css/app.css          화면 디자인(인쇄·저장 문서는 흑백·맑은 고딕)
src/css/layout.css       화면 구성(2026.12.22-2, app.css 뒤에 읽힘): 왼쪽 메뉴 · 제목 줄 · 단계 칸 · 기안/달 · 표 위 줄 · 접는 칸 · 안내 · 좁은 화면 — 화면 모양은 여기서 고칩니다
src/html/body.html       화면 틀(왼쪽 메뉴·각 탭의 입력칸·대화창)
src/js/                  스크립트 — 번호 순서대로 하나로 합쳐져 같은 전역 범위에서 실행
  00_core.js               버전, 공통 함수(showMsg 상태 줄 알림 · busyBtn 「저장 중…」 버튼 · lsGet/lsSet/lsDel/lsJson/lsSetJson 브라우저 설정 · dlgGet 대화창 · onPaper 화면 안 버튼 이벤트), 시작 준비
  00b_biz.js               사업 설정표(BIZ): 사업마다 처리 방식 · 보험료 공제 · 제목 · 서식 · 학급 · 서명란, 담당자 칸(bizOv)
  01_sheet_mode.js         시트 판별, 탭(모드) 전환, 화면 머리
  02_load_preview.js       엑셀 불러오기, 미리보기 체크박스, 성명 조회
  03_excel_export.js       엑셀 저장: 강사 인적사항·월별 출강 내역 시트 채우기, 통합 엑셀
  04_download.js           파일 내려받기·저장 위치·저장 확인, 강사정보 시트, 보험료 그룹
  05_pdf_render.js         화면 그리기 render(탭별로 나눔, 끝나면 안내 guideDraw) · renderSheet(인적사항·출강 내역 표) · 날인란
  06_insurance.js          보험료 산출·취합
  06b_ins_person.js        보험료 집계 › 개인별 현황표 저장(강사마다 PDF 한 장 → ZIP): 자료 → 확인 창 → 그리기 → PDF → 저장
  06c_ins_month.js         「다른 기안 강사료 합산」에서 고른 기안 → 개인별 현황표 묶음(모두 선택 = 이 달 전체 기안). 보험료 집계는 이 기안 + 겹치는 강사 합산
  07_pay.js                대량청구 일괄등록(연구행정 시스템 양식)
  07a_lock.js              PC 자료 잠금(로그인 비밀번호로 IndexedDB 자료를 잠금 · 그날 자정까지 유지)
  08_reg.js                인력 등록 파일
  09_app.js                지급신청서(증빙)
  09b_bizfield.js          사업 설정 칸: 화면에서 고치면 「이번만 적용 중」, [이 사업 설정으로 저장]으로 사업 설정에 기억 · 예전 PC 기억 옮기기
  10_manual.js             수기 입력: 동명이인, 입력 자료 → 엑셀(메모리), 화면, 일괄 변경
  11_lesson_import.js      엑셀에서 수업 가져오기
  12_timeline.js           수기 입력 월 타임라인, 기안 운영 기간 (상태 TL)
  13_roster.js             강사 명부·전체 명부·빈칸 자동 채우기 (상태 ROS)
  13b_card.js              강사 카드(PDF) → 강사 명부(인적사항·계좌·서명), 새 기안 자동 만들기 · pdf.js는 필요할 때 CDN에서 불러옴
  13c_sig.js               강사 명부 서명 창: 마우스·터치·펜으로 그리기, 그림 파일 넣기, 지우기
  13d_pool.js              공용 강사 명단(모든 사업 강사를 한 사람 한 줄로)
  13e_bank.js              통장 사본 그림(명부 칸 · 개인별 지급신청서에 넣기)
  13f_pool_import.js       인력 명단 엑셀 불러오기 → 공용 강사 명단
  13g_crop.js              그림 다듬기 공통(점 네 개로 자르기 · 펴기 · 여백 자동 · 돌리기) + 명부 서명 · 통장 사본 칸에 파일 바로 놓기
  13h_pool_img.js          공용 강사 명단의 통장 사본 · 서명(강사마다 한 벌, IndexedDB 'poolImg', 동기화 pp|@img|…). 명부 줄에 그림이 없으면 이것을 씀(rosImg)
  13i_docs.js              강사서류에서 불러오기 + 새 자료 알림(강사서류 서버 sync · fget 읽기만, 접근 코드는 잠긴 비밀 값 docsCode, 받은 자료 'docsLink'는 백업 · 동기화에서 뺌)
  14_manual_backup.js      예전 수기 입력 백업 파일 읽기(단추는 없앰 — 「데이터 백업·복원」에서 엶)
  15_acq.js                피보험자격 취득신고
  16_hwp_read.js           한글 지급신청서(.hwpx·.hwp): 저장 자료 기본, 파일에서 표의 칸 꺼내기(hwpx · 옛 hwp), 등록
  16b_hwp_fields.js        신청서의 칸 → 값: 머리글로 값 찾기(hwpFields), 일시 · 산출근거 · 계좌 풀이, 신청서 한 건으로(hwpToApp)
  16c_hwp_book.js          등록한 신청서 자료 → 화면용 표(메모리 엑셀) · 지급신청서(증빙) 줄
  17_biz_hwp_tab.js        사업 구분 전환, 지급신청서 등록 탭, 강사 이력
  18_hwp_out.js            개인별 지급신청서(한글) 출력
  18b_hwp_parts.js         개인별 지급신청서: 넣을 서류 고르기(신청서·이력서·통장 사본·동의서), 서명 그림 넣기
  18d_hwp_conv.js          개인별 지급신청서 저장 형식(한글 / PDF · 한글 변환): 묶음에 넣는 변환 실행 파일(PDF로 변환.bat — 배치 머리 + 파워셸, 한글 자동화로 PDF 저장)·안내
  18e_hwp_once.js          개인별 지급신청서 「이번만 바꿔 넣기」: 기안명(내용 첫 줄)·내용·장소·일시·시간·산출근거·소속을 모든 사람에게 같은 문구로(저장 안 함, 만들기 전 확인)
  19_tooltip_db.js         ⓘ 툴팁, Supabase 연동(통신 · 암호화 · 신청서/강사 이력 동기화)
  19a_db_sql.js            Supabase 초기 설정 SQL(표 · 역할/사업별 권한 RLS · 직원 관리 함수) — 시험 t_dbsql.py가 PGlite로 실제 실행
  19e_updates.js           업데이트 내역(src/changes.json) · 새로 바뀐 점 카드 · 새 버전 알림 띠(version.json)
  19d_perf.js              응답 시간 상자(관리자에게만: 실행 · 회선 시간, 최근 5건)
  19c_db_auth.js           연결 설정 · 로그인(이름 + 비밀번호) · 계정 단추 · 비밀번호 변경 · 직원 관리
  19b_db_store.js          Supabase 작업 자료 동기화(pay_store): 수기 입력 기안·불러온 기안·처리 현황·양식을 단위로 나눠 암호문으로
  19f_bizmgr.js            사업 관리 창(사업 추가 · 종료 · 설정, 보험료 기준)
  20_history_stat.js       월별 지급 이력, 처리 현황(진행 표 [이어서 하기] · [하기]), 공제 통계 (상태 STAT)
  20b_budget.js            예산 현황(처리 현황 위쪽): 예산 설정, 지출 완료·지출 예정(자동)·잔액, 추가 예정
  20c_ins_skip.js          보험료 제외 기안: 지급 청구 「보험료 제외」 체크(기안·달마다 payHist 그룹 noIns), insOn() — 산재·고용 공제 없이 기타소득세만, 합산·단계에서 빠짐
  21_stat_actions.js       처리 현황 동작: 바꾸기 · 누르기(지출 처리 · [예정일대로 지출 처리]) · 그 달 엑셀 저장 단추(강사료 = 사용 현황표 양식, 자문료 = 명세) · [하기]
  21b_ledger.js            사용 현황표: 예전 기록을 보여 주는 표, [사용 현황표 엑셀 저장]의 워크북 만들기
  22_drafts.js             기안(엑셀 작업 공간) 자료: 저장 · 열기 · 추가 · 지우기 · 시작할 때 읽기
  22a_insx.js              다른 기안 강사료 합산: 같은 달 다른 기안 읽기 · 「다른 기안 강사료 합산」 목록 · 고르기 (상태 INSX)
  22b_xgian.js             다른 기안 같은 강사: 인적사항 합산 · 출강 내역·취득신고 목록에 넣기 + 함께 지급(한 달 합산 지급, 처리 현황은 기안별 몫)
  22c_gian_box.js          기안 선택 상자(#gianBar): 목록 · 열기 · 이름 바꾸기 · 보관 · 지우기 · 눌림 처리 (상태 GB)
  22d_review_month.js      내역 검토 월별 띠 · 처리 현황 기록만 있는 달 (상태 RV)
  22e_search.js            강사 · 학교 · 기관 검색(기안 상자 줄 오른쪽), 바깥을 누르면 목록 닫기 (상태 SR)
  23_worksets.js           수기 입력 기안, 내역 검토·자료 등록·지급 청구 단계 막대
  23b_guide.js             쉽게 따라가기: 확인할 것 목록 · 빈 화면 안내 · 다음 단계 띠 · 사용 방법(따라 하기)
  24_backup_start.js       데이터 백업·복원, 시작할 때 실행
src/assets/              내장 양식(대량청구·인력등록·지급신청서 .xlsx, 한글 .hwpx)·로고(.png) — 예시 개인정보를 지운 원본
tests/                   playwright 회귀 시험
```
`@@asset:assets/파일@@` 자리에 그 파일의 base64가 들어가므로, 양식을 바꾸려면 `src/assets/`의 파일만 바꾸면 됩니다.

## 지킬 것
- 저장되는 엑셀·한글 문서의 시트 이름·제목·열 이름은 공식 양식이라 바꾸지 않습니다.
- 실제 개인정보가 든 파일·결과물은 저장소(공개)에 올리지 않습니다.

## 코드 쓰는 규칙
- 상태 줄 알림은 `showMsg(글, 색)`, 오래 걸리는 버튼은 `busyBtn(버튼, '저장 중…')`, 위험한 작업은 `confirm(…)`으로 한 번 더 묻기.
- 화면 글자는 업무 용어, 설명은 ⓘ 툴팁(`.hint.tip`). 화면에서는 「개인식별번호」(저장 문서 열 이름은 공식 양식 그대로).
- 저장 자료(IndexedDB) 형식은 더하기만 하고, 예전 형식도 읽히게 둡니다.

## 화면 구성 규칙 (2026.12.22-2)
- 화면 틀: 왼쪽 메뉴 → 제목 줄(`#pageHead`, 저장 단추는 `#actBar`) → 단계 칸(`#revFlow`) → 기안 · 달(`#ctx`) → 표 위 한 줄(`#optCard > [id$=Row]`) → 확인할 것(`#chkBox`) → 서식(`#paperBox > #paper`) → 다음 단계 띠(`#nextBar`).
- 어느 줄을 보일지는 CSS가 정합니다: `body[data-mode]`(화면) · `[data-src]`(none/man/hwp/xls) · `[data-part]`(lec/fee). 스크립트에서 `style.display`로 줄을 켜고 끄지 않습니다.
- 단추는 class로: 주 단추(자주 바탕, 화면마다 1개) · `ghost`(보조) · `danger`(위험 — 확인 창) · `b-apply`(자료 적용) · `b-sub`(강조 보조) · `sm`(작게). 인라인 색을 쓰지 않습니다.
- 「※ 확인 필요」 같은 알림은 상태 줄에 쓰지 않고 `chkAdd(누구, 무엇, 고칠 곳)` / `chkList(…)`로 「확인할 것」에 모읍니다(23b).
- 칸과 그 설명(ⓘ)은 `<span class="tg">`로 묶어 줄이 바뀔 때 같이 넘어가게 합니다.
- 넓은 표는 자기 상자 안에서만 가로로 밀리게 합니다(`#paperBox` · `.escroll` · `.payscroll` · `.st-scroll`). 화면 전체(`#main`)가 옆으로 밀리면 안 됩니다 — 시험 `t_layout.py`.
- 이 PC에만 기억하는 새 설정 열쇠는 `hp_` 접두를 붙입니다(같은 주소의 다른 프로그램과 겹치지 않게).

## 파일 나누기 규칙 (코드 정리 2단계, 2026.12.23-4)
- 모든 파일은 `src/index.html`에 적힌 순서로 한 `<script>`에 합쳐집니다. **최상위 `function` 선언은 어느 파일에 두어도 됩니다**(먼저 만들어지므로). 같은 이름의 함수를 두 번 만들지 않습니다.
- 그 밖의 최상위 문장(값 선언 · 눌림 처리 등록 · 시작할 때 읽기)은 적힌 순서대로 실행됩니다. 다른 파일의 `const` · `let`을 파일을 읽는 도중에 쓰지 않습니다(함수 안에서 쓰는 것은 괜찮음).
- **같은 곳에 등록하는 눌림 처리는 등록한 순서대로 실행되므로 순서를 바꾸지 않습니다.** 예: `#gianBar`는 기안 목록(22c) → 검색(22e) 순서, 바깥을 누르면 닫는 처리 둘(`document`)은 22e 맨 아래에 검색 → 기안 목록 순서.
- 문장을 고치지 않고 옮기기만 했다면 `node tests/split_check.js 이전.html 이후.html`로 대조합니다(함수 선언이 모두 같은지, 나머지 문장의 순서가 바뀐 곳이 순서와 상관없는 것뿐인지). 2단계에서 나눈 파일: 16 → 16 · 16b · 16c, 21 → 21 · 21b, 22 → 22 · 22a · 22c · 22d · 22e.

## 전역 값 규칙 (코드 정리 3단계, 2026.12.23-5)
- **한 화면(기능)의 상태는 그 파일의 상태 객체 하나에 둡니다.** 대문자 이름의 `const` 객체이고 칸 이름은 짧게 씁니다(`open` · `q` · `sel` · `ym` …). 화면 상태를 새 전역 `let` · `var`로 늘리지 않습니다.

  | 객체 | 파일 | 화면 · 기능 | 칸 |
  |---|---|---|---|
  | `TL` | 12_timeline | 수기 입력 달 띠 | `yearOff` 보는 학년도 · `payDate` 달마다 고른 지출일자 |
  | `ROS` | 13_roster | 강사 명부 | `view` 보는 명부(cur 이 기안 명부 · all 전체 명부) · `q` 찾는 글 · `sel` 고른 강사 |
  | `STAT` | 20_history_stat | 처리 현황 | `ym` 보는 달 · `move` 다른 기안으로 옮기기 · `payDate` 기안별 지출일자 · `openG` 펼친 기안 · `kpiOpen` 펼친 요약 칸 · `dedView` 공제 통계 보기 |
  | `INSX` | 22a_insx | 다른 기안 강사료 합산 | `sel` 고른 기안 · `cache` 읽어 둔 자료 · `busy` 읽는 중 · `lastMode` 마지막으로 그린 화면 · `open` 목록 펼침 |
  | `GB` | 22c_gian_box | 기안 선택 상자 | `open` 목록 열림 · `q` 찾는 글 · `arch` 보관한 기안 펼침 · `menu` 줄 메뉴 |
  | `RV` | 22d_review_month | 내역 검토 월별 띠 | `yearOff` 보는 학년도 · `rec` 처리 현황 기록만 있는 달 |
  | `SR` | 22e_search | 강사 · 학교 · 기관 검색 | `q` 찾는 글 · `open` 결과 목록 열림 |

  먼저 있던 상태 객체: `LK`(07a PC 자료 잠금) · `POOL`(13d 공용 강사 명단) · `PIMP`(13f 명단 엑셀 넣기) · `PIMG`(13h 명단 그림) · `DC`(13i 강사서류 불러오기) · `DB`(19 데이터베이스) · `bgUi`(20b 예산 현황) · `CHK` · `TOUR`(23b 확인할 것 · 따라 하기).
- **상태 객체는 `const`라서 선언문이 실행되기 전에 쓰면 오류가 납니다**(`var`는 그때 undefined로 읽혔음). 다른 파일에서는 함수 안에서만 쓰고, 파일을 읽는 도중(최상위 문장)에 화면을 그리지(`render`) 않습니다. 지금은 불러오는 동안 화면을 처음 그리는 곳이 맨 끝 24_backup_start입니다 — 07_pay의 기본 양식 읽기는 등록만 하고(`quiet`, 화면이 pay일 때만 그리는데 시작할 때는 info), 저장 자료를 읽은 뒤의 그리기는 모두 `await` · `then` 뒤(스크립트가 끝난 다음)입니다.
- **여러 화면이 함께 쓰는 값은 묶지 않고 그대로 둡니다**(이름을 바꾸면 시험 · 매뉴얼 도구까지 고쳐야 하고 얻는 것이 적음).

  | 값 | 정하는 파일 | 뜻 |
  |---|---|---|
  | `wb` | 00_core | 지금 화면의 표가 되는 엑셀 자료(불러온 기안 파일, 또는 수기 입력 · 지급신청서로 만든 것) |
  | `mode` | 00_core | 지금 화면(hwp · edit · info · days · ins · acq · pay · app · reg · stat). `setMode`로만 바꿈 |
  | `biz` · `srcHwp` · `aisw` | 00_core | 사업 구분 · 지금 표가 지급신청서 자료인지 · 지급신청서 저장 자료 |
  | `BIZ` · `BIZ_LIST` | 00b_biz | 사업 목록과 설정(`bizCfg()`로 읽음) |
  | `excluded` · `linkedOff` · `forcedOn` · `noteMemo` · `singleText` · `loadedFname` | 01_sheet_mode | 내역 검토의 제외 표시 · 메모 · 불러온 파일 안내 |
  | `insFiles` | 06_insurance | 보험료 산출용으로 넣은 파일 |
  | `payTpl` | 07_pay | 대량청구 일괄등록 양식 |
  | `appPart` | 09_app | 지급 구분(lec 강사료 · fee 자문료). `isFee()`로 읽음 |
  | `work` · `srcInternal` | 10_manual | 수기 입력 자료(명부 · 달별 수업) · 지금 표가 수기 입력으로 만든 것인지 |
  | `HIST` | 20_history_stat | 처리 현황 기록(`histLoad()`로 읽음) |
  | `drafts` · `draftCur` | 22_drafts | 엑셀 기안 목록 · 지금 기안 |
  | `wsets` · `wsReady` · `editView` | 23_worksets | 수기 기안 목록 · 읽기가 끝났는지 · 수기 입력 화면 보기(les 수업 · ros 강사 명부) |

  그 밖에 한 파일 안에서만 쓰는 값(타이머 · 한 번만 하는 준비 표시 · 마지막 계산 결과 등)은 그 파일 맨 앞이나 쓰는 함수 바로 위에 둡니다.
- 저장 열쇠(`'statDedView'` · `'insXSel'`)와 칸 id(`srQ`)는 옛 값 이름과 같아 보여도 그대로 둡니다(이 PC에 저장된 자료 · 화면 요소와 이어짐).
- 값을 묶을 때는 `tests/state_check.js`를 씁니다: `before`(선언 전에 닿을 수 있는지) → `rename`(쓰는 곳 바꾸기) → `same`(되돌리면 옛 코드와 같은지). 3단계에서 묶은 내용은 `tests/state_groups.json`에 있습니다. 함께 지운 것: 넣기만 하고 읽지 않던 값 `tlSel` · `statTab`, 늘 빈 값이던 `statOpen`, 부르는 곳이 없던 `bk()`, 화면에 없는 `data-tab` 단추의 눌림 처리.

## 공통 함수 규칙 (코드 정리 1단계, 2026.12.08)
- 브라우저 설정은 `lsGet/lsSet/lsDel/lsJson/lsSetJson`만 씁니다(백업 대상 키를 바꾸면 자동 백업 예약). `localStorage`를 직접 쓰는 곳은 백업·복원 내부와 백업 키 저장(실패를 알려야 함)뿐입니다.
- 대화창은 `dlgGet(id, class)`로 얻습니다.
- 화면(#paper) 안 버튼 처리는 `onPaper('click', 선택자, [화면], (요소, 이벤트) => …)`로 기능 파일 안에 둡니다. 선택자가 길면 이름을 붙입니다(예: `TL_ACTS`).
