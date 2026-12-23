# Wartezeiten (O2, 23.12.2026)

## Wie gemessen wurde
- **Claude:** Kommandozeile `claude` in der Cloud, dieselben Vorlagen und erfundene Sätze, je 8 / 6 / 4 / 2 Beispiele, Median. „Schnelle Stufe“ = Haiku, „Standard“ = Sonnet. **Das ist nicht die Laufzeit in claude.ai:** Dort denkt die schnelle Stufe laut Vertrag nicht vor, die Standard-Stufe laut Vertrag oft 5–60 s. Die Zahlen gelten nur im Vergleich miteinander. Echte Werte liefert die Tempo-Probe (siehe `status/o2.md`).
- **Start:** Playwright, Handy-Bild 390 px, 900 Wörter, 10 Mbit/s und 150 ms Verzögerung, Rechenleistung voll bzw. auf ein Viertel gebremst; Zeit ab Ende der Test-Hülle bis Messmarke `lx:button`.

## Vorher / nachher
| Stelle | vorher | nachher | Stand |
|---|---|---|---|
| Satz „Auf Deutsch“ an der Karte (Claude fragt) | 6,2–6,9 s · 2.210 Byte Eingabe, 1.400–1.700 Token | **1,7–2,5 s** · 804 Byte, 250–390 Token | gebaut, wirkt sofort |
| Derselbe Satz ein zweites Mal | bis 24 h gespeichert (Claude-Zwischenspeicher), danach neu | **sofort** (Ablage im Browser, 300 Sätze) | gebaut |
| Sätze der nächsten Karten | erst auf Tipp | **vorab geholt** (12 je Anfrage, höchstens 2 Anfragen je Tag), Tipp zeigt sie sofort | gebaut |
| Hintergrund-Anfragen | konnten starten, während Emrah tippt oder selbst wartet | warten auf Tipp-Pause und auf seine Anfrage | gebaut (Vorlagen mit Tagesbudget) |
| Vorab-Arbeit nach dem Öffnen | erst nach der ersten Frage an Claude | ab dem Start, wenn Claude schon erlaubt ist | gebaut, am Gerät zu prüfen |
| „Start“ antippbar, ab dem 2. Öffnen, volle Leistung | 0,61–0,65 s | nicht neu gemessen | Ziel ≤ 2 s schon vorher erfüllt |
| „Start“ antippbar, ab dem 2. Öffnen, Leistung ein Viertel | 2,3–2,5 s (zwei Reihen zu 5) | **2,06 s** (eine Reihe zu 5) | gebaut; Ziel 2 s knapp verfehlt |
| Allererstes Öffnen (alles neu laden) | 4,1 s (voll) / 6,8–7,2 s (Viertel) | unverändert | 3,2 MB; siehe unten |
| Satz prüfen (Wörter, Anwenden, Klinik) | 2,0–3,2 s | **unverändert** | Weg zum gefühlten Tempo: Urteil zuerst zeigen, weiterlernen (Wünsche O1/O3/O4) |
| Vorlesen, wo es die Claude-Stimme gibt | eigene Stimme: Satz erst rechnen | Ton kommt fertig von Claude | gebaut, am Gerät zu messen |

**Probiert und verworfen**
- `effort: low` bei Satzprüfungen: nicht schneller (Unterschiede innerhalb der Streuung) und im Blindvergleich 2-mal besser, 7-mal schlechter, 19-mal gleich. Nicht eingeschaltet (`src/ai/speed.ts`, Tabelle leer).
- `effort: medium` bei Mails: 8,3 statt 6,6 s bzw. gleich. Verworfen.
- Vorlade-Hinweise im Kopf der Seite: kein messbarer Gewinn. Verworfen.
- Wort-Atlas (0,5 MB) beim Start weglassen: ginge nur mit Umbau in `domain/lexicon/unitKnown.ts`, das ihn für Wortarten nutzt. Offen, siehe Wünsche.

## Inventar
„Blockiert“ = ohne Antwort geht es an dieser Stelle nicht weiter. Bytes = Eingabe im Beispiel der Messung.

| Stelle | Vorlage | Stufe | Eingabe | blockiert | was man sieht |
|---|---|---|---|---|---|
| Satz auf Deutsch (Karte, Beispiel) | `sentence-de` (neu; vorher `translate`) | schnell | 0,8 KB | nein | Knopf „übersetzt …“ |
| Übersetzer | `translate` | schnell | 2,2 KB | nein | Text läuft mit |
| Wort antippen | eingebautes Wörterbuch zuerst; nur Unbekanntes `word-lookup` | schnell | 1,8 KB | nein | Fenster sofort, Bedeutung folgt |
| Eigener Satz, Wörter anwenden | `vocab-own-sentence`, `vocab-transfer` | Standard | 8,7–9,3 KB | **ja** | „Claude prüft“ |
| Einspruch dazu | dieselben | gründlich | wie oben | ja | „prüft noch einmal“ |
| Anwenden: Brücken-Satz | `apply-bridge` | Standard | 13 KB | **ja** | „Claude prüft“ |
| Hilfe-Beispiel dazu | `apply-bridge-help` | schnell | – | nein | Knopf lädt |
| Mail, Zusammenfassung | `apply-reply`, `apply-summary`, `c1-mail` | Standard | 6–8 KB | ja | Prüfanzeige |
| Satz-Klinik | `sentence-clinic` | Standard | 7,8 KB | ja | Prüfanzeige |
| Falsche Grammatik-Antwort | `mistake-why` | schnell | 2,7 KB | nein, „Weiter“ geht | Rückmeldung sofort, Erklärung folgt |
| „Auch richtig?“ | `grammar-fit`, `synonym-check` | schnell | – | nein | Hinweis folgt |
| Chat | `companion-chat` | Standard | Verlauf | nein | Text läuft mit |
| Lehrer-Feedback | `teacher-feedback` | gründlich | – | ja | (O5) |
| Einschätzung, Wochenbericht, Diagnose, Vorrat | `assess`, `weekly-report`, `diagnose`, `grammar-items`, `word-bank` … | gründlich/Standard | – | nein | Hintergrund |
| Start | 3,2 MB beim ersten Mal, danach aus dem Browser | – | – | ja | Startbild |
| Übungen öffnen | gepackte Aufgaben, laden nach dem Start-Knopf | – | 0,2 MB | kurz | Startbild |
| Vorlesen | Claude-Stimme → eigene Stimme → Gerätestimme | – | – | nein | Knopf pulsiert |

**Doppelte Wartezeit gefunden:** Benutzt der Lernende ein falsches Wort statt des Zielworts („deny“ statt „decline“), verwirft `judge.ts` die Antwort und fragt absichtlich ein zweites Mal (in der Messung in beiden Fassungen, 1 von 4 Beispielen). Wunsch an O1.

## Laufzeit-Vertrag 0.2.49 → 0.2.111
Neue Typen liegen in `contract/0.2.111/`, die maßgeblichen alten unverändert in `contract/`. `contract/tts.d.ts` ist zusätzlich eingebunden. Der Code läuft mit beiden Ständen: unbekannte Fähigkeit → `null`, unbekannte Option → übergangen.

| Fähigkeit | Neu | Risiko für uns |
|---|---|---|
| `db` | 25.000 statt 5.000 Dokumente; Gesamtgröße gedeckelt (`quota_exceeded` jetzt auch bei Änderungen); `revoked` auch nach gescheitertem Update; bei Funkloch evtl. kein Fehler, nur Stille; neue Zugriffsregeln (`self`) | Dokumenten-Wächter rechnet weiter mit 5.000 (zu streng, nicht falsch). Ladezustand ohne Netz einmal prüfen. Standardrechte für die Eigentümer-App gleich |
| `sample` | `effort`, `fast`, `model`, `modelTier: inherit`; 256 statt 64 KiB Eingabe; Websuche; `rate_limited` mit `reason` | keins; unser 60-KB-Deckel bleibt |
| `comments` | eigene Anker, `onSendToClaude`, neue Fehlercodes | keins; `composer_only` gibt es weiter |
| `downloads` | mehr Dateitypen; kleine Datei teils ohne Rückfrage; neue Fehlercodes | keins; Unbekanntes gilt schon als „nicht verfügbar“ |
| `permissions` | steht nicht mehr in der Liste der Fähigkeiten, wird im `tts`-Text aber noch genannt | fehlt sie, gilt wie bisher: Hintergrund erst nach der ersten Antwort |
| `tts` | neu | muss beim Test-Link angemeldet werden (`tts: {}`), sonst bleibt alles wie heute |
