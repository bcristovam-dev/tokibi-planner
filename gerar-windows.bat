@echo off
rem Gera o instalador do Tokibi Planner para Windows. Basta dar dois cliques.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0ferramentas\gerar-windows.ps1"
echo.
pause
