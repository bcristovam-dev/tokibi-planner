@echo off
rem Gera o APK do Tokibi Planner. Basta dar dois cliques.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0ferramentas\gerar-apk.ps1"
echo.
pause
