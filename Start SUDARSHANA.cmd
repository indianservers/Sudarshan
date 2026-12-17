@echo off
cd /d "%~dp0"
".venv\Scripts\python.exe" -m backend.main
if errorlevel 1 pause
