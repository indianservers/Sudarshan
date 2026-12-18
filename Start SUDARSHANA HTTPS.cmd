@echo off
setlocal
cd /d "%~dp0"
set "SUD_HTTPS=1"
".venv\Scripts\python.exe" -m backend.main
if errorlevel 1 pause
