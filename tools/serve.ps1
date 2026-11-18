# ─────────────────────────────────────────────
# 로컬 미리보기 + 관리자 저장 서버 (PowerShell 기본 기능만 사용, 설치 필요 없음)
#  · http://localhost:8000/        사이트
#  · http://localhost:8000/admin.html  관리자 페이지
#  · 이 서버는 내 컴퓨터(localhost)에서만 열립니다. 인터넷에 공개된 사이트에서는 저장 기능이 동작하지 않습니다.
# ─────────────────────────────────────────────
$ErrorActionPreference = "Stop"
$root = [IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
$port = 8000
if ($env:PORT) { $port = [int]$env:PORT }
$utf8 = New-Object Text.UTF8Encoding $false
$dataFile = Join-Path $root "projects.js"
$backupDir = Join-Path $root ".backup"

$l = New-Object System.Net.HttpListener
$l.Prefixes.Add("http://localhost:$port/")
$l.Start()
Write-Host "사이트:       http://localhost:$port/"
Write-Host "관리자 페이지: http://localhost:$port/admin.html"

$types = @{
  ".html" = "text/html; charset=utf-8"; ".js" = "application/javascript; charset=utf-8"; ".css" = "text/css; charset=utf-8"
  ".json" = "application/json; charset=utf-8"; ".md" = "text/plain; charset=utf-8"; ".svg" = "image/svg+xml"
  ".jpg" = "image/jpeg"; ".jpeg" = "image/jpeg"; ".png" = "image/png"; ".webp" = "image/webp"; ".gif" = "image/gif"; ".pdf" = "application/pdf"
}

function Send($c, $code, $body, $type = "application/json; charset=utf-8") {
  $c.Response.StatusCode = $code
  $c.Response.ContentType = $type
  $c.Response.Headers["Cache-Control"] = "no-store"
  $b = $utf8.GetBytes($body)
  $c.Response.OutputStream.Write($b, 0, $b.Length)
}
function ReadBody($c) {
  $ms = New-Object IO.MemoryStream
  $c.Request.InputStream.CopyTo($ms)
  return ,$ms.ToArray()
}
function JsonStr($s) { return '"' + ($s -replace '\\', '\\' -replace '"', '\"') + '"' }

# projects.js 안의 /*DATA:START*/ … /*DATA:END*/ 사이 JSON
$START = "/*DATA:START*/"; $END = "/*DATA:END*/"
function ReadData {
  $t = [IO.File]::ReadAllText($dataFile, $utf8)
  $a = $t.IndexOf($START); $b = $t.IndexOf($END)
  if ($a -lt 0 -or $b -lt $a) { return $null }
  return $t.Substring($a + $START.Length, $b - $a - $START.Length)
}
function WriteData($json) {
  if (-not (Test-Path $backupDir)) { New-Item -ItemType Directory $backupDir | Out-Null }
  $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
  if (Test-Path $dataFile) { Copy-Item $dataFile (Join-Path $backupDir "projects-$stamp.js") }
  # 백업은 최근 30개만 유지
  Get-ChildItem $backupDir -Filter "projects-*.js" | Sort-Object Name -Descending | Select-Object -Skip 30 | Remove-Item
  $file = @"
// ─────────────────────────────────────────────
// 사이트 데이터
//  · 관리자 페이지(admin.html)에서 수정 · 저장하면 이 파일이 자동으로 다시 쓰입니다.
//  · 직접 고칠 때는 DATA:START 와 DATA:END 사이를 올바른 JSON 형식으로 유지하세요.
//  · 저장할 때마다 이전 버전이 .backup 폴더에 남습니다.
// ─────────────────────────────────────────────
const DATA = $START$json$END;

const ABOUT = DATA.about;
const SCALES = DATA.scales;
const SITES = DATA.sites;

"@
  [IO.File]::WriteAllText($dataFile, $file, $utf8)
}

# 업로드 경로: projects/<폴더>/<파일명>.<이미지|pdf> 만 허용
$uploadRule = '^projects/[a-z0-9][a-z0-9_-]{0,40}/[A-Za-z0-9][A-Za-z0-9_.-]{0,80}\.(jpg|jpeg|png|webp|gif|pdf)$'

while ($l.IsListening) {
  $c = $l.GetContext()
  try {
    $req = $c.Request
    $p = [Uri]::UnescapeDataString($req.Url.AbsolutePath).TrimStart('/')

    if ($p.StartsWith("api/")) {
      # 다른 웹사이트에서 이 서버로 몰래 저장 요청을 보내지 못하게 막음
      $origin = $req.Headers["Origin"]
      if ($req.HttpMethod -eq "POST" -and $origin -and $origin -notmatch "^http://localhost(:\d+)?$") { Send $c 403 '{"error":"origin"}'; continue }

      if ($p -eq "api/ping") { Send $c 200 '{"ok":true}' }
      elseif ($p -eq "api/data" -and $req.HttpMethod -eq "GET") {
        $d = ReadData
        if ($null -eq $d) { Send $c 404 '{"error":"projects.js에 DATA 블록이 없습니다"}' } else { Send $c 200 $d }
      }
      elseif ($p -eq "api/data" -and $req.HttpMethod -eq "POST") {
        $json = $utf8.GetString((ReadBody $c)).Trim()
        try { $null = $json | ConvertFrom-Json } catch { Send $c 400 '{"error":"JSON 형식 오류"}'; continue }
        if (-not $json.StartsWith("{")) { Send $c 400 '{"error":"JSON 형식 오류"}'; continue }
        WriteData $json
        Send $c 200 '{"ok":true}'
      }
      elseif ($p -eq "api/upload" -and $req.HttpMethod -eq "POST") {
        $rel = $req.QueryString["path"]
        if (-not $rel -or $rel -notmatch $uploadRule) { Send $c 400 '{"error":"허용되지 않는 경로"}'; continue }
        $dest = [IO.Path]::GetFullPath((Join-Path $root $rel))
        if (-not $dest.StartsWith($root)) { Send $c 400 '{"error":"경로 오류"}'; continue }
        $dir = Split-Path -Parent $dest
        if (-not (Test-Path $dir)) { New-Item -ItemType Directory $dir | Out-Null }
        $bytes = ReadBody $c
        if ($bytes.Length -eq 0 -or $bytes.Length -gt 30MB) { Send $c 400 '{"error":"파일 크기 오류"}'; continue }
        [IO.File]::WriteAllBytes($dest, $bytes)
        Send $c 200 ('{"ok":true,"path":' + (JsonStr $rel) + '}')
      }
      else { Send $c 404 '{"error":"not found"}' }
      continue
    }

    if ($p -eq "") { $p = "index.html" }
    $f = [IO.Path]::GetFullPath((Join-Path $root $p))
    if ($f.StartsWith($root) -and (Test-Path $f -PathType Leaf)) {
      $b = [IO.File]::ReadAllBytes($f)
      $t = $types[[IO.Path]::GetExtension($f).ToLower()]; if (-not $t) { $t = "application/octet-stream" }
      $c.Response.ContentType = $t
      $c.Response.Headers["Cache-Control"] = "no-cache"
      $c.Response.OutputStream.Write($b, 0, $b.Length)
    } else { $c.Response.StatusCode = 404 }
  } catch {
    try { Send $c 500 ('{"error":' + (JsonStr $_.Exception.Message) + '}') } catch {}
  } finally {
    try { $c.Response.Close() } catch {}
  }
}
