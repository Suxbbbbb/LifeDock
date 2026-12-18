$ErrorActionPreference = 'Stop'

Write-Host 'LifeDock 0.5.4 — Windows build' -ForegroundColor Cyan
Write-Host 'This script builds the app and updater artifacts. It does not publish to GitHub.'

if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js is required. Install the current LTS release first.' }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw 'npm is required.' }
if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) { throw 'Rust/Cargo is required. Install the stable MSVC toolchain.' }

if (-not $env:TAURI_SIGNING_PRIVATE_KEY) {
  Write-Warning 'TAURI_SIGNING_PRIVATE_KEY is not set. The installer may build, but updater signing will not be publish-ready.'
}
if ($env:TAURI_SIGNING_PRIVATE_KEY -and -not $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD) {
  throw 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD is required when updater signing is enabled.'
}

npm ci
if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }

npm run build
if ($LASTEXITCODE -ne 0) { throw 'Frontend TypeScript/Vite build failed.' }

npm run tauri -- build
if ($LASTEXITCODE -ne 0) { throw 'Tauri Windows build failed.' }

$bundle = Join-Path $PSScriptRoot 'src-tauri\target\release\bundle\nsis'
if (-not (Test-Path $bundle)) { throw "NSIS output folder not found: $bundle" }
Write-Host "Build output: $bundle" -ForegroundColor Green
Get-ChildItem $bundle | Format-Table Name, Length, LastWriteTime
Write-Host 'Before publishing: verify the .exe and .sig, then update latest.json using the exact generated signature.' -ForegroundColor Yellow
