# Preply-Stunde als Ton: Was geht, was empfehle ich? (O5, 23.12.2026)

**Kurz:** Es geht, und zwar ohne dass die Aufnahme das Gerät verlässt. Empfehlung: eine **eigene kleine Seite „Stunde zu Text“** (Weg B), die den Ton am MacBook in etwa einer Viertelstunde in eine Mitschrift mit „Ich“ und „Lehrkraft“ verwandelt. Den Text fügt Emrah in der App unter „Nach der Stunde“ ein. Vorher lohnt ein Blick in Preply selbst (Weg D), das kostet nichts.

Prototyp (privat, erfundene Daten): https://claude.ai/artifact/5fi7oYunPV5bU4nyk5NMXH – Quelltext in `preply-prototyp/`.

## Wie gemessen wurde
Ein erfundenes Gespräch (4 Minuten, 34 Wechsel, 17 eingebaute typische Fehler) mit künstlichen Stimmen: einmal klar, einmal mit mildem, einmal mit übertrieben starkem deutschem Akzent, dazu Telefonqualität. Dauertest mit 48 Minuten und Rauschen. Gerechnet auf **einem** Kern des Cloud-Rechners im echten Browser (Chromium).

**Nicht gemessen:** echte Aufnahmen, echte Geräte (MacBook, iPhone), Safari, starkes Durcheinanderreden. Künstliche Stimmen sind sauberer als eine echte Stunde; die Werte sind also eher die Obergrenze.

## Welches Modell?
| Modell | Größe | Wortfehler Lerner klar / mild / stark | Emrahs Fehler bleiben stehen (von 17) klar / mild / stark | Rechenzeit für 4 min* |
|---|---|---|---|---|
| Whisper tiny.en | 41 MB | 1,5 % / – / 19,9 % | 14 / – / 8 | 38 s |
| Whisper base.en | 77 MB | 0,9 % / 1,8 % / 18,7 % | 15 / 15 / 9 | 57 s |
| Whisper small.en | 249 MB | – (abgebrochen: zu langsam) | – / – / 10 | über 2 min |
| **Moonshine base** | **63 MB** | **0,6 % / 2,4 % / 19,9 %** | **16 / 15 / 9** | **24 s** |

\* je Modell ein Kern, mehrere Modelle liefen gleichzeitig; taugt zum Vergleich, nicht als absolute Zeit. Die Beiträge waren hier schon richtig getrennt.

Die wichtigste Zahl ist die dritte Spalte: Eine Spracherkennung **glättet Fehler weg** („informations“ → „information“). Moonshine lässt am meisten stehen und ist am schnellsten.

## Der ganze Weg im Browser (Moonshine + Sprechertrennung)
| Messung | Ergebnis |
|---|---|
| 4 min Ton, ein Kern | 65–70 s |
| **48 min Ton mit Rauschen, ein Kern** | **14,4 min** (50 min ≈ 15 min) |
| 70 s Ton mit vier Kernen | 19 s statt 30 s; ob claude.ai mehrere Kerne erlaubt, zeigt der Prototyp an |
| Wortfehler ganzes Gespräch | klar 1,3 %, mild 2,2 %, stark 12,8 %, 48-min-Mischung 5,6 % |
| Sprecher richtig (Zeit) | 100 % (Frau/Mann, auch über 48 min) · 100 % bei zwei Männerstimmen (86 s) |
| Redeanteil | 55 %, wahr 55 % |
| Speicher | mp3: höchstens 0,97 GB · **m4a: 1,63 GB** (muss am Stück entpackt werden) |
| Einmaliges Laden | 76 MB, danach aus dem Browser-Speicher |
| Formate | mp3 und m4a gelaufen; wav ist eingebaut, aber nicht getestet |

**iPhone:** Mit rund 1 GB (m4a 1,6 GB) ist die Gefahr groß, dass iOS die Seite beendet; die App hatte dasselbe Problem schon bei der Stimme (29.11.2026). Deshalb MacBook empfehlen, iPhone nur als Versuch.

## Die Wege im Vergleich
| | A in der App | **B eigene Seite** | C über den Claude-Chat | D Preply selbst |
|---|---|---|---|---|
| Geht es? | **Nein, zu groß:** Die App belegt rund 224 MB von 256 MB, das Paket braucht 76 MB | **Ja, Prototyp läuft** | **Nicht verlässlich:** Die Claude-Hilfe nennt Ton nicht als erlaubte Dateiart (Grenze 500 MB je Datei) | Vermutlich, von Emrah zu prüfen |
| Schritte für Emrah | – | Datei wählen, etwa 15 min offen lassen, „Das bin ich“, kopieren, einfügen | hochladen, warten | Auswertung öffnen, kopieren, einfügen |
| Seine Fehler bleiben stehen | wie B | milder Akzent 15 von 17 | nicht gemessen | unbekannt |
| Lehrer und Emrah getrennt | wie B | ja | nicht gemessen | unbekannt; die Lehrkraft wird laut Preply nur aufgenommen, wenn sie selbst zustimmt |
| Datenschutz | – | sehr gut: Ton bleibt auf dem Gerät | Ton geht auf fremde Rechner | liegt bei Preply |

Quellen: [Preply Lesson Insights](https://help.preply.com/en/articles/8800590-lesson-insights) (Zusammenfassung zu Wortschatz, Grammatik und Sprechen; Ton jederzeit herunterladbar; nur mit Zustimmung; Hilfe für Lehrkräfte, die Schülersicht ist dort nicht beschrieben) · [Claude: Dateien hochladen](https://support.claude.com/en/articles/8241126-uploading-files-to-claude).

## Was mit dem Text passiert (gebaut)
„Nach der Stunde“ erkennt eine Mitschrift, fragt, wer Emrah ist, und zeigt danach: Redeanteil, häufigste Fehler mit Zitat und besserer Fassung, C1-Fassungen, Vergleich mit der letzten Stunde. Daraus entsteht dieselbe Übungsrunde wie aus Notizen. Regeln:
- Jedes Zitat wird gegen die Mitschrift geprüft; Unbelegtes fällt weg. Zahlen zählt die App, nie Claude.
- Gespeichert werden nur Auswertung und Zitate von Emrah, nie der ganze Wortlaut und keine Karten mit wörtlichen Sätzen der Lehrkraft.
- Probe mit einem zweiten erfundenen Gespräch: 11 gemeldete Fehler, alle echt; übersehen „a short training“ und „which problems they have actually“.

## Einwilligung
Eine Aufnahme enthält die Stimme der Lehrkraft. Emrah sollte sie vorher fragen. Der Text der Mitschrift geht zur Auswertung an Claude, der Ton nicht.

## FRAGE an Emrah
**Heute:** Du hast nach der Stunde eine Tonaufnahme, die App kann damit nichts anfangen.
**Problem:** Die Spracherkennung passt nicht mehr in die App, sie wäre zu groß.
- **A (Empfohlen):** Eigene kleine Seite am MacBook. Du wählst die Aufnahme, wartest etwa eine Viertelstunde, tippst „Das bin ich“ und kopierst den Text in die App. Der Ton bleibt auf deinem Gerät.
- **B:** Nur Text. Du nimmst die Auswertung, die Preply selbst schreibt, oder die Notizen deiner Lehrkraft. Am wenigsten Arbeit, aber die App kann dein Sprechen dann meist nicht genau bewerten.
- **C:** Vorerst gar kein Ton.

**Warum A:** Nur so sieht die App deine echten Sätze samt Fehlern, und der Test mit künstlichen Stimmen war gut. Vor der Entscheidung bitte einmal mit einer echten Aufnahme ausprobieren: Erst das zeigt, ob es mit deiner Stimme klappt.
