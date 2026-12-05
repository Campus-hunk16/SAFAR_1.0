@echo off
rem Starts SAFAR locally (if it is not already running) and opens the Admin panel.
rem The browser shows the login page first; sign in with the admin account and the Admin panel opens.
rem Close the two "SAFAR ... keep open" windows (or press Ctrl+C in them) to stop SAFAR.
title SAFAR admin launcher
cd /d "%~dp0"

where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo Node.js / npm was not found. Install Node.js, then try again.
  pause
  exit /b 1
)

set "WAIT=0"

netstat -ano | findstr /r /c:":5000 .*LISTENING" >nul
if errorlevel 1 (
  echo Starting SAFAR API...
  start "SAFAR API - keep open" /d "%~dp0server" cmd /k npm.cmd run dev
  set "WAIT=1"
) else (
  echo SAFAR API is already running.
)

netstat -ano | findstr /r /c:":5173 .*LISTENING" >nul
if errorlevel 1 (
  echo Starting SAFAR web app...
  start "SAFAR web - keep open" /d "%~dp0client" cmd /k npm.cmd run dev
  set "WAIT=1"
) else (
  echo SAFAR web app is already running.
)

if "%WAIT%"=="1" (
  echo Waiting for SAFAR to start...
  timeout /t 10 /nobreak >nul
)
start "" http://localhost:5173/admin

echo.
echo Admin panel: http://localhost:5173/admin
echo Sign in on the Admin login page with the admin username and password.
echo Keep the "SAFAR ... keep open" windows open while you use the app.
echo You can close this window.
timeout /t 8 >nul
