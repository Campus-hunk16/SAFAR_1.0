@echo off
rem Starts SAFAR locally: API (port 5000) and web app (port 5173), then opens the browser.
rem Close the two windows it opens (or press Ctrl+C in them) to stop SAFAR.
title SAFAR launcher
cd /d "%~dp0"

where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo Node.js / npm was not found. Install Node.js, then try again.
  pause
  exit /b 1
)

echo Starting SAFAR API...
start "SAFAR API - keep open" /d "%~dp0server" cmd /k npm.cmd run dev

echo Starting SAFAR web app...
start "SAFAR web - keep open" /d "%~dp0client" cmd /k npm.cmd run dev

echo Waiting for SAFAR to start...
timeout /t 10 /nobreak >nul
start "" http://localhost:5173

echo.
echo SAFAR is starting at http://localhost:5173
echo Keep the two "SAFAR ... keep open" windows open while you use the app.
echo You can close this window.
timeout /t 8 >nul
