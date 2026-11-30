@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 LTS, then open PLAY.cmd again.
  pause
  exit /b 1
)
node -e "require('node:sqlite')" >nul 2>nul
if errorlevel 1 (
  echo This game needs Node.js 22.13 or newer. Install Node.js 24 LTS.
  pause
  exit /b 1
)
node local-server.mjs --host 0.0.0.0 --open
if errorlevel 1 pause
