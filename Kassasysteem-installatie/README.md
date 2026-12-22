# Kassa- en factuursysteem

Een eenvoudig systeem voor het ontvangen van betalingen voor **keuringen en verzekeringen**:

- **Nu betaald** (80 mm kassabon wordt geprint) of **later betalen** (openstaande factuur met vervaldatum)
- Gedeeltelijke betalingen, meerdere betaalwijzen (contant, PIN, bankoverschrijving, mobiel betalen), wisselgeld berekenen
- Klanten met hun voertuigen (kenteken, merk, model, bouwjaar, chassisnummer); zoeken op naam, telefoon of kenteken
- Openstaande facturen **mailen** naar klanten
- **80 mm kassabon** en **A4-factuur** printen
- **Beheerpaneel**: totaal gefactureerd, totaal betaald, totaal openstaand, te laat, per soort / betaalwijze / kassier / maand
- **Kasafsluiting** (einde van de dag): getelde kas en PIN-totaal invullen → *Klopt / Tekort / Over*;
  plus controle van aantal en bedrag **keuringen** en **verzekeringen** tegen wat keuringssysteem en verzekeraar melden
- Meerdere gebruikers (beheerder / kassier) met activiteitenlog
- Lokale database (`data/kassa.db`, SQLite): geen internet nodig, behalve voor e-mail
- Te openen vanaf **andere computers in het netwerk** via een gewone webbrowser

## Handleidingen

| Bestand | Voor wie |
|---|---|
| `docs/installatiehandleiding.pdf` (en `.html`) | Installeren op de server, werkplekken, printer, e-mail, back-ups, problemen oplossen |
| `docs/gebruikershandleiding.pdf` (en `.html`) | Kassiers en beheerders: voorbeelden van betalingen, later betalen, beheerpaneel, kasafsluiting |

In het systeem zelf staat de gebruikershandleiding onder **Help** (rechtsboven).

## Snel installeren

1. Pak `Kassasysteem-installatie.zip` uit op de server-computer.
2. Dubbelklik **`INSTALLEREN.bat`** en klik **Ja** bij de vraag om beheerdersrechten.
   Het installatieprogramma installeert zo nodig Python, kopieert het systeem naar `C:\Kassasysteem`,
   zet poort 8765 open in de firewall, maakt snelkoppelingen op het bureaublad en (optioneel) een automatische start en
   een dagelijkse back-up om 18:00.
3. Open **Kassasysteem openen** op het bureaublad en maak het beheerdersaccount aan.
4. Op elke andere computer: dubbelklik **`WERKPLEK-SNELKOPPELING.bat`** en typ het IP-adres van de server.

Bijwerken: voer `INSTALLEREN.bat` van de nieuwe versie uit. De database blijft bewaard.

Zonder installatieprogramma: installeer Python 3.10+ (met "Add python.exe to PATH") en dubbelklik `start.bat`.

## Bestanden

| Bestand | Doel |
|---|---|
| `INSTALLEREN.bat` / `install.ps1` | Installatie op de server |
| `WERKPLEK-SNELKOPPELING.bat` | Snelkoppeling op een werkplek maken |
| `start.bat` | Systeem starten |
| `backup.bat` | Back-up maken naar de map `backups` |
| `app.py`, `templates/`, `static/` | Het programma |
| `data/kassa.db` | De database (wordt bij de eerste start gemaakt) |

## Opmerkingen

- Andere poort: zet de omgevingsvariabele `PORT` (bijv. `set PORT=9000`) vóór het starten, en pas de firewallregel aan.
- Kassiers kunnen geen facturen annuleren, betalingen verwijderen, het beheerpaneel of de kasafsluiting openen; beheerders wel.
  Elke actie komt in het activiteitenlog (pagina Gebruikers).
- Dit is een systeem voor het lokale netwerk. Zet poort 8765 **niet** open naar internet.
