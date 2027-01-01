@echo off
setlocal
cd /d "%~dp0"
where.exe node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js is missing. Install Node.js 24 to use the local server.
  pause
  exit /b 1
)
node.exe serve.cjs --open
if errorlevel 1 pause

