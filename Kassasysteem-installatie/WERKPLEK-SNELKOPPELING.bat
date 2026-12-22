@echo off
title Kassasysteem - snelkoppeling voor een werkplek
echo.
echo  Gebruik dit op een WERKPLEK (andere kassa-computer).
echo  Het systeem zelf draait op de server-computer.
echo.
echo  Kijk op de server in het zwarte venster bij "Andere computers",
echo  bijvoorbeeld:  http://192.168.1.20:8765   (typ dan alleen 192.168.1.20)
echo.
set /p IP=Typ het IP-adres van de server:
if "%IP%"=="" exit /b
powershell -NoProfile -Command "$d=[Environment]::GetFolderPath('Desktop'); $ip='%IP%' -replace '^https?://','' -replace ':\d+/?$',''; Set-Content -Encoding ASCII -Path (Join-Path $d 'Kassasysteem.url') -Value ('[InternetShortcut]' + [char]13 + [char]10 + 'URL=http://' + $ip + ':8765/')"
echo.
echo  Klaar: op het bureaublad staat nu "Kassasysteem".
start "" "http://%IP%:8765/"
pause
