@echo off
rem Junta os arquivos da release, gera o SBOM, roda o Grype e calcula os hashes. Basta dar dois cliques.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0ferramentas\preparar-release.ps1"
echo.
pause
