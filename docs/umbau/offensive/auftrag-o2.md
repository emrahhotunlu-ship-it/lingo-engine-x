# O2 Geschwindigkeit und Stimme

**Ziel:** Emrah wartet nicht mehr auf Claude, die App öffnet schnell, die Stimme kommt sofort und immer.
Emrah: „das Claude immer so im Hintergrund arbeitet ist manchmal blöd … Übersetzungen oder Claude-Satzüberprüfungen dauern relativ lange“, „Ladezeiten sind manchmal lange“, Stimme „noch robuster und noch schneller“.

## Aufgaben
1. **Inventar der Wartezeiten:** jede Stelle, an der auf Claude, Daten, Stimme oder Nachladen gewartet wird (Vorlage, Stufe, Eingabe- und Ausgabelänge, blockiert ja/nein, was man sieht). Tabelle nach `docs/umbau/offensive/wartezeiten.md`.
2. **Laufzeit-Vertrag 0.2.49 → aktuell prüfen.** Typen über das Werkzeug `describe_capabilities` (claude-artifacts) holen, nach `contract/` neben die alten legen, Unterschiede je genutzter Fähigkeit (`db`, `sample`, `comments`, `downloads`) auflisten, Risiken benennen, Adapter so bauen, dass er mit beiden Ständen läuft. Umschalten der Version macht nur der Hauptchat beim Test-Link.
3. **Claude schneller:** `effort` und `fast` nutzen, wo vorhanden; Eingaben und Ausgaben kürzen; Urteil zuerst, Erklärung danach, laufend angezeigt; eine Anfrage statt mehrerer; Hintergrund-Aufrufe dürfen nie vor einem Tipp von Emrah laufen und ruhen, solange er tippt. Qualität gegenprüfen: `english-teacher` vergleicht alte und neue Antworten an mindestens 20 Beispielen. `quick` nur dort, wo die Güte nachweislich reicht.
4. **Vorher da statt hinterher warten:** Übersetzungen der heutigen Sätze vorab bereitstellen und speichern (Wege in `docs/umbau/vokabeln/pflege.md`, `translate@3`), Wort-Übersetzung zuerst aus dem eingebauten Wörterbuch, Claude ergänzt still.
5. **Nie blockieren:** Satz abgeben → sofort weiterlernen; das Ergebnis erscheint als ruhige Karte, sobald es da ist. Was dafür am Bildschirm nötig ist, als Wunsch an O3/O4 beschreiben, die Technik (Warteschlange, Wiederaufnahme, Ablage) hier bauen.
6. **Start:** Zeit bis „Start antippbar“ messen (Playwright mit gedrosselter Verbindung, Handy-Profil), größte Brocken verkleinern oder verschieben. Ziel höchstens 2 s nach dem ersten Mal.
7. **Stimme:** Fähigkeit `tts` prüfen (wo gibt es sie, Verhalten auf Safari/iPhone laut Typen, Grenzen je Stunde) und als schnellen ersten Weg einbauen, wo verfügbar; Kokoro bleibt für alles andere. Sauberer Wechsel ohne doppelte Töne, nie Stille. Auf dem Gerät nicht Prüfbares offen nennen und als kurze Testliste für Emrah notieren.

**Fertig, wenn:** Vorher/Nachher-Tabelle je Wartestelle, alle bisherigen Tests grün, platform-guard ohne Befund.
