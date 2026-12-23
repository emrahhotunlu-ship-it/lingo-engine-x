import plainNames from '../../content/grammar/topics-plain.json';
import { topicById } from '../../domain/content';

// Kleine Bausteine der Grammatik-Bildschirme (eigene Datei, damit Pfadliste und Seite sich nicht gegenseitig importieren).

const PLAIN = plainNames as unknown as Readonly<Record<string, readonly [de: string, en: string]>>;

/** Name eines Themas in Alltagssprache (Offensive O4: „Vorher schon passiert: had signed“ statt „Past Perfect“). */
export function topicName(id: string, lang: 'de' | 'en'): string {
  return PLAIN[id]?.[lang === 'en' ? 1 : 0] ?? topicTech(id, lang);
}

/** Fachname eines Themas – höchstens klein dahinter. */
export function topicTech(id: string, lang: 'de' | 'en'): string {
  const tp = topicById(id);
  if (!tp) return id;
  return lang === 'en' ? (tp.name_en ?? tp.name) : tp.name;
}

export function Dots({ n }: { n: number }) {
  return (
    <span className="lx-dots" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="lx-dot" data-on={i < n || undefined} />
      ))}
    </span>
  );
}
