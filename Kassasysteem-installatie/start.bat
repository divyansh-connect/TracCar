@echo off
title Kassa- en factuursysteem
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
    echo Eerste start: bezig met installeren... even geduld.
    python -m venv .venv || (echo Python niet gevonden. Installeer Python van python.org en vink "Add to PATH" aan. & pause & exit /b 1)
    ".venv\Scripts\python.exe" -m pip install --upgrade pip >nul
    ".venv\Scripts\python.exe" -m pip install -r requirements.txt || (pause & exit /b 1)
)

".venv\Scripts\python.exe" app.py
pause
