@echo off
setlocal
cd /d "%~dp0"
title Vinayaka Tiffins
if not exist "backend\.env" (
  echo The database settings file backend\.env is missing.
  pause
  exit /b 1
)
if not exist "frontend\dist\index.html" (
  call npm.cmd run build
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
node launcher.js
if errorlevel 1 pause
