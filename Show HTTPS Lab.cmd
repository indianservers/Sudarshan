@echo off
cd /d "%~dp0"
".venv\Scripts\python.exe" scripts\check.py frontend/live.cjs
if errorlevel 1 pause
