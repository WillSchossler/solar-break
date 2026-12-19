@echo off
cd /d "%~dp0"
python horizon_server.py
if errorlevel 1 pause
