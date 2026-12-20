@echo off
rem Run inside a window that stays open, so any message can be read.
if /i "%~1"=="--run" goto main
cmd /k ""%~f0" --run"
exit /b
:main
rem Saves your Claude API key so SplitFair can read any receipt.
title Add Claude Key
if not exist "%~dp0..\server\package.json" goto notextracted
cd /d "%~dp0..\server"
echo Add your Claude API key to SplitFair
echo ------------------------------------
set /p "KEY=Paste the key (it starts with sk-ant-) and press Enter: "
powershell -NoProfile -ExecutionPolicy Bypass -Command "$k=$env:KEY.Trim(); if(-not $k.StartsWith('sk-ant-')){Write-Host 'That does not look like a Claude API key. Nothing was saved.'; exit 1}; if(-not (Test-Path .env)){Copy-Item .env.example .env}; $lines=Get-Content .env | Where-Object {$_ -notmatch '^ANTHROPIC_API_KEY='}; $lines += ('ANTHROPIC_API_KEY=' + $k); Set-Content -Path .env -Value $lines; Write-Host 'Saved. Close the SplitFair window if it is open, then start SplitFair again.'"
echo Done. If you saw no error, close SplitFair and start it again.
pause
exit /b 0

:notextracted
echo.
echo This file cannot run from inside the zip file.
echo Close this window, right-click the zip, choose Extract All, then Extract.
echo Then open the extracted SplitFair App folder and double-click this file again.
echo.
pause
exit /b 1
