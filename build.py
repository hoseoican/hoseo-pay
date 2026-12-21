#!/usr/bin/env python3
"""강사료·자문료 통합 처리 시스템 빌드: src/ 의 조각을 합쳐 index.html 한 파일을 만든다.

  python3 build.py           index.html 만들기
  python3 build.py --check   지금 index.html 이 src/ 로 만든 결과와 같은지 확인(다르면 종료 코드 1)

규칙
  - src/index.html 이 틀. 한 줄 전체가  <!--@include 경로-->  인 줄은 그 파일 내용으로 바뀐다(경로는 src/ 기준).
  - 어느 파일에서든  @@asset:경로@@  는 그 파일(src/ 기준)의 base64 로 바뀐다(내장 양식·로고).
  - @@json:경로@@  는 그 JSON 파일을 한 줄로 줄여 넣는다(업데이트 내역 src/changes.json).
  - 업데이트 내역: src/changes.json 맨 위 판이 APP_VERSION(src/js/00_core.js)과 같아야 하고, 항목 모양이 맞아야 만든다.
    판을 올릴 때마다 맨 위에 {"v","d","items":[{"k":"new|imp|fix","w":"메뉴","t":"제목","s":"한두 줄 설명"}]}를 적는다.
    저장소가 공개라서 실명 · 내부 사정은 쓰지 않는다.
  - version.json(새 버전 알림이 읽음)도 함께 만든다.
  - 외부 패키지 없이 파이썬 표준 라이브러리만 쓴다.
"""
import base64, json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / 'src'
OUT = ROOT / 'index.html'
INC = re.compile(r'^<!--@include (\S+)-->\n', re.M)
ASSET = re.compile(r'@@asset:([^@\s]+)@@')
JSON = re.compile(r"'?@@json:([^@\s]+)@@'?")
VER_OUT = ROOT / 'version.json'


def read(rel):
    return (SRC / rel).read_text(encoding='utf-8')


def version():
    m = re.search(r"const APP_VERSION = '([^']+)'", read('js/00_core.js'))
    if not m: sys.exit('APP_VERSION 을 찾지 못했습니다')
    return m.group(1)


def check_changes(ver):
    log = json.loads(read('changes.json'))
    if not log or log[0].get('v') != ver:
        sys.exit(f'src/changes.json 맨 위에 이번 판({ver})의 업데이트 내역을 적으세요')
    for e in log:
        if not re.fullmatch(r'\d{4}\.\d{2}\.\d{2}(-\d+)?', e.get('v', '')) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', e.get('d', '')) or not e.get('items'):
            sys.exit(f'업데이트 내역 모양이 틀렸습니다: {e.get("v")}')
        for it in e['items']:
            if it.get('k') not in ('new', 'imp', 'fix') or not it.get('t') or not it.get('s') or not it.get('w'):
                sys.exit(f'업데이트 내역 항목 모양이 틀렸습니다: {e["v"]} {it}')


def version_json(ver):
    return json.dumps({'v': ver}, ensure_ascii=False) + '\n'


def build():
    def inc(m):
        return INC.sub(inc, read(m.group(1)))   # 조각 안의 include 도 펼침
    text = INC.sub(inc, read('index.html'))
    text = ASSET.sub(lambda m: base64.b64encode((SRC / m.group(1)).read_bytes()).decode('ascii'), text)
    text = JSON.sub(lambda m: json.dumps(json.loads(read(m.group(1))), ensure_ascii=False, separators=(',', ':')), text)
    if '@@asset:' in text or '@@json:' in text or '<!--@include' in text:
        sys.exit('펼치지 못한 include/asset 표시가 남아 있습니다')
    return text


def main():
    ver = version()
    check_changes(ver)
    text = build()
    if '--check' in sys.argv:
        same = OUT.exists() and OUT.read_text(encoding='utf-8') == text and VER_OUT.exists() and VER_OUT.read_text(encoding='utf-8') == version_json(ver)
        print('index.html 이 src/ 와 같습니다' if same else 'index.html 이 src/ 와 다릅니다 — python3 build.py 를 실행하세요')
        sys.exit(0 if same else 1)
    OUT.write_text(text, encoding='utf-8', newline='\n')
    VER_OUT.write_text(version_json(ver), encoding='utf-8', newline='\n')
    print(f'index.html 을 만들었습니다 ({len(text.encode("utf-8")) // 1024}KB)')


if __name__ == '__main__':
    main()
