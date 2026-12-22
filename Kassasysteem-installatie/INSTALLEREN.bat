@echo off
title Kassasysteem - installatie
cd /d "%~dp0"

REM Beheerdersrechten nodig (firewall, snelkoppelingen voor alle gebruikers)
net session >nul 2>&1
if errorlevel 1 (
    echo Beheerdersrechten worden gevraagd...
    powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    exit /b
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
echo.
pause
