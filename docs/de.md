# SolarEdge Optimizers

SolarEdge-Daten je Optimierer: Leistung, Spannung, Strom und Energie jedes Solarmoduls.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **SolarEdge Optimizers** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Tab **Konfiguration** und tragen Sie ein:

- **Anlagen-ID**: die Nummer in der URL Ihrer Anlage im [SolarEdge-Monitoring-Portal](https://monitoring.solaredge.com);
- **Portal-Login** und **Passwort**: Ihre Zugangsdaten für dieses Portal;
- **Aktualisierungsintervall**: wie oft jeder Optimierer gelesen wird (mindestens 5 Minuten, standardmäßig 15: das Portal selbst aktualisiert etwa alle 15 Minuten).

**Verbindung testen** prüft den Login und meldet die Zahl der gefundenen Optimierer. Die Integration liest das Monitoring-Portal (Cloud), wie die nachgebaute Home-Assistant-Integration. Die offizielle SolarEdge-API bietet keine Daten je Optimierer.

## Verwendung

Öffnen Sie den Erkennungsbildschirm der Integration: pro Optimierer (pro Solarmodul) wird ein Gerät angeboten, mit **Leistung** (W), **Modulspannung** und **Optimiererspannung** (V), **Strom** (A) und **Gesamtenergie** (kWh). Fügen Sie sie Ihren Dashboards und Szenen hinzu. Ein Optimierer ohne Messung seit über einer Stunde gilt als offline: seine Live-Werte zeigen 0, wie in Home Assistant.

## Szenen und Dashboards

- **Auslöser** _Optimierer offline_: einmal ausgelöst, wenn ein Optimierer über eine Stunde nichts meldet (Filter auf einen Optimierer; Variablen: Name, Seriennummer, letzte Messung).
- **Aktion** _Optimierer aktualisieren_: liest jetzt alle Optimierer (Ausgaben: gefunden, aktualisiert, fehlgeschlagen).
- **Widget** _Solarproduktion_: Gesamtleistung, Optimierer online, bestes Modul und Aktualisieren-Schaltfläche.

## Hilfe

Fragen oder Probleme? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-solaredge-optimizers/issues).
