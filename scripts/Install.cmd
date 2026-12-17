@echo off
setlocal
set "dest="
set /p "dest=New installation directory: "
if not defined dest exit /b 1
python "%~dp0install5.py" --destination "%dest%" --smoke
