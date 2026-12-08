@echo off
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0encrypt_roboguide.ps1"
echo.
pause
