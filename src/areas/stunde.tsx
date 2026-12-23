import { lazy, Suspense } from 'react';
import { z } from 'zod';
import { defineArea, type ScreenProps } from '../app/registry';
import { Skeleton } from '../ui/Skeleton';

// Bereich „Stunde“ (Offensive O5): die Stunden-Runde aus Lehrer-Feedback oder Mitschrift. Die Seite dazu (`teacherFeedback`) meldet `wortschatz` an.

declare module '../app/router/types' {
  interface RouteParams {
    /** Runde zu einer Stunde (`teacher/<Monat>`, Eintrag `id`). */
    lessonRound: { id: string };
  }
}

const Round = lazy(() => import('../features/lesson/LessonRoundScreen').then((m) => ({ default: m.LessonRoundScreen })));

function RoundPage({ route }: ScreenProps<'lessonRound'>) {
  return (
    <Suspense fallback={<Skeleton className="mx-auto mt-6 h-64 w-full max-w-3xl" />}>
      <Round key={route.id} id={route.id} />
    </Suspense>
  );
}

export const stunde = defineArea({
  id: 'stunde',
  screens: { lessonRound: { kind: 'exercise', component: RoundPage, title: 'lsRoundTitle', params: z.object({ id: z.string().max(40).regex(/^tf-[a-z0-9]+$/) }) } },
});
