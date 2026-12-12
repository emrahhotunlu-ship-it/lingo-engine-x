// Oberflächentexte Deutsch. Platzhalter: {name}. Mehrzahl: Schlüssel mit _one / _other.
import { ttDe } from './parts/tt.de';
import { lp3De, type Lp3Key } from './lp3';
// Einfache Sprache, keine Fachwörter (CLAUDE.md A2).

import { aiDe } from './parts/ai.de';
import { learnDe } from './parts/learn.de';
import { speakDe } from './parts/speak.de';
import { bizDe } from './parts/biz.de';
import { voiceDe } from './parts/voice.de';
import { companionDe } from './parts/companion.de';
import { inputDe } from './parts/input.de';
import { progressDe } from './parts/progress.de';
import { trainerDe } from './parts/trainer.de';
import { actDe } from './parts/act.de';
import { standDe } from './parts/stand.de';
import { engineDe } from './parts/engine.de';
import { hintDe } from './parts/hint.de';
import { applyDe } from './parts/apply.de';
import { sayDe } from './parts/say.de';
import { fluencyDe } from './parts/fluency.de';
import { c1De } from './parts/c1.de';
import { tonesDe } from './parts/tones.de';
import { repairDe } from './parts/repair.de';
import { navDe } from './parts/nav.de';
import { patternsDe } from './parts/patterns.de';
import { teacherDe } from './parts/teacher.de';
import { nbShDe } from './parts/nbSh.de';
import { readMessages } from '../modules/read/registry';
import { applyMessages } from '../modules/apply/registry';
import { nbHeuteDe } from './parts/nbHeute.de';
import { bookDe } from './parts/book.de';
import { kernDe } from './parts/kern.de';
import { nbLernenDe } from './parts/nbLernen.de';
import { nbWsDe } from './parts/nbWs.de';
import { nbSprechenDe } from './parts/nbSprechen.de';
import { nbProfilDe } from './parts/nbProfil.de';
import { nbTrainingDe } from './parts/nbTraining.de';
import { exDe } from './parts/ex.de';
import { stxDe } from './parts/stx.de';
import { gxDe } from './parts/gx.de';
import { gmDe } from './parts/gm.de';
import { wxDe } from './parts/wx.de';
import { hxDe } from './parts/hx.de';
import { fxDe } from './parts/fx.de';
import { awDe } from './parts/aw.de';
import { themeDe } from './parts/theme.de';
import { bandDe } from './parts/band.de';
import { shellDe } from './parts/shell.de';
import { startDe } from './parts/start.de';
import { diktatDe } from './parts/diktat.de';
import { vDe } from './parts/v.de';
import { vhDe } from './parts/vh.de';
import { vuDe } from './parts/vu.de';
import { vmDe } from './parts/vm.de';
import { vgDe } from './parts/vg.de';

export const de = {
  ...aiDe,
  // KI-Tutor (MVP)
  ...ttDe,
  ...learnDe,
  // Phase 3 – Sprechen, Business, Stimme
  ...speakDe,
  ...bizDe,
  ...voiceDe,
  // Phase 5 – Begleiter, Übersetzer, Preply
  ...companionDe,
  // Phase 4 – Lesen, Hören, Schreiben, Entdecken
  ...inputDe,
  // Phase 6 – Urteil, Fortschritt, Wortschatztest, Einstellungen
  ...progressDe,
  // Trainer: neue Abfragearten und Wendungen
  ...trainerDe,
  // Wörter aktivieren, Stufe 2: Aufgaben A2–A5, Marken, Vorprüfung, Messung
  ...actDe,
  // Lücken aus dem Abgleich: Wochen-Check, Wochenstreifen, Farbthemen, Kontext, Was ist neu
  ...standDe,
  // Kurs-Erweiterung, Wischgesten, Vibration
  ...engineDe,
  // Erst ein Hinweis, dann die Lösung (Selbstkorrektur)
  ...hintDe,
  // Lernberatung 27.09.: „Sag es“
  ...sayDe,
  ...applyDe,
  // Lernberatung 27.09.: Flüssigkeit 90 – 60 – 45, „Mein nächster Termin“
  ...fluencyDe,
  // Lernberatung 27.09.: C1-Werkzeugkasten, Eine Botschaft – drei Tonlagen
  ...c1De,
  ...tonesDe,
  // Lernberatung 27.09., V2 – Reparatur-Sätze
  ...repairDe,
  // UX-Beratung 27.09.: neue Grundstruktur
  ...navDe,
  // Lernberatung 27.09., V3 – Deutsch-Fallen, V8 – Wochenfokus
  ...patternsDe,
  // Lehrer-Feedback einfügen (28.09.2026, ersetzt die Preply-Brücke)
  ...teacherDe,
  // Neubau (docs/neubau/architektur.md §2.8): je Bereich ein Teil, nur mit eigenem Präfix
  ...nbShDe,
  // Lesen (13.10.2026): Texte des Moduls, Präfix `rd`
  ...readMessages.de,
  // Anwenden (F3, 04.11.2026): Texte des Moduls, Präfix `ax`
  ...applyMessages.de,
  ...nbHeuteDe,
  ...kernDe,
  ...bookDe,
  ...nbLernenDe,
  ...nbWsDe,
  ...nbSprechenDe,
  ...nbProfilDe,
  ...nbTrainingDe,
  // Lernplattform 2.0: je Paket ein Teil, nur mit eigenem Präfix
  ...exDe,
  ...stxDe,
  ...gxDe,
  ...gmDe,
  ...wxDe,
  ...hxDe,
  ...fxDe,
  ...awDe,
  // Relaunch Stufe 1: Akzentfarbe (P1 S1-TOK)
  ...themeDe,
  // Relaunch Stufe 1, P3: Übungsrahmen mit Band
  ...bandDe,
  ...shellDe,
  ...startDe,
  ...diktatDe,
  // Relaunch Teil 1c, D1: Standardtexte der Design-Bausteine (src/ui/v)
  ...vDe,
  ...vhDe,
  ...vuDe,
  ...vmDe,
  ...vgDe,
  // Lernplattform 3.0: Teile unter `parts/lp3/` (Glob, Präfix je Bereich)
  ...lp3De,
  appName: 'Lingo-Engine X',
  openSettings: 'Einstellungen öffnen',
  settings: 'Einstellungen',
  close: 'Schließen',
  skipToContent: 'Zum Inhalt springen',
  loadingData: 'Deine Daten werden geladen',

  noDbTitle: 'Datenbank nicht verfügbar',
  noDbBody:
    'Diese Ansicht hat keinen Zugriff auf deine Daten. Öffne die App als veröffentlichtes Artefakt in claude.ai – dann erscheinen dein Kurs, deine Vokabeln und deine Serie.',
  noDbSafe: 'Es wurde nichts verändert.',
  offlineTitle: 'Verbindung zu deinen Daten unterbrochen',
  offlineBody: 'Die App erhält gerade keine Daten. Bereits Gespeichertes bleibt erhalten. Lade die Seite neu, um die Verbindung wiederherzustellen.',
  offlineReload: 'Neu laden',

  migEyebrow: 'Einmalige Umstellung',
  migTitle: 'Deine Daten ziehen mit um',
  migLead: 'Die neue App prüft zuerst alles, was schon da ist. Noch wird nichts geschrieben – erst wenn du unten bestätigst.',
  migReading: 'Deine Daten werden gelesen',
  migReadFailed: 'Die Daten konnten nicht gelesen werden: {msg}',
  migSummaryTitle: 'Das Wichtigste',
  migStreakKeeps: 'Deine Serie',
  migCounts: '{vocab} Vokabeln · {topics} Grammatikthemen · {done} von {total} Lektionen',
  migHidden_one: 'dazu {n} ausgeblendete',
  migHidden_other: 'dazu {n} ausgeblendete',
  migNothingDeleted: 'Nichts wird gelöscht.',
  migAddTitle: 'Wird ergänzt',
  migAddPlan: 'Jede bisher geübte Karte bekommt einen neuen Wiederholungsplan. Deine bisherigen Werte bleiben stehen.',
  migAddMark: 'Ein Vermerk, dass die Umstellung erledigt ist.',
  migRescue_one: '{n} Änderung aus diesem Browser war noch nicht gespeichert und wird ergänzt.',
  migRescue_other: '{n} Änderungen aus diesem Browser waren noch nicht gespeichert und werden ergänzt.',
  migRescueSafe: 'Ergänzt werden nur fehlende Einträge, Lerntage und abgeschlossene Lektionen. Alles andere bleibt in diesem Browser und in der Sicherung erhalten.',
  migKeepTitle: 'Bleibt, wie es ist',
  migKeepBody: 'Nichts wird gelöscht und kein Wert durch einen älteren ersetzt.',
  migKeepDaily: 'Die Beiträge und Aufgaben deines abendlichen Claude-Tagesauftrags ({n}) bleiben genau, wie sie sind.',
  migSkippedTitle: 'Aus diesem Browser nicht übernommen',
  skipNotMerged: 'weicht ab – wird nicht automatisch zusammengeführt',
  skipPartial: 'Lerntage und Lektionen ergänzt, weitere Abweichungen nicht übernommen',
  skipReadOnly: 'gehört zum Claude-Tagesauftrag',
  skipInvalid: 'unerwarteter Aufbau',
  skipDbInvalid: 'Eintrag in der Datenbank hat einen unerwarteten Aufbau – nichts überschrieben',
  skipUnknown: 'unbekannter Bereich',
  skipMissing: 'die Kopie fehlt',
  migInvalidTitle: 'Nicht lesbar',
  migInvalidBody: 'Diese Einträge haben einen unerwarteten Aufbau. Sie bleiben unangetastet.',
  migBlockedTitle: 'Umstellung vorerst angehalten',
  migBlockedProfile: 'Dein Profil hat einen unerwarteten Aufbau. Damit deine Serie sicher bleibt, wird nichts geschrieben.',
  migBlockedTruncated: 'Ein Bereich ist so groß, dass er vielleicht nicht vollständig gelesen wurde. Damit nichts fehlt, wird nichts geschrieben.',
  migBlockedNext: 'Lade die Sicherung herunter und gib in claude.ai Bescheid – dann wird das zuerst geklärt.',
  migDetails: 'Alle Datenarten im Detail',
  migDefaultVocab_one: 'Dazu {n} Startvokabel, die bisher nur in der alten App hinterlegt war – wie bisher mitgezählt.',
  migDefaultVocab_other: 'Dazu {n} Startvokabeln, die bisher nur in der alten App hinterlegt waren – wie bisher mitgezählt.',
  migDefaultTopics_one: 'Dazu {n} Grammatikthema, das bisher nur in der alten App hinterlegt war – wie bisher mitgezählt.',
  migDefaultTopics_other: 'Dazu {n} Grammatikthemen, die bisher nur in der alten App hinterlegt waren – wie bisher mitgezählt.',
  migBackup: 'Vorher Sicherung herunterladen',
  migRun: 'Umstellung ausführen',
  migProgress: '{done} von {total} Schritten',
  migBusy: 'Die Umstellung läuft gerade in einem anderen Fenster. Bitte kurz warten.',
  migFailed: 'Die Umstellung wurde unterbrochen ({msg}). Bereits Ergänztes bleibt gültig – du kannst sie einfach erneut starten.',
  migRetry: 'Erneut prüfen',
  migDoneTitle: 'Umstellung abgeschlossen',
  migDoneBody: 'Deine Daten sind übernommen. Die Übersicht wird geladen.',
  lateTitle: 'Aus diesem Browser nachtragen',
  lateBody_one: 'In diesem Browser liegt noch {n} Änderung der alten App, die nie gespeichert wurde. Sie wird ergänzt – bestehende Werte bleiben.',
  lateBody_other: 'In diesem Browser liegen noch {n} Änderungen der alten App, die nie gespeichert wurden. Sie werden ergänzt – bestehende Werte bleiben.',
  lateRun: 'Nachtragen',
  lateNotesTitle: 'Nicht automatisch übernommen:',
  lateNotesHint: 'Diese Stände bleiben in diesem Browser und in jeder Sicherung erhalten. Bei Bedarf wird das beim Umzug geklärt.',
  lateAck: 'Zur Kenntnis genommen',
  lateRunning: 'Wird nachgetragen',
  lateFailed: 'Nachtragen unterbrochen ({msg}). Du kannst es erneut versuchen.',

  colVocab: 'Vokabeln',
  colGrammar: 'Grammatikthemen',
  colLesson: 'Lektionsinhalte',
  colLog: 'Tagesprotokolle',
  colDaily: 'Tagesaufgaben',
  colFeed: 'Entdecken-Beiträge',
  colWriting: 'Texte',
  colChunk: 'Wendungen',
  colScene: 'Rollenspiel-Szenen',
  colPreply: 'Preply',
  colArticles: 'Artikel',
  colReading: 'Leseergebnisse',
  colLpool: 'Hörtexte',
  colWprompt: 'Schreibaufgaben',
  colApp: 'Profil, Kurs und Verlauf',

  ovEyebrow: 'Übersicht',
  ovTitle: 'Fortschritt',
  ovLead: 'Hier prüfst du, ob alles angekommen ist, was du bisher gelernt hast.',
  streakLabel: 'Serie',
  streakDays_one: '{n} Tag',
  streakDays_other: '{n} Tage',
  streakUnit_one: 'Tag',
  streakUnit_other: 'Tage',
  streakTodayDone: 'Heute schon gelernt',
  streakTodayOpen: 'Heute noch offen',
  courseLabel: 'Kurs',
  courseUnit: 'von {total} Lektionen',
  courseNext: 'Als Nächstes: {title}',
  vocabLabel: 'Wortschatz',
  vocabUnit_one: 'Karte',
  vocabUnit_other: 'Karten',
  vocabHidden_one: 'dazu {n} ausgeblendete',
  vocabHidden_other: 'dazu {n} ausgeblendete',
  vocabDue_one: '{n} heute fällig',
  vocabDue_other: '{n} heute fällig',
  stage0: 'Neu',
  stage1: 'Erkennen',
  stage2: 'Zuordnen',
  stage3: 'Mit Stütze abrufen',
  stage4: 'Frei abrufen',
  stage5: 'Frei anwenden',
  grammarLabel: 'Grammatik',
  grammarWeakest: 'Brauchen am meisten Übung',
  assessLabel: 'Einschätzung',
  assessNone: 'Noch keine Einschätzung vorhanden.',
  assessOtherLang: 'Die ausführliche Begründung liegt auf Englisch vor und wird bei der nächsten Einschätzung auf Deutsch erneuert.',
  measuresToggle: 'Messwerte dahinter',
  measuresMastery: 'Beherrschung (Schätzwert)',
  measuresAnswers_one: '{n} Antwort',
  measuresAnswers_other: '{n} Antworten',
  migratedOn: 'Deine Daten aus der alten App sind seit {date} hier.',

  settingsLanguage: 'Sprache',
  settingsAppearance: 'Darstellung',
  themeDark: 'Dunkel',
  themeDim: 'Gedämpft',
  themeLight: 'Hell',
  themeAuto: 'Automatisch',
  settingsData: 'Daten',
  exportButton: 'Alle Daten als JSON sichern',
  exportRunning: 'Sicherung wird erstellt',
  exportSaved: 'Sicherung gespeichert.',
  exportDeclined: 'Speichern abgebrochen.',
  exportUnavailable: 'Dateien speichern ist in dieser Ansicht nicht verfügbar.',
  exportBusy: 'Es ist schon ein Speichern-Dialog offen.',
  exportFailed: 'Die Sicherung konnte nicht erstellt werden.',
  settingsDiagnostics: 'Diagnose',
  capDb: 'Datenbank',
  capSample: 'Claude (KI)',
  capDownloads: 'Dateien speichern',
  capReady: 'bereit',
  capPending: 'wird verbunden',
  capAbsent: 'nicht verfügbar',
  diagDocuments: 'Dokumente in der Datenbank',
  diagDocumentsValue: '{n} von 5.000',
  diagDocumentsUnknown: 'wird gezählt',
  diagBuild: 'App-Version',
  diagSchema: 'Datenversion',
  diagSchemaNone: 'noch nicht umgestellt',
  diagLog: 'Fehlerprotokoll',
  diagLogEmpty: 'Keine Fehler protokolliert.',
  diagLogClear: 'Protokoll leeren',
  diagLogCopy: 'Protokoll kopieren',
  diagLogCopied: 'Kopiert.',
  diagLogCopyFailed: 'Kopieren ist hier nicht erlaubt.',
  saveFailed: 'Konnte nicht gespeichert werden – die Änderung wurde zurückgenommen.',

  navLabel: 'Bereiche',
  navToday: 'Heute',
  navOverview: 'Fortschritt',
  tabOverview: 'Fortschritt',
  tdStreak_one: 'Serie: {n} Tag',
  tdStreak_other: 'Serie: {n} Tage',
  tdStatusOpen_one: 'Noch {n} Karte',
  tdStatusOpen_other: 'Noch {n} Karten',
  tdStatusDone: 'Fertig für heute',
  tdStatusNothing: 'Heute gibt es nichts zu wiederholen.',
  tdLoading: 'Dein Tagesplan wird geladen',
  tdPflicht: 'Pflicht',
  tdReviewTitle: 'Wiederholen',
  tdReviewEta: 'etwa {min} Min.',
  tdReviewProgress: '{done} von {total} erledigt · etwa {min} Min.',
  tdStart: 'Starten',
  tdContinue: 'Weiter',
  tdDoneItem: 'Wiederholen · {total} von {total} erledigt',
  tdProgressLabel: '{done} von {total} erledigt',
  tdExtraTitle: 'Freiwillig',
  tdExtraStart: 'Freiwillig weiterüben',
  tdExtraHint: 'Zählt als Extra, nicht zum Tagesziel.',
  tdExtraCount_one: 'Extra: {n} Karte',
  tdExtraCount_other: 'Extra: {n} Karten',
  tdBalance_one: 'Heute: {answers} Antwort · {pct} % richtig · {min} von {goal} Min.',
  tdBalance_other: 'Heute: {answers} Antworten · {pct} % richtig · {min} von {goal} Min.',
  tdPlanError: 'Dein Tagesplan konnte gerade nicht erstellt werden. Deine Daten sind unverändert.',
  tdPlanRetry: 'Erneut versuchen',
  tdNotSaved: 'Noch nicht alles gespeichert.',
  tdRetrySave: 'Erneut speichern',
  tdLocalPlan: 'Der Tagesplan konnte nicht gespeichert werden und gilt nur in diesem Fenster.',

  trClose: 'Runde beenden',
  trProgress: 'Karte {n} von {total}',
  trExtraBadge: 'Extra',
  trPurposeLabel: 'Wozu:',
  trResultLabel: 'Deine Antwort und die Lösung',
  trWhyLabel: 'Warum',
  trYour: 'Deine Antwort',
  trSolution: 'Lösung',
  trEmpty: '(keine Eingabe)',
  trVerdictCorrect: 'Richtig',
  trVerdictNear: 'Fast richtig',
  trVerdictWrong: 'Noch nicht',
  trCheck: 'Prüfen',
  trGapLabel: 'Lücke im Satz: {sentence}',
  trTypeLabel: 'Englisches Wort für: {meaning}',
  trHint: 'Bedeutung: {meaning}',
  trHintPhrase: 'Die Wendung bedeutet: {meaning}',
  trHintLetter: 'Beginnt mit „{letter}“',
  trEnterHint: 'Enter übernimmt den Vorschlag, 1–4 wählt selbst.',
  trSuggest: 'Vorschlag: {grade}',
  trRateLabel: 'Wie gut saß es?',
  trChoicesLabel: 'Antwortmöglichkeiten',
  grade1: 'Nochmal',
  grade2: 'Schwer',
  grade3: 'Gut',
  grade4: 'Leicht',
  ivMin: 'in {n} Min.',
  ivHour: 'in {n} Std.',
  ivDay_one: 'in {n} Tag',
  ivDay_other: 'in {n} Tagen',
  ladderLabel: 'Stufe {n} von 5 · {name}',
  task_mc_en: 'Was bedeutet das markierte Wort?',
  task_mc_de: 'Welches englische Wort passt?',
  task_cloze_hint: 'Ergänze die Lücke.',
  task_cloze: 'Ergänze die Lücke.',
  task_type: 'Schreib das englische Wort.',
  task_colloc: 'Welches Wort passt dazu?',
  purpose1: 'Form und Bedeutung verknüpfen – damit du das Wort sofort verstehst und abrufen kannst.',
  purpose2: 'Das richtige Wort unter ähnlichen finden – das schärft die Abgrenzung.',
  purpose3: 'Selbst hervorholen, mit kleiner Hilfe – aktiver Abruf festigt stärker als Wiedererkennen.',
  purpose4: 'Ohne Hilfe abrufen – wie im Meeting, wenn dir niemand das Wort vorsagt.',
  purposeColloc: 'Feste Verbindungen machen dein Englisch natürlich – im Beruf und in C1-Prüfungen zählt genau das.',
  whyChoiceBelongs: 'Deine Wahl „{chosen}“ gehört zu „{word}“.',
  whyWordIs: '„{word}“ bedeutet: {meaning}.',
  whyCollocWrong: 'Die feste Verbindung lautet „{p}“ – nicht mit „{chosen}“.',
  whyOtherWord: '„{given}“ ist ein anderes Wort aus deinem Wortschatz. Gesucht war „{word}“.',
  whyTypo: 'Nur ein Tippfehler – das zählt als fast richtig.',
  whyForm: 'Im Satz steht die Form „{form}“ von „{lemma}“.',
  whyUk: 'Britische Schreibweise – zählt als richtig. US-Form: „{us}“.',
  whyMeaning: '„{word}“ = {meaning}',
  whyPos: 'Wortart: {pos}',
  whyCollocDe: 'Typische Verbindung: „{p}“ – {de}',
  whyColloc: 'Typische Verbindung: „{p}“',
  whyWordOnly: 'Präg dir „{word}“ im Satz ein.',
  pos_noun: 'Nomen',
  pos_verb: 'Verb',
  pos_adj: 'Adjektiv',
  pos_adv: 'Adverb',
  pos_prep: 'Präposition',
  pos_conj: 'Konjunktion',
  pos_phrase: 'Wendung',
  pos_phrasal: 'Verb mit Partikel',
  srcLabel: 'Quelle: {src}',
  introEyebrow: 'Neues Wort',
  introTask: 'Neues Wort – lies es dir einmal in Ruhe durch.',
  introPurpose: 'Danach fragen wir es gleich ab.',
  introContinue: 'Weiter',
  sumTitle: 'Runde geschafft',
  sumStats: '{n} Antworten · {pct} % richtig',
  sumEmpty: 'Für diese Runde gibt es gerade keine Karten.',
  sumDoneToday: 'Wiederholen ist für heute erledigt.',
  sumBack: 'Zurück zu Heute',
  sumNotSaved_one: '{n} Antwort noch nicht gespeichert.',
  sumNotSaved_other: '{n} Antworten noch nicht gespeichert.',

  // Trainer: Status, automatische Einstufung, Beispiele, Wort-Antippen (CLAUDE.md A7)
  confNew: 'neu',
  confShaky: 'unsicher',
  confGrowing: 'wird fester',
  confSolid: 'sicher',
  confStrong: 'sehr sicher',
  confLabel: 'Sicherheit: {level}',
  exKindLabel: 'Abfrageart: {name}',
  exName_mc_en: 'Bedeutung wählen',
  exName_mc_de: 'Wort wählen',
  exName_cloze_hint: 'Ergänzen mit Hilfe',
  exName_cloze: 'Selbst ergänzen',
  exName_type: 'Wort schreiben',
  exName_colloc: 'Wortpartner',
  exModeEarlier: '{mode} (bisher)',
  exMode_recog: 'Erkennen',
  exMode_cloze: 'Lücke',
  exMode_type: 'Tippen',
  exMode_colloc: 'Wortpartner',
  exMode_listen: 'Hören',
  exMode_produce: 'Anwenden',
  trInfo: 'Wozu diese Übung?',
  trNext: 'Weiter',
  trAgainIn: 'Wieder {when}',
  trTip: 'Tipp',
  trTipLetter: 'Erster Buchstabe',
  trTilesTypeLabel: 'Bausteine tippen',
  trTilesTypeHint: 'Oder tippe die Wörter: Wort, Leertaste · Enter prüft',
  trTilesTypeMiss: '„{word}“ ist kein freier Baustein.',
  trTipRemove: 'Falsche Option streichen',
  trTipPos: 'Wortart',
  trMore: 'Mehr Infos',
  trMoreLess: 'Weniger',
  trMoreMeaning: 'Bedeutung',
  trMoreDef: 'Erklärung',
  trMorePos: 'Wortart',
  trMoreCol: 'Typische Verbindungen',
  trMoreRegister: 'Stil',
  trTrans: 'Deutsch',
  trTransBusy: 'Übersetzt …',
  trTransFail: 'Übersetzung gerade nicht möglich. Tippe noch einmal.',
  trVerdictTypo: 'Fast richtig – Tippfehler',
  trVerdictForm: 'Fast richtig – andere Form',
  trVerdictSynonym: 'Auch möglich – gesucht war „{solution}“',
  trAgainBadge: 'noch einmal',
  trVerdictUk: 'Richtig – britische Schreibweise',
  trUsHint: 'US-Schreibweise: {us}',
  trFormHint: '{form}: {word}',
  trBaseForm: 'Grundform: {lemma}',
  form_past: 'Vergangenheit',
  form_pastPart: 'Partizip Perfekt',
  form_ing: '-ing-Form',
  form_third: '3. Person Singular',
  form_plural: 'Mehrzahl',
  form_comparative: 'Steigerung',
  form_superlative: 'Höchststufe',
  form_misc: 'Gesuchte Form',
  trExamples: 'Beispiele',
  trExamplesLoading: 'Claude schreibt Beispielsätze …',
  lkDialog: 'Wort nachschlagen: {word}',
  lkClose: 'Schließen',
  lkListen: 'Anhören',
  voiceWait: 'Die neue Stimme rechnet den Satz – einen Moment.',
  voiceWaitLong: 'Die neue Stimme braucht diesmal länger. Du kannst weiterlernen; beim nächsten Tippen spielt der Satz sofort.',
  lkSave: 'Als Karte speichern',
  lkSaved: 'In deinen Karten',
  lkSavedToast: 'Als Karte gespeichert',
  lkAddedToast: 'Satz an deiner Karte ergänzt',
  lkExistsToast: 'Diese Karte gibt es schon – nichts geändert',
  lkExists: 'Schon in deinen Karten',
  lkDictNote: 'Aus dem Wörterbuch',
  lkSaveFailed: 'Speichern hat nicht geklappt. Versuch es noch einmal.',
  lkAsk: 'Claude fragen',
  lkNotFound: 'Nicht im eingebauten Wörterbuch.',
  lkForm: 'Im Satz: {form}',
  lkInContext: 'Hier im Satz',
  lkStage: 'Stufe {n} von 5',
  pos_pron: 'Pronomen',
  pos_det: 'Begleiter',
} as const;

/** Alle Schlüssel: die festen Teile und die Schlüssel der Lernplattform-3.0-Teile (Präfix je Bereich, per Glob eingesammelt, `lp3.ts`). */
export type MessageKey = keyof typeof de | Lp3Key;
