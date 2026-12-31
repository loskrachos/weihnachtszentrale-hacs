# Partymodus ab v0.11.0

1. **Weihnachtszentrale → Übersicht → Partymodus starten**. Die Übersicht zeigt den aktiven Modus und die Zahl der vorgemerkten Ausschaltungen.
2. Automatische Ausschaltungen der Zentrale und über **Rollladen | Schließung anfordern** angebundene Fahrten werden gespeichert. Der Modus läuft ohne geöffnetes Dashboard und bleibt über Mitternacht und einen HA-Neustart erhalten. Ein bereits vorgemerktes Licht wird beim nächsten geplanten Einschalten nicht erneut angesteuert.
3. **Partymodus beenden** verarbeitet fällige vorgemerkte Ausschaltungen und anschließend die noch gültigen Schließanforderungen. Eine spätere Einschaltphase während der Party löscht keinen vorgemerkten Aus-Befehl. Das danach ausgeschaltete Gerät folgt ab seinem nächsten Schaltzeitpunkt wieder dem Zeitplan. Bei fehlender Erreichbarkeit versucht die Zentrale die Lichtschaltung erneut. Für Rollläden gelten Zielposition, Lichtblocker und vorhandene Sicherheitsprüfungen.
4. Über die Lichtkacheln und direkt am Gerät bleibt die manuelle Bedienung möglich. Eine manuelle Ausschaltung über die Kachel erledigt eine vorhandene Vormerkung. Ein vor Partybeginn bereits übergebener Befehl läuft regulär weiter.

## Bestehende Automationen anbinden

Separate Automationen mit direkten Licht-Aus- oder Rollladenbefehlen brauchen eine eigene Anbindung. Für normale Abend-Schließfahrten in **Einstellungen → Automationen & Szenen** die Aktion **Rollladen | Schließung anfordern** verwenden. Bei einem vorhandenen direkten Zweig für Saison Aus muss auch dieser Zweig während einer aktiven Party zur Zentrale routen. Vorhandene Bedingungen, Zielpositionen und Sicherheitsskripte berücksichtigen. Keine direkte Aktion zusätzlich ausführen.

Für die separat gewünschte Ausnahme der Terrassen-Sicherheitsfahrt um 23:59:59 in deren Automation eine zusätzliche Zustandsbedingung auf **Weihnachtszentrale | Partymodus aktiv = Aus** ergänzen. Die tatsächliche Entitäts-ID unter **Einstellungen → Geräte & Dienste → Entitäten** prüfen. Damit entsteht während der Party für diesen Termin kein nachzuholender Auftrag. Die übrigen Sicherheitsprüfungen bleiben wirksam.

## Live-Abnahme

Mit einer Testleuchte und einer angebundenen Schließanforderung starten. Party aktivieren, Aus-Zeit abwarten und Vormerkungen prüfen. Beim Beenden prüfen, ob das Licht zuerst ausgeht und die Schließanforderung danach mit dem gespeicherten Ziel ausgeführt wird. Separate HA-Automationen anhand ihrer Ablaufverfolgung prüfen.
