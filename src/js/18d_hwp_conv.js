/* =====================================================================
   개인별 지급신청서 저장 형식: 한글(HWPX) / PDF · 한글 변환
   「PDF · 한글 변환」 — 묶음(ZIP)에 한글 파일과 함께 넣는 변환 실행 파일
   - 「PDF로 변환.bat」: 같은 폴더의 .hwpx 를 PC에 설치된 한글 프로그램이 하나씩 열어 PDF로 저장(「PDF」 폴더)
     → 한글이 직접 만든 PDF라 한글 인쇄와 같음. 윈도우 + 한글이 설치된 PC에서만 됨
   - 파일 한 개(.bat)에 배치 머리 + 파워셸 본문을 함께 둠: 머리(영문만)는 자기 자신을 UTF-8로 읽어 표시(#HP_BODY) 뒤를 실행
     배치 파일은 줄 끝이 CRLF여야 하고 BOM이 없어야 함. 머리에는 한글을 쓰지 않음(명령 창 글자 깨짐)
   - 한글 자동화: HWPFrame.HwpObject → Open → SaveAs(…, "PDF") (안 되면 FileSaveAsPdf 동작) → Clear(1) → Quit
     보안 모듈(FilePathCheckerModule)이 등록되지 않은 PC는 한글이 「접근 허용」 창을 띄움 → 「모두 허용」
   ===================================================================== */
const HW_CONV_BAT = 'PDF로 변환.bat',
  HW_CONV_TXT = '읽어 주세요.txt';
const HW_CONV_HEAD = String.raw`@echo off
setlocal
set "HP_SELF=%~f0"
set "HP_DIR=%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:HP_SELF,[Text.Encoding]::UTF8); $k=$t.IndexOf('#HP_'+'BODY'); Invoke-Expression $t.Substring($k)"
echo.
pause
exit /b
`;
const HW_CONV_BODY = String.raw`#HP_BODY
function Convert-HwpxToPdf {
  $dir = $env:HP_DIR
  if ($dir.Length -gt 3 -and $dir.EndsWith('\')) { $dir = $dir.Substring(0, $dir.Length - 1) }
  Write-Host ''
  Write-Host '개인별 지급신청서: 한글 파일(.hwpx)을 PDF로 바꿉니다.'
  Write-Host ''
  $files = @(Get-ChildItem -LiteralPath $dir -Filter '*.hwpx' | Where-Object { -not $_.PSIsContainer } | Sort-Object Name)
  if ($files.Count -eq 0) {
    Write-Host '이 폴더에 한글 파일(.hwpx)이 없습니다.'
    Write-Host '압축 파일(ZIP)을 먼저 모두 풀고, 풀린 폴더 안에서 이 파일을 실행해 주세요.'
    return
  }
  $out = Join-Path $dir 'PDF'
  if (-not (Test-Path -LiteralPath $out)) { New-Item -ItemType Directory -Path $out | Out-Null }
  $hwp = $null
  try { $hwp = New-Object -ComObject HWPFrame.HwpObject } catch { $hwp = $null }
  if ($null -eq $hwp) {
    Write-Host '한글 프로그램을 실행하지 못했습니다.'
    Write-Host '이 PC에 한컴오피스 한글이 설치되어 있어야 합니다.'
    return
  }
  $reg = $false
  try { $reg = [bool]$hwp.RegisterModule('FilePathCheckDLL', 'FilePathCheckerModule') } catch { $reg = $false }
  if (-not $reg) {
    Write-Host '한글이 「접근 허용」 창을 띄우면 [모두 허용]을 눌러 주세요.'
    Write-Host ''
  }
  try { $hwp.XHwpWindows.Item(0).Visible = $true } catch { }
  $ok = 0
  $bad = @()
  $n = 0
  foreach ($f in $files) {
    $n = $n + 1
    $pdf = Join-Path $out ($f.BaseName + '.pdf')
    Write-Host ('[{0}/{1}] {2}' -f $n, $files.Count, $f.Name)
    $done = $false
    try {
      if (Test-Path -LiteralPath $pdf) { Remove-Item -LiteralPath $pdf -Force }
      $opened = $false
      try { $opened = [bool]$hwp.Open($f.FullName, '', '') } catch { $opened = $false }
      if (-not $opened) {
        try { $opened = [bool]$hwp.Open($f.FullName, 'HWPX', '') } catch { $opened = $false }
      }
      if ($opened) {
        try { [void]$hwp.SaveAs($pdf, 'PDF', '') } catch { }
        if (-not (Test-Path -LiteralPath $pdf)) {
          try {
            $act = $hwp.HAction
            $set = $hwp.HParameterSet.HFileOpenSave
            [void]$act.GetDefault('FileSaveAsPdf', $set.HSet)
            $set.filename = $pdf
            $set.Format = 'PDF'
            [void]$act.Execute('FileSaveAsPdf', $set.HSet)
          } catch { }
        }
        if (Test-Path -LiteralPath $pdf) {
          if ((Get-Item -LiteralPath $pdf).Length -gt 0) { $done = $true }
        }
      }
    } catch { $done = $false }
    try { [void]$hwp.Clear(1) } catch { }
    if ($done) { $ok = $ok + 1 } else { $bad += $f.Name; Write-Host '      -> 변환하지 못했습니다.' }
  }
  try { [void]$hwp.Quit() } catch { }
  try { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($hwp) } catch { }
  Write-Host ''
  Write-Host ('끝났습니다. PDF {0}개 / 한글 파일 {1}개' -f $ok, $files.Count)
  if ($bad.Count -gt 0) {
    Write-Host ('변환하지 못한 파일 {0}개:' -f $bad.Count)
    foreach ($b in $bad) { Write-Host ('  ' + $b) }
    Write-Host '한글에서 그 파일을 열어 [파일] - [PDF로 저장하기]로 저장해 주세요.'
  }
  if ($ok -gt 0) {
    Write-Host ('저장한 곳: ' + $out)
    try { Start-Process -FilePath 'explorer.exe' -ArgumentList ('"' + $out + '"') } catch { }
  }
}
Convert-HwpxToPdf
`;
// 변환 실행 파일 내용(줄 끝 CRLF, BOM 없음)
function hwConvBat() {
  return (HW_CONV_HEAD + HW_CONV_BODY).replace(/\r?\n/g, '\r\n');
}
function hwConvReadme(n, one) {
  return (
    '﻿' +
    [
      '개인별 지급신청서 — PDF로 바꾸는 방법',
      '',
      `이 묶음에는 한글 파일(.hwpx) ${n}개${one ? '(모든 사람을 한 파일로)' : ''}와 「${HW_CONV_BAT}」가 들어 있습니다.`,
      '',
      '1. 이 압축 파일(ZIP)을 먼저 모두 풉니다. (압축 파일을 연 창 안에서 바로 실행하면 안 됩니다)',
      `2. 풀린 폴더에서 「${HW_CONV_BAT}」를 두 번 눌러 실행합니다.`,
      '   - 「Windows의 PC 보호」 창이 뜨면 [추가 정보] → [실행]을 누릅니다.',
      '   - 한글이 「접근 허용」 창을 띄우면 [모두 허용]을 누릅니다.',
      '3. 한글이 파일을 하나씩 열어 PDF로 저장합니다. 끝나면 「PDF」 폴더가 열립니다.',
      '',
      '· 한글 프로그램이 직접 만든 PDF라 한글에서 인쇄한 것과 같습니다.',
      '· 윈도우 PC에 한컴오피스 한글이 설치되어 있어야 합니다.',
      '· 변환하는 동안에는 한글 창을 닫거나 다른 한글 문서를 건드리지 마세요.',
      '· 변환하지 못한 파일은 검은 창에 이름이 나옵니다. 그 파일은 한글에서 열어 [파일] - [PDF로 저장하기]로 저장하세요.',
      '· 실행 파일이 막혀 있는 PC에서는 한글 파일을 열어 [파일] - [PDF로 저장하기]로 직접 저장하세요.',
      ''
    ].join('\r\n')
  );
}
// 묶음(ZIP)에 변환 실행 파일과 안내를 넣음
function hwConvAdd(zip, n, one) {
  zip.file(HW_CONV_BAT, hwConvBat());
  zip.file(HW_CONV_TXT, hwConvReadme(n, one));
}
// 저장 형식 고르기 — 이 브라우저에 기억: hwp 한글 / hpdf PDF · 한글 변환
// (예전 「PDF · 바로 저장」(pdf)은 없앰 → 그 설정이 남아 있으면 PDF · 한글 변환으로)
const hwOutFmt = () => (document.querySelector('input[name="hwOutFmt"]:checked') || { value: 'hwp' }).value;
(function hwFmtInit() {
  const v = /^h?pdf$/.test(lsGet('hwOutFmt') || '') ? 'hpdf' : 'hwp';
  document.querySelectorAll('input[name="hwOutFmt"]').forEach(r => {
    r.checked = r.value === v;
    r.addEventListener('change', () => lsSet('hwOutFmt', hwOutFmt()));
  });
})();
