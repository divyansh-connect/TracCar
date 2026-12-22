<#
  Kassasysteem - installatie op de SERVER-computer
  ------------------------------------------------
  Start dit via INSTALLEREN.bat (vraagt automatisch om beheerdersrechten).

  Wat het doet:
    1. Controleert Python (installeert Python 3.12 via winget als het ontbreekt)
    2. Kopieert het systeem naar C:\Kassasysteem (bestaande gegevens blijven bewaard)
    3. Installeert de onderdelen (Flask, Waitress) - internet nodig
    4. Zet poort 8765 open in de Windows-firewall (voor andere computers)
    5. Maakt snelkoppelingen op het bureaublad
    6. Optioneel: automatisch starten met Windows en dagelijkse back-up

  Opnieuw uitvoeren = bijwerken naar een nieuwe versie. De database (map data) blijft bewaard.

  Parameters (geavanceerd / testen):
    -InstallDir <map>   andere installatiemap
    -SkipSystem         geen firewall, snelkoppelingen, taken of starten
    -Unattended         geen vragen stellen (antwoord is overal "ja")
#>
param(
    [string]$InstallDir = "C:\Kassasysteem",
    [switch]$SkipSystem,
    [switch]$Unattended
)

$ErrorActionPreference = "Stop"
$Port = 8765
$Src = Split-Path -Parent $MyInvocation.MyCommand.Path

function Step($t) { Write-Host ""; Write-Host "==> $t" -ForegroundColor Cyan }
function Ok($t) { Write-Host "    OK: $t" -ForegroundColor Green }
function Warn($t) { Write-Host "    LET OP: $t" -ForegroundColor Yellow }
function Ask($q) {
    if ($Unattended) { return $true }
    $a = Read-Host "    $q [J/n]"
    return ($a -eq "" -or $a -match "^[JjYy]")
}

function Find-Python {
    foreach ($c in @(@("py", "-3"), @("python"))) {
        try {
            $exe = $c[0]
            $pyArgs = @($c | Select-Object -Skip 1)
            $out = & $exe @pyArgs -c "import sys; print('%d.%d|%s' % (sys.version_info[0], sys.version_info[1], sys.executable))" 2>$null
            if ($LASTEXITCODE -eq 0 -and "$out" -match "^(\d+)\.(\d+)\|(.+)$") {
                if ([int]$Matches[1] -eq 3 -and [int]$Matches[2] -ge 10) { return $Matches[3].Trim() }
            }
        } catch { }
    }
    foreach ($p in @("$env:ProgramFiles\Python312\python.exe", "$env:ProgramFiles\Python313\python.exe",
                     "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe")) {
        if (Test-Path $p) { return $p }
    }
    return $null
}

try {
    Write-Host "=============================================================" -ForegroundColor Cyan
    Write-Host "   Kassa- en factuursysteem - installatie" -ForegroundColor Cyan
    Write-Host "=============================================================" -ForegroundColor Cyan

    # 1. Python ---------------------------------------------------------------
    Step "Python controleren"
    $py = Find-Python
    if (-not $py) {
        Warn "Python 3.10 of nieuwer is niet gevonden."
        if (Get-Command winget -ErrorAction SilentlyContinue) {
            Write-Host "    Python 3.12 wordt nu geinstalleerd via winget (internet nodig, enkele minuten)..."
            winget install -e --id Python.Python.3.12 --scope machine --silent --accept-package-agreements --accept-source-agreements
            $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
            $py = Find-Python
        }
        if (-not $py) {
            throw "Python kon niet automatisch worden geinstalleerd. Installeer Python 3.12 van https://www.python.org/downloads/ (vink 'Add python.exe to PATH' aan) en start INSTALLEREN.bat opnieuw."
        }
    }
    Ok "Python gevonden: $py"

    # 2. Bestanden ------------------------------------------------------------
    Step "Bestanden kopieren naar $InstallDir"
    $srcFull = (Resolve-Path $Src).Path.TrimEnd('\')
    New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
    $dstFull = (Resolve-Path $InstallDir).Path.TrimEnd('\')
    $hadData = Test-Path (Join-Path $dstFull "data\kassa.db")
    if ($srcFull -ieq $dstFull) {
        Ok "Het systeem staat al in deze map"
    } else {
        $null = robocopy $srcFull $dstFull /E /NFL /NDL /NJH /NJS /NP /XD .venv data backups dist __pycache__ .git /XF *.pyc
        if ($LASTEXITCODE -ge 8) { throw "Kopieren mislukt (robocopy code $LASTEXITCODE)." }
        Ok "Bestanden gekopieerd"
    }
    if ($hadData) { Ok "Bestaande database gevonden - die blijft bewaard (bijwerken)" }

    # 3. Onderdelen -----------------------------------------------------------
    Step "Programma-onderdelen installeren (Flask, Waitress) - internet nodig"
    $venvPy = Join-Path $dstFull ".venv\Scripts\python.exe"
    if (-not (Test-Path $venvPy)) {
        & $py -m venv (Join-Path $dstFull ".venv")
        if ($LASTEXITCODE -ne 0) { throw "Virtuele Python-omgeving maken is mislukt." }
    }
    & $venvPy -m pip install --disable-pip-version-check -q -r (Join-Path $dstFull "requirements.txt")
    if ($LASTEXITCODE -ne 0) { throw "Installeren van onderdelen mislukt. Controleer de internetverbinding en start INSTALLEREN.bat opnieuw." }
    & $venvPy -c "import flask, waitress"
    if ($LASTEXITCODE -ne 0) { throw "Onderdelen niet goed geinstalleerd." }
    Ok "Onderdelen geinstalleerd"

    if (-not $SkipSystem) {
        # 4. Firewall ---------------------------------------------------------
        Step "Windows-firewall: poort $Port openzetten voor andere computers in het netwerk"
        try {
            if (-not (Get-NetFirewallRule -DisplayName "Kassasysteem $Port" -ErrorAction SilentlyContinue)) {
                New-NetFirewallRule -DisplayName "Kassasysteem $Port" -Direction Inbound -Protocol TCP `
                    -LocalPort $Port -Action Allow -Profile Private,Domain | Out-Null
            }
            Ok "Firewallregel 'Kassasysteem $Port' staat aan"
            $public = Get-NetConnectionProfile -ErrorAction SilentlyContinue | Where-Object { $_.NetworkCategory -eq "Public" }
            if ($public) {
                Warn "Uw netwerk '$($public[0].Name)' staat op 'Openbaar'. Zet het op 'Prive' (Instellingen > Netwerk en internet), anders kunnen andere computers het systeem niet bereiken."
            }
        } catch { Warn "Firewallregel kon niet worden gemaakt: $($_.Exception.Message)" }

        # 5. Snelkoppelingen --------------------------------------------------
        Step "Snelkoppelingen maken"
        $desk = [Environment]::GetFolderPath("CommonDesktopDirectory")
        $ws = New-Object -ComObject WScript.Shell
        $lnk = $ws.CreateShortcut((Join-Path $desk "Kassasysteem starten.lnk"))
        $lnk.TargetPath = Join-Path $dstFull "start.bat"
        $lnk.WorkingDirectory = $dstFull
        $lnk.WindowStyle = 7
        $lnk.IconLocation = "$env:SystemRoot\System32\shell32.dll,43"
        $lnk.Description = "Start de server van het kassasysteem"
        $lnk.Save()
        Set-Content -Path (Join-Path $desk "Kassasysteem openen.url") -Value "[InternetShortcut]`r`nURL=http://localhost:$Port/`r`n" -Encoding ASCII
        Ok "Bureaublad: 'Kassasysteem starten' en 'Kassasysteem openen'"

        # 6. Opties -----------------------------------------------------------
        Write-Host ""
        if (Ask "Kassasysteem automatisch starten wanneer Windows opstart? (aanbevolen)") {
            $startup = [Environment]::GetFolderPath("CommonStartup")
            $s = $ws.CreateShortcut((Join-Path $startup "Kassasysteem.lnk"))
            $s.TargetPath = Join-Path $dstFull "start.bat"
            $s.WorkingDirectory = $dstFull
            $s.WindowStyle = 7
            $s.Save()
            Ok "Start automatisch met Windows"
        }
        if (Ask "Elke dag om 18:00 automatisch een back-up maken? (aanbevolen)") {
            $bat = Join-Path $dstFull "backup.bat"
            schtasks /Create /TN "Kassasysteem back-up" /TR "`"$bat`"" /SC DAILY /ST 18:00 /F | Out-Null
            if ($LASTEXITCODE -eq 0) { Ok "Dagelijkse back-up naar $dstFull\backups" } else { Warn "Back-uptaak kon niet worden gemaakt." }
        }
    }

    # Klaar -------------------------------------------------------------------
    $ips = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
             Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" } |
             Select-Object -ExpandProperty IPAddress)
    Write-Host ""
    Write-Host "=============================================================" -ForegroundColor Green
    Write-Host "   INSTALLATIE GELUKT" -ForegroundColor Green
    Write-Host "=============================================================" -ForegroundColor Green
    Write-Host "   Map:              $dstFull"
    Write-Host "   Op deze computer: http://localhost:$Port"
    foreach ($ip in $ips) { Write-Host "   Andere computers: http://$($ip):$Port" }
    Write-Host ""
    Write-Host "   Eerste keer: open het systeem en maak het beheerdersaccount aan."
    Write-Host "   Handleidingen: map $dstFull\docs"

    if (-not $SkipSystem -and (Ask "Systeem nu starten en openen?")) {
        Start-Process -FilePath (Join-Path $dstFull "start.bat") -WorkingDirectory $dstFull -WindowStyle Minimized
        Start-Sleep -Seconds 4
        Start-Process "http://localhost:$Port/"
    }
    exit 0
}
catch {
    Write-Host ""
    Write-Host "INSTALLATIE MISLUKT: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
