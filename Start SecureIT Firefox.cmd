@echo off
setlocal
cd /d "%~dp0"
".venv\Scripts\python.exe" -m scripts.secure_dashboard
if errorlevel 1 pause
