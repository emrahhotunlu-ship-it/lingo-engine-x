// Sinngruppen üblicher C1-Redemittel (Emrah 26.12.2026: „warum so viele Wörter mit ähnlichem Sinn?“). Daten, kein Code; allgemeines Englisch in
// US-Schreibweise, keine echten Daten. Zwei Aufgaben (domain/senseGroup.ts, domain/twin.ts):
//  1. Verteilen: Wendungen derselben Gruppe werden nicht kurz nacheinander neu eingeführt (`en`, alle Listen in `swap`, `de`).
//  2. Fairness: Wendungen EINER Liste in `swap` sind austauschbar – tippt Emrah eine andere daraus, heißt es „passt hier auch“. Eine Wendung darf
//     in mehreren Listen stehen; verglichen wird immer nur innerhalb einer Liste. Vier Arten, je nachdem, wo die Wendung im Satz steht:
//     `adv`    steht für sich: am Satzanfang oder nach einem Komma, UND danach folgt ein Satzzeichen (*On balance, …*).
//     `start`  nur am Satzanfang, danach geht der Satz ohne Komma weiter (*Unlike last year, …*, *I look forward to hearing from you soon.*).
//     `frame`  an jeder Stelle, gleicher Anschluss danach (Nomen, Verb, Satzende: *We'll keep both for now.*).
//     `clause` wie `frame`, danach ein dass-Satz. „that“ am Ende darf auf der Karte fehlen; dann fehlt es auch bei der Antwort, und danach muss
//              gleich der Satz weitergehen (nicht *There is a good chance of …*).
//     Gegengelesen von english-teacher am 27.12.2026; Paare, die nie in einer Liste stehen dürfen, hält tests/unit/vocab/senseGroup.test.ts fest.
// `de` = deutsche Bedeutungen, an denen eine Karte die Gruppe auch dann bekommt, wenn die englische Wendung hier nicht steht. Ein einzelnes
// englisches Wort zählt nur mit passender deutscher Bedeutung (*since* „weil“ ja, „seit“ nein). Alle Listen mit „|“ getrennt.

export type SwapList = { slot: 'adv' | 'start' | 'frame' | 'clause'; en: string };
export type SenseGroupRaw = { id: string; de: string; en?: string; swap?: readonly SwapList[] };

const adv = (en: string): SwapList => ({ slot: 'adv', en });
const start = (en: string): SwapList => ({ slot: 'start', en });
const frame = (en: string): SwapList => ({ slot: 'frame', en });
const clause = (en: string): SwapList => ({ slot: 'clause', en });

export const SENSE_GROUPS: readonly SenseGroupRaw[] = [
  {
    id: 'opinion', // Meinung sagen
    swap: [
      adv("from my perspective|from my point of view|from my viewpoint|from my standpoint|from where I stand|in my view|in my opinion|to my mind|as I see it|the way I see it"),
      clause("I tend to think that|I tend to believe that|I'm inclined to think that|I'm inclined to believe that|I'm inclined to say that|I'd be inclined to think that|I'd be inclined to say that|I lean toward thinking that"),
      clause("I'm convinced that|I firmly believe that|I strongly believe that|I truly believe that"),
      clause("I'm of the opinion that|I'm of the view that|I take the view that|I hold the view that"),
      clause('it seems to me that|it appears to me that'),
      clause("I have the impression that|I get the impression that|I have the feeling that|I get the feeling that|I get the sense that|I have the sense that"),
    ],
    en: "I'd argue that|I'd say that|if you ask me|in my humble opinion|as far as I'm concerned|personally speaking|I believe that|I think that|I feel that|I suspect that|I'd suggest that|my take on this is|my take is that|my view is that|my feeling is that|the way I look at it|in my estimation|in my experience|from my experience|speaking from experience|it could be argued that|one could argue that|would be inclined to|be inclined to",
    de: 'aus meiner Sicht|aus meiner Perspektive|meiner Meinung nach|meiner Ansicht nach|meiner Auffassung nach|meines Erachtens|in meinen Augen|wenn du mich fragst|wenn Sie mich fragen|so wie ich das sehe|wie ich das sehe|ich finde, dass|ich denke, dass|ich glaube, dass|ich meine, dass|ich neige zu der Ansicht, dass|ich neige dazu zu denken, dass|ich neige dazu zu glauben, dass|ich bin geneigt zu glauben, dass|ich bin geneigt zu denken, dass|ich bin geneigt zu sagen, dass|ich würde sagen, dass|ich behaupte, dass|ich würde behaupten, dass|ich würde argumentieren, dass|ich bin der Meinung, dass|ich bin der Ansicht, dass|ich bin der Auffassung, dass|ich bin überzeugt, dass|ich bin davon überzeugt, dass|ich bin fest davon überzeugt, dass|mir scheint, dass|es scheint mir, dass|ich habe den Eindruck, dass|ich habe das Gefühl, dass|ich vermute, dass|nach meiner Erfahrung|meiner Erfahrung nach|was mich betrifft|man könnte argumentieren, dass',
  },
  {
    id: 'sumup', // zusammenfassen, abwägen, Fazit
    swap: [
      adv('all things considered|on balance|all in all|taking everything into account|taking everything into consideration|taking all things into account|everything considered'),
      adv('in the end|ultimately'),
      adv('at the end of the day|ultimately|when all is said and done|in the final analysis|when it comes down to it'),
      adv('to sum up|to summarize|in summary|in sum|to recap'),
      adv('in conclusion|to conclude'),
      adv('in short|in brief|in a nutshell|to put it briefly|briefly put'),
      adv('long story short|to make a long story short|to cut a long story short'),
      adv('in essence|essentially'),
    ],
    en: 'overall|on the whole|all told|taking all this into account|basically|the bottom line is|the bottom line is that|the bottom line|the upshot is|the upshot is that|what it boils down to is|it all comes down to|it boils down to|it comes down to|the key takeaway is|the main takeaway is|to wrap up|eventually|finally',
    de: 'alles in allem|alles in allem betrachtet|unterm Strich|unter dem Strich|letzten Endes|letztendlich|letztlich|im Endeffekt|am Ende|schließlich|schlussendlich|insgesamt|insgesamt gesehen|insgesamt betrachtet|wenn man alles bedenkt|wenn man alles berücksichtigt|wenn man alles in Betracht zieht|unter Berücksichtigung aller Faktoren|unter Berücksichtigung aller Umstände|unter Berücksichtigung aller Aspekte|unter Berücksichtigung aller Punkte|unter Berücksichtigung von allem|nach Abwägung aller Punkte|nach Abwägung aller Faktoren|nach Abwägen aller Punkte|zusammenfassend|zusammengefasst|zusammenfassend gesagt|zusammenfassend lässt sich sagen|um es zusammenzufassen|kurz gesagt|kurz zusammengefasst|kurzum|kurz und gut|um es kurz zu machen|lange Rede, kurzer Sinn|abschließend|zum Schluss|im Kern|im Wesentlichen|im Grunde|im Grunde genommen|das Fazit ist|das Fazit lautet|es läuft darauf hinaus, dass',
  },
  {
    id: 'contrast', // Gegensatz, Einschränkung
    swap: [
      adv('having said that|that being said|that said|with that said|with that being said'),
      adv('nevertheless|nonetheless|even so'),
      adv('in contrast|by contrast'),
      adv('in any case|in any event|at any rate|anyway'),
      frame('although|even though'),
      frame('despite|in spite of'),
      frame('regardless of|irrespective of'),
      start('unlike|in contrast to'),
      frame('despite the fact that|in spite of the fact that'),
    ],
    en: 'on the other hand|then again|on the flip side|notwithstanding|however|yet|still|though|whereas|while|conversely|on the contrary|on the one hand|as opposed to|contrary to|be that as it may|to be fair|admittedly|granted|for all that|much as|even if|at the same time|by comparison',
    de: 'allerdings|trotzdem|dennoch|nichtsdestotrotz|nichtsdestoweniger|jedoch|gleichwohl|andererseits|auf der anderen Seite|einerseits|dagegen|hingegen|im Gegensatz dazu|im Gegensatz zu|im Vergleich dazu|umgekehrt|im Gegenteil|entgegen|obwohl|obgleich|auch wenn|selbst wenn|wohingegen|trotz|trotz der Tatsache, dass|ungeachtet|unabhängig von|wie dem auch sei|jedenfalls|zugegeben|zugegebenermaßen|zwar|fairerweise|aber dennoch|das gesagt|davon abgesehen',
  },
  {
    id: 'exception', // Ausnahme
    swap: [adv('apart from that|aside from that|other than that'), frame('except for|with the exception of'), frame('apart from|aside from')],
    en: 'excluding|save for|other than',
    de: 'abgesehen davon|abgesehen von|außer|bis auf|mit Ausnahme von|ausgenommen|ansonsten',
  },
  {
    id: 'hedge', // vorsichtig sagen, einschränken
    swap: [
      frame('to some extent|to a certain extent|to some degree|to a certain degree|to an extent'),
      clause('it would appear that|it appears that|it would seem that|it seems that'),
      clause("that doesn't necessarily mean that|it doesn't necessarily mean that|this doesn't necessarily mean that"),
      clause("that's not to say that|that isn't to say that|this is not to say that"),
    ],
    en: "doesn't necessarily mean|doesn't necessarily mean that|does not necessarily mean|not necessarily|it doesn't follow that|it looks as if|it looks like|it looks as though|up to a point|in part|partly|kind of|sort of|somewhat",
    de: 'bis zu einem gewissen Grad|in gewissem Maße|gewissermaßen|in gewisser Weise|teilweise|zum Teil|nur bedingt|nur teilweise|nicht unbedingt|nicht zwangsläufig|nicht notwendigerweise|bedeutet nicht unbedingt|heißt nicht unbedingt|das bedeutet nicht unbedingt|das heißt nicht unbedingt|das heißt nicht, dass|das soll nicht heißen, dass|es hat den Anschein, dass|es scheint, dass|es scheint, als ob|es sieht so aus, als ob|einigermaßen',
  },
  {
    id: 'knowledge', // soweit ich weiß
    swap: [adv('as far as I know|to my knowledge|to the best of my knowledge'), adv('from what I gather|from what I understand|as I understand it'), adv('as far as I can tell|from what I can tell|as far as I can see'), adv("if I'm not mistaken|unless I'm mistaken")],
    en: "from what I've heard|I understand that|I was under the impression that|correct me if I'm wrong|off the top of my head|not that I know of",
    de: 'soweit ich weiß|meines Wissens|meines Wissens nach|nach meinem Kenntnisstand|soweit ich es mitbekommen habe|soweit ich verstanden habe|soweit ich das verstehe|soweit ich das beurteilen kann|soweit ich sehen kann|wenn ich mich nicht irre|wenn ich mich nicht täusche|korrigieren Sie mich, wenn ich falsch liege|aus dem Stegreif',
  },
  {
    id: 'likely', // Wahrscheinlichkeit
    swap: [adv('in all likelihood|in all probability|most likely|most probably'), clause("chances are that|there's a good chance that|there is a good chance that|it's likely that|it is likely that")],
    en: 'probably|presumably|supposedly|there is every chance that|be likely to|be bound to',
    de: 'aller Wahrscheinlichkeit nach|höchstwahrscheinlich|wahrscheinlich|sehr wahrscheinlich|vermutlich|voraussichtlich|mutmaßlich|gut möglich, dass|es ist wahrscheinlich, dass|die Chancen stehen gut, dass',
  },
  {
    id: 'general', // verallgemeinern
    swap: [adv('by and large|on the whole|for the most part'), adv('broadly speaking|generally speaking'), adv('as a rule|as a general rule'), adv('in general|generally|generally speaking'), adv('more often than not|in most cases')],
    en: 'roughly speaking|in general terms|most of the time|largely|mostly|mainly|primarily|predominantly|typically|usually|commonly|tend to',
    de: 'im Großen und Ganzen|größtenteils|zum größten Teil|überwiegend|hauptsächlich|vorwiegend|grob gesagt|allgemein gesagt|im Allgemeinen|generell|in der Regel|normalerweise|üblicherweise|gewöhnlich|meistens|meist|in den meisten Fällen|typischerweise',
  },
  {
    id: 'reason', // Begründung
    swap: [
      frame('because of|due to|owing to|on account of'),
      frame('in light of|in view of'),
      frame('given that|considering that|seeing that'),
      frame("that's largely because|that's mainly because|that's mostly because|that's primarily because|that is largely because|that is mainly because|this is largely because|this is mainly because|this is mostly because"),
      frame("what makes me say that is|the reason I say that is|the reason I say this is"),
      clause('the main reason is that|the primary reason is that|the key reason is that'),
      frame("that's why|this is why|that is why"),
    ],
    en: "because|since|as|thanks to|given|considering|as a result of|on the grounds that|for the simple reason that|by virtue of|one reason is that|the reason is that|the reason why|the reason being|that's because|I say that because|which is why|it stems from|it comes down to the fact that|it has to do with|it's down to",
    de: 'weil|da|denn|wegen|aufgrund|auf Grund|aufgrund von|infolge|infolge von|dank|angesichts|im Hinblick auf|in Anbetracht|da ja|angesichts der Tatsache, dass|in Anbetracht der Tatsache, dass|mit der Begründung, dass|der Grund ist, dass|der Hauptgrund ist, dass|das liegt daran, dass|das liegt größtenteils daran, dass|das liegt hauptsächlich daran, dass|das liegt vor allem daran, dass|ich sage das, weil|das sage ich, weil|deshalb sage ich das|das ist der Grund, warum|darum',
  },
  {
    id: 'result', // Folge
    swap: [adv('as a result|as a consequence|consequently|therefore'), adv('consequently|therefore|thus'), adv('therefore|for this reason|for that reason')],
    en: 'hence|accordingly|so|in turn|this means that|which means that|this leads to|resulting in',
    de: 'infolgedessen|folglich|demzufolge|als Folge|als Ergebnis|daher|deshalb|deswegen|somit|aus diesem Grund|dementsprechend|das heißt, dass|das bedeutet, dass',
  },
  {
    id: 'addition', // Ergänzung
    swap: [adv('in addition|additionally|furthermore|moreover|in addition to that'), adv("on top of that|what's more|in addition to that")],
    en: 'also|besides|besides that|beyond that|in addition to|as well|as well as|along with|not to mention|let alone|not only that|another point is that|coupled with',
    de: 'außerdem|zusätzlich|zusätzlich zu|darüber hinaus|obendrein|zudem|ferner|des Weiteren|überdies|weiterhin|hinzu kommt, dass|dazu kommt, dass|noch dazu|neben|sowie|ganz zu schweigen von|geschweige denn',
  },
  {
    id: 'similar', // Ähnlichkeit
    swap: [adv('similarly|in the same way'), adv('in the same vein|along the same lines')],
    en: 'likewise|by the same token|equally|just as|in a similar way',
    de: 'ebenso|gleichermaßen|genauso|ähnlich|in ähnlicher Weise|auf dieselbe Weise|auf die gleiche Weise|im selben Sinne|in diesem Sinne|aus demselben Grund|gleichfalls',
  },
  {
    id: 'order', // Reihenfolge
    swap: [adv('to begin with|to start with|for starters'), adv('to begin with|to start with|first of all|first off|firstly'), adv('finally|lastly|last but not least'), adv('afterward|afterwards|after that')],
    en: 'first|second|secondly|third|next|then|initially|at first|subsequently|to kick things off|prior to|beforehand|followed by',
    de: 'zunächst|zunächst einmal|zuerst|als Erstes|erstens|zweitens|drittens|anfangs|am Anfang|zu Beginn|als Nächstes|danach|anschließend|im Anschluss|daraufhin|nachfolgend|zuletzt|zu guter Letzt|als Letztes|nicht zuletzt',
  },
  {
    id: 'priority', // am wichtigsten, betonen
    swap: [adv('above all|most importantly|above all else'), clause("I'd like to stress that|I'd like to emphasize that|I want to stress that|I want to emphasize that|I'd like to underline that|I'd like to underscore that"), clause("I'd like to point out that|I'd like to highlight that|I would like to point out that|let me point out that")],
    en: "first and foremost|most of all|in particular|particularly|especially|notably|specifically|more importantly|the point is that|the key point is that|what matters is that|what matters most is|the main thing is|I would like to point out|it's crucial that|it's important to note that",
    de: 'vor allem|vor allen Dingen|in erster Linie|in allererster Linie|insbesondere|besonders|am wichtigsten|das Wichtigste ist|allem voran|ich möchte betonen, dass|ich möchte hervorheben, dass|ich möchte unterstreichen, dass|ich möchte darauf hinweisen, dass|ich möchte darauf hinweisen|entscheidend ist, dass|der Punkt ist, dass|namentlich',
  },
  {
    id: 'weigh', // bedenken, erwähnenswert
    swap: [
      clause("it's worth noting that|it is worth noting that|it's worth mentioning that|it is worth mentioning that|it's worth pointing out that|it should be noted that|it bears mentioning that"),
      frame('keep in mind|bear in mind'),
      frame('take into account|take into consideration'),
      frame('worth considering|worth thinking about'),
    ],
    en: 'worth noting|worth mentioning|worth pointing out|worth bearing in mind|worth keeping in mind|worth a look|worth looking into|worth exploring|factor in|allow for|with that in mind|consider|weigh up|think through|mull over',
    de: 'bedenkenswert|erwähnenswert|überlegenswert|sollte man berücksichtigen|sollte man bedenken|sollte man in Betracht ziehen|es lohnt sich, darüber nachzudenken|eine Überlegung wert|es ist erwähnenswert, dass|es ist anzumerken, dass|es sei darauf hingewiesen, dass|in Betracht ziehen|in Erwägung ziehen|einkalkulieren|einplanen|bedenken|beachten|im Hinterkopf behalten|vor diesem Hintergrund|abwägen',
  },
  {
    id: 'example', // Beispiel
    swap: [adv('for example|for instance'), adv('to give you an example|to give an example|by way of example|as an example|to illustrate')],
    en: 'such as|like|say|a case in point|a good example is|a good example of this is|let me give you an example|take the example of|to name just a few|including',
    de: 'zum Beispiel|beispielsweise|wie zum Beispiel|wie etwa|um ein Beispiel zu nennen|um ein Beispiel zu geben|als Beispiel|ein gutes Beispiel dafür|ein typisches Beispiel|um nur einige zu nennen',
  },
  {
    id: 'agree', // Zustimmung
    swap: [
      frame('I completely agree|I totally agree|I fully agree|I wholeheartedly agree'),
      adv("that's a good point|that's a valid point|that's a fair point|good point|fair point"),
      adv("you have a point|you've got a point|you have a point there|you've got a point there"),
      frame("that's a good point|that's a valid point|that's a fair point"),
      frame("you have a point|you've got a point"),
      adv("I'm all for it|I'm in favor of that"),
    ],
    en: "I couldn't agree more|I'm on board with that|absolutely|exactly|precisely|definitely|that's exactly right|you're absolutely right|you're right|I'm with you on that|I agree with you|I agree|agreed|that makes sense|that's understandable|fair enough|that's true",
    de: 'ich stimme völlig zu|ich stimme voll zu|ich stimme vollkommen zu|ich stimme dir zu|ich stimme Ihnen zu|ich bin ganz deiner Meinung|ich bin ganz Ihrer Meinung|da bin ich ganz deiner Meinung|da bin ich ganz Ihrer Meinung|das sehe ich genauso|das sehe ich auch so|ganz genau|guter Punkt|das ist ein guter Punkt|das ist ein berechtigter Einwand|da ist was dran|da hast du recht|da haben Sie recht|das leuchtet ein|das ergibt Sinn|das ist nachvollziehbar|einverstanden|ich bin dafür|na gut',
  },
  {
    id: 'disagree', // Ablehnung, Einwand
    swap: [
      adv('I beg to differ|I respectfully disagree|I have to disagree|I would have to disagree'),
      frame('I respectfully disagree|I have to disagree|I would have to disagree'),
      frame("I'm afraid I disagree|I'm afraid I can't agree|I'm afraid I don't agree|I'm afraid I have to disagree"),
      adv("that's not quite how I see it|that's not exactly how I see it|I see it differently|I see things differently"),
      adv("I'm not so sure about that|I'm not sure about that|I'm not too sure about that"),
      frame("I don't entirely agree|I don't fully agree|I don't quite agree|I don't completely agree"),
    ],
    en: "I disagree|I'm not convinced|I'm not sure I agree|I wouldn't go that far|let me push back on that|I'd like to push back on that|push back on|with all due respect|I'm against it|I doubt that|that's out of the question|I have my doubts about that|I have some reservations about|that's not the case",
    de: 'ich sehe das anders|das sehe ich anders|so sehe ich das nicht|so sehe ich das nicht ganz|da muss ich widersprechen|da muss ich kurz widersprechen|ich muss widersprechen|ich bin anderer Meinung|da bin ich anderer Meinung|ich stimme nicht zu|ich stimme nicht ganz zu|ich stimme dem nicht ganz zu|ich kann Ihnen leider nicht zustimmen|leider kann ich nicht zustimmen|so weit würde ich nicht gehen|ich bin mir da nicht so sicher|da bin ich mir nicht so sicher|ich bin nicht überzeugt|bei allem Respekt|bei allem gebotenen Respekt|ich bin dagegen|das bezweifle ich|ich bezweifle, dass|das kommt nicht infrage|das kommt nicht in Frage',
  },
  {
    id: 'acknowledge', // Verständnis zeigen
    swap: [adv("I see where you're coming from|I get where you're coming from|I understand where you're coming from|I see your point|I take your point|I get your point"), frame('I understand your concern|I hear your concern')],
    en: "point taken|I hear what you're saying|I hear you|I share your concern|I understand your hesitation|I can see why|I can relate to that|that's a fair concern|that's a valid concern|I appreciate that|I appreciate your concern|let me reassure you|let me assure you",
    de: 'ich verstehe deinen Standpunkt|ich verstehe Ihren Standpunkt|ich verstehe, was du meinst|ich verstehe, was Sie meinen|ich verstehe, was Sie sagen|ich verstehe, worauf du hinauswillst|ich verstehe Ihr Zögern|ich verstehe Ihre Bedenken|ich kann das nachvollziehen|das kann ich nachvollziehen|das ist eine berechtigte Sorge|lassen Sie mich Sie beruhigen',
  },
  {
    id: 'clarify', // anders sagen, klarstellen
    swap: [
      adv('in other words|to put it another way|put another way|to put it differently|put differently'),
      adv('that is|that is to say'),
      adv('to be precise|to be exact|to be more precise|more precisely'),
      adv('to be specific|to be more specific|more specifically'),
      clause('what I mean is that|what I mean by that is that'),
    ],
    en: "let me clarify|let me rephrase that|let me put it this way|let me put it another way|just to clarify|just to be clear|to be clear|what I'm trying to say is|what I'm saying is|meaning that|namely|simply put|to put it simply",
    de: 'mit anderen Worten|anders gesagt|anders ausgedrückt|anders formuliert|das heißt|genauer gesagt|um genau zu sein|um genauer zu sein|präziser gesagt|was ich meine, ist|ich meine damit, dass|was ich damit sagen will, ist|lassen Sie mich klarstellen|lass mich das klarstellen|lassen Sie es mich so sagen|um es klarzustellen|nur zur Klarstellung|einfach gesagt|einfach ausgedrückt',
  },
  {
    id: 'honest', // ehrlich gesagt
    swap: [adv('to be honest|to be perfectly honest|to be quite honest|honestly|in all honesty|to tell you the truth'), adv('frankly|quite frankly|to be frank')],
    en: 'candidly|to put it bluntly|frankly speaking|truth be told|let me be frank|if I may',
    de: 'um ehrlich zu sein|ehrlich gesagt|offen gesagt|offen gestanden|ganz ehrlich|um ganz ehrlich zu sein|ehrlicherweise|um die Wahrheit zu sagen',
  },
  {
    id: 'fact', // tatsächlich
    swap: [adv('in fact|as a matter of fact|in actual fact'), clause('the fact of the matter is that|the fact is that|the truth is that|the reality is that')],
    en: 'actually|indeed|in reality|the truth is|the fact is|in effect',
    de: 'tatsächlich|in der Tat|in Wirklichkeit|eigentlich|Tatsache ist, dass|die Wahrheit ist, dass|faktisch',
  },
  {
    id: 'regarding', // Bezug
    swap: [frame('with regard to|with respect to|regarding|concerning|in regard to')],
    en: 'when it comes to|as regards|as for|in terms of|in relation to|as to|on the subject of|speaking of|relating to|pertaining to|with reference to',
    de: 'bezüglich|hinsichtlich|in Bezug auf|mit Bezug auf|betreffend|im Hinblick auf|was das betrifft|was das angeht|wenn es um geht|wenn es darum geht|was betrifft|was angeht',
  },
  {
    id: 'condition', // Bedingung
    swap: [frame('provided that|providing that|on condition that|on the condition that'), start('as long as|so long as'), frame('in the event of|in case of'), frame('in the event that|if')],
    en: 'unless|assuming that|assuming|in case|otherwise|or else|subject to|depending on|only if|even if|contingent on|if need be|if necessary',
    de: 'vorausgesetzt, dass|vorausgesetzt|sofern|solange|unter der Bedingung, dass|unter der Voraussetzung, dass|falls|für den Fall, dass|im Falle von|im Fall von|im Falle|es sei denn|außer wenn|andernfalls|sonst|angenommen|angenommen, dass|abhängig von|je nach|vorbehaltlich',
  },
  {
    id: 'purpose', // Zweck
    swap: [frame('in order to|so as to')],
    en: 'so that|in order that|with a view to|for the purpose of|with the aim of|with the intention of|aimed at',
    de: 'um zu|sodass|zwecks|zum Zweck|mit dem Ziel|in der Absicht|darauf abzielen',
  },
  {
    id: 'instead', // stattdessen
    swap: [frame('in place of|in lieu of')],
    en: 'instead of|rather than|instead|alternatively|or rather|as an alternative|as an alternative to',
    de: 'statt|anstatt|anstelle von|anstelle|stattdessen|alternativ|als Alternative|lieber als|vielmehr',
  },
  {
    id: 'now', // derzeit
    swap: [adv('at the moment|currently|right now|at present'), adv('at this point|at this stage|at this point in time'), adv('as things stand|as things stand now')],
    en: 'presently|as it stands|as of now|as of today|these days|nowadays',
    de: 'derzeit|zurzeit|zur Zeit|momentan|im Moment|gegenwärtig|im Augenblick|zum jetzigen Zeitpunkt|zu diesem Zeitpunkt|so wie es derzeit aussieht|so wie es aussieht|nach jetzigem Stand|heutzutage',
  },
  {
    id: 'sofar', // bisher
    swap: [frame('so far|thus far|up to now|to date')],
    en: 'as yet|until now|up until now|hitherto',
    de: 'bisher|bislang|bis jetzt|bis heute|bis dato|bis zum heutigen Tag',
  },
  {
    id: 'meantime', // inzwischen, vorerst
    swap: [adv('in the meantime|meanwhile'), adv('in the meantime|in the interim'), frame('for the time being|for now')],
    en: 'for the moment|in the interim period',
    de: 'in der Zwischenzeit|inzwischen|mittlerweile|währenddessen|unterdessen|vorerst|fürs Erste|bis auf Weiteres|einstweilen',
  },
  {
    id: 'future', // künftig
    swap: [frame('going forward|moving forward'), frame('from now on|from here on out|from this point on'), frame('in the long run|in the long term|over the long term|over the long haul')],
    en: 'in the future|down the road|down the line|sooner or later|in the short term|in the near future|before long|shortly|soon',
    de: 'künftig|in Zukunft|zukünftig|von nun an|ab jetzt|ab sofort|von jetzt an|auf lange Sicht|langfristig|auf Dauer|früher oder später|über kurz oder lang|in naher Zukunft|bald|demnächst|in Kürze',
  },
  {
    id: 'approx', // ungefähr
    swap: [frame('approximately|roughly|around|about')],
    en: 'or so|give or take|in the region of|somewhere around|somewhere between|a ballpark figure|ballpark figure|at a rough estimate',
    de: 'ungefähr|circa|zirka|schätzungsweise|grob geschätzt|mehr oder weniger|in etwa|etwa|grobe Schätzung',
  },
  {
    id: 'suggest', // vorschlagen
    swap: [frame('we might want to|we may want to'), frame('you might want to|you may want to'), clause("I'd suggest that|I would suggest that|I suggest that|I propose that|I'd propose that")],
    en: "how about|what about|what if we|have you considered|have you thought about|why don't we|why don't you|I'd recommend that|I would recommend|I'd suggest|I suggest|I propose|it might be worth|it may be worth|we could always|perhaps we should|maybe we should|let's|would you be open to|may I suggest",
    de: 'wie wäre es mit|wie wäre es, wenn|ich schlage vor|ich schlage vor, dass|ich würde vorschlagen|ich würde vorschlagen, dass|ich würde empfehlen|ich empfehle|warum nicht|vielleicht sollten wir|wir sollten vielleicht|du solltest vielleicht|Sie sollten vielleicht|es könnte sich lohnen|darf ich vorschlagen',
  },
  {
    id: 'askmore', // nachfragen, zurückfragen
    swap: [
      adv('could you elaborate on that|could you expand on that|can you elaborate on that|could you go into more detail|could you go into more detail on that'),
      adv("if I understand you correctly|if I understood you correctly|if I've understood you correctly|if I heard you correctly"),
      adv('what makes you say that|why do you say that|what makes you think that|why do you think that'),
      frame('could you elaborate on that|could you expand on that|can you elaborate on that'),
      clause("what I'm hearing is that|so what you're saying is that|what you're saying is that"),
    ],
    en: "could you clarify that|could you tell me more about that|could you walk me through|how do you mean|what do you mean by|how come|how so|could you repeat that|I didn't quite catch that|sorry, I missed that|just so I understand|are you saying that",
    de: 'könnten Sie das näher erläutern|könnten Sie das genauer erklären|könnten Sie das ausführen|könntest du das genauer erklären|können Sie das näher erläutern|wenn ich Sie richtig verstehe|wenn ich dich richtig verstehe|wenn ich Sie richtig verstanden habe|wie kommen Sie darauf|wie kommst du darauf|warum sagst du das|was meinen Sie mit|was ich höre, ist|Sie sagen also, dass|du sagst also, dass|das habe ich nicht ganz verstanden|wieso|inwiefern',
  },
  {
    id: 'aside', // nebenbei
    swap: [adv('by the way|incidentally'), adv('on a different note|on another note')],
    en: 'speaking of which|on a related note|that reminds me|before I forget|while we are at it',
    de: 'übrigens|nebenbei bemerkt|nebenbei gesagt|apropos|wo wir gerade dabei sind|da fällt mir ein|ein anderes Thema|bevor ich es vergesse',
  },
  {
    id: 'moveon', // weiter zu
    swap: [frame("let's move on to|let's turn to|let's go on to")],
    en: 'moving on to|turning to|move on to',
    de: 'kommen wir zu|kommen wir nun zu|lassen Sie uns zu kommen|lassen Sie uns weitermachen mit',
  },
  {
    id: 'backto', // zurück zu
    swap: [frame("let's circle back to|let us circle back to|let's come back to"), frame("let's get back to|let's go back to"), start('coming back to|going back to|getting back to')],
    en: 'circle back|circle back to|circle back on|revisit|to get back on track|let me take a step back',
    de: 'um darauf zurückzukommen|darauf zurückkommen|darauf kommen wir später zurück|später darauf zurückkommen|lassen Sie uns zurückkommen auf',
  },
  {
    id: 'park', // zurückstellen
    swap: [frame("let's put that on hold|let's park that|let's put that aside")],
    en: 'put on hold|put on the back burner|on the back burner|shelve',
    de: 'lassen Sie uns das zurückstellen|zurückstellen|zurückgestellt|vertagen',
  },
  {
    id: 'attach', // E-Mail: Anhang
    swap: [start("please find attached|attached please find|I've attached|I have attached|attached you'll find|attached you will find")],
    de: 'anbei|im Anhang|anbei finden Sie|im Anhang finden Sie',
  },
  {
    id: 'closing', // E-Mail: Schlussformel
    swap: [start('I look forward to hearing from you|looking forward to hearing from you'), start('I look forward to your reply|I look forward to your response|looking forward to your reply')],
    de: 'ich freue mich auf Ihre Antwort|ich freue mich auf Ihre Rückmeldung|ich freue mich, von Ihnen zu hören|ich freue mich darauf, von Ihnen zu hören',
  },
  {
    id: 'contact', // E-Mail: bei Fragen melden
    swap: [start("please don't hesitate to contact me|please do not hesitate to contact me|please don't hesitate to reach out|feel free to contact me|please feel free to contact me|feel free to reach out|please feel free to reach out")],
    en: 'let me know if you have any questions|please let me know if you have any questions|should you have any questions',
    de: 'zögern Sie nicht, mich zu kontaktieren|melden Sie sich gerne|melden Sie sich gern|bei Fragen melden Sie sich gerne',
  },
  {
    id: 'sorry', // Entschuldigung
    swap: [start('I apologize for|I am sorry for|my apologies for|sorry for|apologies for')],
    en: 'please accept my apologies|I do apologize',
    de: 'ich entschuldige mich für|entschuldigen Sie|ich bitte um Entschuldigung|Entschuldigung für',
  },
  {
    id: 'thanks', // Dank
    swap: [frame('thank you for getting back to me|thanks for getting back to me'), frame('thank you for your reply|thanks for your reply|thank you for your response|thanks for your response')],
    en: 'thank you for reaching out|thanks in advance|much appreciated|I really appreciate it',
    de: 'danke für die Rückmeldung|vielen Dank für Ihre Rückmeldung|danke für Ihre Antwort|vielen Dank im Voraus',
  },
  {
    id: 'asap', // so bald wie möglich
    en: 'at your earliest convenience|as soon as possible|as soon as you can|as quickly as possible',
    de: 'so bald wie möglich|sobald wie möglich|so schnell wie möglich|sobald es Ihnen passt',
  },
  {
    id: 'request', // höfliche Bitte
    en: "I would appreciate it if|I'd appreciate it if|I'd be grateful if|could you please|would you mind|I was wondering if|would it be possible to|would you be able to",
    de: 'ich wäre Ihnen dankbar, wenn|ich wäre dankbar, wenn|ich würde mich freuen, wenn|könnten Sie bitte|würde es Ihnen etwas ausmachen|ich wollte fragen, ob|wäre es möglich',
  },
  {
    id: 'concede', // Entgegenkommen
    swap: [frame("we'd be willing to|we'd be prepared to")],
    en: "we'd be open to",
    de: 'wir wären bereit|wir wären offen für',
  },
  {
    id: 'asagreed', // Bezug auf Früheres
    en: 'as discussed|as agreed|as promised|per our conversation|as mentioned|as per our call',
    de: 'wie besprochen|wie vereinbart|wie versprochen|wie erwähnt',
  },
  {
    id: 'followup', // erinnern, nachfassen
    en: "just a quick reminder|just a friendly reminder|I'm following up on|I'm reaching out to|I'm writing to|follow up on",
    de: 'nur zur Erinnerung|kurze Erinnerung|nachfassen|nachhaken',
  },
];
