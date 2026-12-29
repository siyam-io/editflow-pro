# EditFlow Pro — One-Click Windows Installer for Adobe After Effects / Premiere Pro
$ErrorActionPreference = "Stop"

$sourceDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$destDir = Join-Path $env:APPDATA "Adobe\CEP\extensions\editflow-pro"

Write-Host "1/2 Enabling Adobe CEP PlayerDebugMode..." -ForegroundColor Cyan
reg add "HKCU\Software\Adobe\CSXS.12" /v PlayerDebugMode /t REG_SZ /d 1 /f | Out-Null
reg add "HKCU\Software\Adobe\CSXS.11" /v PlayerDebugMode /t REG_SZ /d 1 /f | Out-Null

Write-Host "2/2 Installing EditFlow Pro to: $destDir" -ForegroundColor Cyan
New-Item -ItemType Directory -Path (Split-Path -Parent $destDir) -Force | Out-Null

if (Test-Path $destDir) {
    Remove-Item -Path $destDir -Recurse -Force
}

Copy-Item -Path $sourceDir -Destination $destDir -Recurse -Force -Exclude @(".git", "node_modules")

Write-Host ""
Write-Host "Done! Restart After Effects and open:" -ForegroundColor Green
Write-Host "  Window -> Extensions -> EditFlow Pro" -ForegroundColor Yellow
