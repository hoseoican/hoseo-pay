# 회귀 시험

화면을 실제 브라우저(Chromium, playwright)로 열어 기능을 눌러 보는 시험입니다. 고친 뒤 `python3 build.py`로 index.html을 만들고 돌립니다.

## 준비 (한 번)
```
pip install playwright && python3 -m playwright install chromium
cd tests && npm init -y >/dev/null && npm i xlsx@0.18.5 exceljs@4.4.0 jszip@3.10.1 pdfjs-dist@3.11.174   # CDN 대신 쓸 라이브러리
```
(라이브러리를 다른 곳에 두었으면 `HOSEO_LIBS=…/node_modules`)

## 실행
```
python3 tests/run_all.py            # 모두
python3 tests/t_paymenu.py          # 하나 (인수로 다른 폴더의 index.html 을 시험할 수도 있음)
```
- 파일을 나누거나 문장을 옮기기만 한 뒤에는 `node tests/split_check.js 이전.html 이후.html [-v]`로 동작이 같은지 대조합니다(`npm i acorn@8` 필요 — 다른 시험 패키지와 한 줄에 함께 설치).
- 흩어진 전역 값을 상태 객체로 묶을 때는 `node tests/state_check.js before|rename|same …`를 씁니다(쓰는 법은 파일 맨 위, 규칙은 README 「전역 값 규칙」). `acorn@8` · `eslint-scope@8` 필요 — 시험 패키지와 따로 다른 폴더에 깔고 `NODE_PATH=그 폴더/node_modules`로 가리켜도 됩니다. `state_groups.json`은 3단계에서 묶은 내용(옛 이름 → 객체.칸)입니다.
- 시험이 만든 파일(엑셀·캡처)은 `tests/out/`에 생깁니다(저장소에 올리지 않음).
- `fixtures/`의 파일은 시험용 가짜 자료입니다. **실제 개인정보가 든 파일로 만든 시험은 저장소에 넣지 않습니다.**
