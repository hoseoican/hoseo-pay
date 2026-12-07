#!/usr/bin/env python3
"""강사료·자문료 통합 처리 시스템 빌드: src/ 의 조각을 합쳐 index.html 한 파일을 만든다.

  python3 build.py           index.html 만들기
  python3 build.py --check   지금 index.html 이 src/ 로 만든 결과와 같은지 확인(다르면 종료 코드 1)

규칙
  - src/index.html 이 틀. 한 줄 전체가  <!--@include 경로-->  인 줄은 그 파일 내용으로 바뀐다(경로는 src/ 기준).
  - 어느 파일에서든  @@asset:경로@@  는 그 파일(src/ 기준)의 base64 로 바뀐다(내장 양식·로고).
  - 외부 패키지 없이 파이썬 표준 라이브러리만 쓴다.
"""
import base64, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / 'src'
OUT = ROOT / 'index.html'
INC = re.compile(r'^<!--@include (\S+)-->\n', re.M)
ASSET = re.compile(r'@@asset:([^@\s]+)@@')


def read(rel):
    return (SRC / rel).read_text(encoding='utf-8')


def build():
    def inc(m):
        return INC.sub(inc, read(m.group(1)))   # 조각 안의 include 도 펼침
    text = INC.sub(inc, read('index.html'))
    text = ASSET.sub(lambda m: base64.b64encode((SRC / m.group(1)).read_bytes()).decode('ascii'), text)
    if '@@asset:' in text or '<!--@include' in text:
        sys.exit('펼치지 못한 include/asset 표시가 남아 있습니다')
    return text


def main():
    text = build()
    if '--check' in sys.argv:
        same = OUT.exists() and OUT.read_text(encoding='utf-8') == text
        print('index.html 이 src/ 와 같습니다' if same else 'index.html 이 src/ 와 다릅니다 — python3 build.py 를 실행하세요')
        sys.exit(0 if same else 1)
    OUT.write_text(text, encoding='utf-8', newline='\n')
    print(f'index.html 을 만들었습니다 ({len(text.encode("utf-8")) // 1024}KB)')


if __name__ == '__main__':
    main()
