// Paket O6 → Übergabe an Heute (Design-Paket): fertige kleine Bausteine. Sie bringen keine eigene Karte, keinen Rand und keine Überschrift mit; Farben
// kommen allein aus Schrift- und Flächenvariablen. Daten holen die Haken, die Bausteine selbst sind reine Anzeige.
//
//   const stand = useWordStand();                       // Wortstand, Verlauf, Moment
//   <WordCurve points={stand.series} />                 // Wortschatz-Kurve (leer unter 7 Tagen Verlauf)
//   <LearnDots days={learnWeek(profile, today, today).days} />   // Wochenreihe
//   {stand.moment && <MomentLine moment={stand.moment.m} />}      // „Zuletzt geschafft“
//   const { sentences } = useOwnSentences(); const s = sentenceOfDay(sentences, today); {s && <OwnSentenceView s={s} />}   // Satz des Tages
//
// Rundenende: `useRoundMoment(seit, fertig)` liefert genau eine wahre Aussage und merkt sie sich gegen Wiederholung.

export { LearnDots } from './LearnDots';
export { MomentLine, useMomentText } from './MomentLine';
export { OwnSentenceView } from './OwnSentenceView';
export { useOwnSentences } from './usePath';
export { useRoundMoment } from './useRoundMoment';
export { useWordStand, useWordUnits } from './useWordStand';
export { WordCurve } from './WordCurve';
export { learnWeek, weekTarget } from '../../../domain/progress/stand/learnWeek';
export { sentenceOfDay } from '../../../domain/progress/stand/sentences';
