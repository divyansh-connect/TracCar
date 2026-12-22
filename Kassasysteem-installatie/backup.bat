@echo off
REM Maakt een veilige kopie van de database in de map "backups".
REM Tip: plan dit dagelijks in met Windows Taakplanner en kopieer de map backups naar een USB-stick of clouddrive.
cd /d "%~dp0"
if not exist backups mkdir backups
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmm"') do set TS=%%i
".venv\Scripts\python.exe" -c "import sqlite3; s=sqlite3.connect('data/kassa.db'); d=sqlite3.connect('backups/kassa-%TS%.db'); s.backup(d); d.close(); print('Back-up opgeslagen: backups/kassa-%TS%.db')"
