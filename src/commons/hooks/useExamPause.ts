import { useCallback, useEffect, useState } from 'react';

import SessionActions from '../application/actions/SessionActions';
import { useAppDispatch } from './useAppDispatch';
import { useSession } from './useSession';

const PAUSE_RETRY_DELAY_MS = 3_000;

export function useExamPause() {
  const dispatch = useAppDispatch();
  const { userId, courseId, isExamStudent, isExamPaused } = useSession();
  const scope = `${userId}/${courseId}`;
  const [pending, setPending] = useState<string | null>(null);
  const awaitingPause = pending === scope && isExamStudent && !isExamPaused;
  if (pending && !awaitingPause) {
    setPending(null);
  }

  const reportDetection = useCallback(() => setPending(scope), [scope]);

  useEffect(() => {
    if (!awaitingPause) {
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const pause = () => {
      dispatch(
        SessionActions.pauseUser(() => {
          if (!cancelled) {
            timer = setTimeout(pause, PAUSE_RETRY_DELAY_MS);
          }
        }),
      );
    };

    pause();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [awaitingPause, dispatch, scope]);

  return { awaitingPause, reportDetection };
}
