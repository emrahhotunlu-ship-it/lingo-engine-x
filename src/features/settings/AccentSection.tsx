import { useT } from '../../i18n';
import { Segmented } from '../../ui/Segmented';
import { useSettings, type Accent } from '../../app/settings';
import { changeAccent } from '../../app/actions';

/**
 * Akzentfarbe (Relaunch P1 S1-TOK): Flieder (Standard) oder Graphit (ohne Farbe), gespeichert in `app/profile.theme.a` und lokal `lx:accent`.
 * Steht in den Einstellungen als eigene Gruppe „Akzentfarbe“ (SettingsSheet); je Wert ein Farbpunkt (--swatch-*).
 */
export function AccentPicker() {
  const { t } = useT();
  const accent = useSettings((s) => s.accent);
  const accents: ReadonlyArray<{ value: Accent; label: string; dot: string }> = [
    { value: 'lilac', label: t('themeAccentLilac'), dot: '--swatch-lilac' },
    { value: 'graphite', label: t('themeAccentGraphite'), dot: '--swatch-graphite' },
  ];
  return <Segmented label={t('themeAccent')} value={accent} options={accents} testId="set-accent" onChange={(v) => void changeAccent(v)} />;
}
