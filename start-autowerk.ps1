# Autowerk - Optionaler PowerShell-Starter
$ErrorActionPreference = 'Stop'

Set-Location -Path $PSScriptRoot

$nodeCandidates = @(
    (Join-Path $env:LOCALAPPDATA 'Programs\nodejs'),
    (Join-Path $env:ProgramFiles 'nodejs')
)

foreach ($dir in $nodeCandidates) {
    if (Test-Path (Join-Path $dir 'node.exe')) {
        $env:PATH = "$dir;$env:PATH"
    }
}

Write-Host ''
Write-Host '====================================================================' -ForegroundColor Cyan
Write-Host '  AUTOWERK - Dein lokaler Fahrzeug- und Wartungsassistent' -ForegroundColor Cyan
Write-Host '====================================================================' -ForegroundColor Cyan
Write-Host ''

if (-not (Get-Command 'node.exe' -ErrorAction SilentlyContinue)) {
    Write-Host '[FEHLER] node.exe wurde nicht gefunden. Bitte Node.js 22.5+ / 24 LTS installieren.' -ForegroundColor Red
    exit 1
}

if (-not (Test-Path 'node_modules')) {
    Write-Host '[1/3] Installiere Abhaengigkeiten...' -ForegroundColor Yellow
    & npm.cmd install
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

if (-not (Test-Path 'dist\index.html') -or -not (Test-Path 'dist-server\server\index.js')) {
    Write-Host '[2/3] Erstelle Autowerk-Build...' -ForegroundColor Yellow
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

$port = if ($env:PORT) { $env:PORT } else { '3140' }
$env:PORT = $port
$url = "http://localhost:$port"

Write-Host "[3/3] Starte Autowerk auf $url ..." -ForegroundColor Green
Write-Host "      Zum Beenden Strg+C druecken." -ForegroundColor DarkGray
Write-Host ''

Start-Job -ScriptBlock {
    param($targetUrl)
    Start-Sleep -Seconds 2
    Start-Process $targetUrl
} -ArgumentList $url | Out-Null

& node.exe dist-server\server\index.js
