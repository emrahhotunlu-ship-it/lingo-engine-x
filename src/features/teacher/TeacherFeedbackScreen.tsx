import { lazy, Suspense } from 'react';
import { Skeleton } from '../../ui/Skeleton';

// Nach der Stunde (28.09.2026 „Lehrer-Feedback einfügen“; seit O5 die Stunden-Seite mit Runde und Auswertung). Nachgeladen, damit die
// Einstiegsdatei klein bleibt.
const LessonPage = lazy(() => import('../lesson/LessonPage').then((m) => ({ default: m.LessonPage })));

export function TeacherFeedbackScreen() {
  return (
    <Suspense fallback={<Skeleton className="mx-auto mt-6 h-64 w-full max-w-2xl" />}>
      <LessonPage />
    </Suspense>
  );
}
