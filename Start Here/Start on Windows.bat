@echo off
rem Run inside a window that stays open, so any message can be read.
if /i "%~1"=="--run" goto main
cmd /k ""%~f0" --run"
exit /b
:main
rem Double-click to run SplitFair. Everything it needs is set up automatically,
rem then the app opens in the browser at http://localhost:5000.
title SplitFair
setlocal
for %%i in ("%~dp0..") do set "APP=%%~fi\"
set "NODE_VERSION=v22.12.0"

if not exist "%APP%server\package.json" goto notextracted
cd /d "%APP%server"
echo SplitFair is starting. Keep this window open while you use the app.
echo.

rem 1. Node.js 18 or newer: a private copy in the app folder, the one on this computer, or download one.
if exist "%APP%runtime\node\node.exe" goto privatenode
set "NODEMAJOR=0"
for /f "tokens=1 delims=v." %%v in ('node -v 2^>nul') do set "NODEMAJOR=%%v"
if %NODEMAJOR% GEQ 18 goto haveNode

echo First run: downloading Node.js, about 30 MB, once only...
if not exist "%APP%runtime" mkdir "%APP%runtime"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol='Tls12'; $r=$env:APP+'runtime'; Invoke-WebRequest -UseBasicParsing ('https://nodejs.org/dist/'+$env:NODE_VERSION+'/node-'+$env:NODE_VERSION+'-win-x64.zip') -OutFile ($r+'\node.zip'); Expand-Archive -Force ($r+'\node.zip') $r; Remove-Item ($r+'\node.zip'); Rename-Item ($r+'\node-'+$env:NODE_VERSION+'-win-x64') 'node'"
if not exist "%APP%runtime\node\node.exe" goto downloadfailed

:privatenode
set "PATH=%APP%runtime\node;%PATH%"

:haveNode
rem 2. Server libraries (already included; reinstalled only if missing).
if exist node_modules\express goto haveModules
echo Installing the server libraries...
call npm install --omit=dev --no-audit --no-fund
if errorlevel 1 goto installfailed

:haveModules
rem 3. Stop a copy of SplitFair that is still running, so the new settings are used.
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":5000" ^| findstr "LISTENING"') do taskkill /PID %%p /F >nul 2>nul
set "KEYMSG=No Claude API key: demo mode, sample receipts only."
findstr /b /c:"ANTHROPIC_API_KEY=sk-ant-" .env >nul 2>nul
if not errorlevel 1 set "KEYMSG=Claude API key found: any receipt can be read."
echo %KEYMSG%

rem 4. Open the browser as soon as the app answers.
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "for($i=0;$i -lt 150;$i++){try{Invoke-WebRequest -UseBasicParsing http://localhost:5000 -TimeoutSec 2 | Out-Null; Start-Process 'http://localhost:5000'; break}catch{Start-Sleep 2}}"

echo The first run also downloads the database, so it can take a few minutes. Please wait.
echo Sign in with the Try the demo account button.
echo To stop SplitFair, close this window.
echo.
node src\server.js --demo
echo.
echo SplitFair stopped.
pause
exit /b 0

:notextracted
echo.
echo SplitFair cannot start from inside the zip file.
echo Close this window, right-click the zip, choose Extract All, then Extract.
echo Then open the extracted SplitFair folder, then Start Here, and double-click this file again.
echo.
pause
exit /b 1

:downloadfailed
echo The Node.js download failed. Check the internet connection and double-click again.
pause
exit /b 1

:installfailed
echo Installing the server libraries failed. Check the internet connection and double-click again.
pause
exit /b 1
