@echo off
cd /d "%~dp0"
set ELECTRON_RUN_AS_NODE=
start "" "%~dp0dist\老张的解析器-win32-x64\老张的解析器.exe" %*
