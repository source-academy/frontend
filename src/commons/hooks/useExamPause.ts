import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import SessionActions from '../application/actions/SessionActions';
import { Role } from '../application/ApplicationTypes';
import { useAppDispatch } from './useAppDispatch';
import { useSession } from './useSession';

const pendingKey = 'pending-exam-pause';

export function useExamPause() {
  const dispatch = useAppDispatch();
  const { userId, courseId, role, enableExamMode, isExamPaused } = useSession();
  const scope = `${userId}/${courseId}`;
  const [pending, setPending] = useState(() => sessionStorage.getItem(pendingKey));
  const [sendingScope, setSendingScope] = useState<string | null>(null);
  const inFlight = useRef<{ scope: string } | null>(null);
  const sending = sendingScope === scope;

  // Exam configuration is initially unknown when restoring a logged-in tab.
  const awaitingPause =
    pending === scope && role === Role.Student && enableExamMode !== false && !isExamPaused;
  if (pending && !awaitingPause) {
    setPending(null);
  }
  useEffect(() => {
    // A reload must not silently dismiss or automatically replay an unconfirmed report.
    if (pending) {
      sessionStorage.setItem(pendingKey, pending);
    } else if (sessionStorage.getItem(pendingKey) === scope) {
      sessionStorage.removeItem(pendingKey);
    }
  }, [pending, scope]);

  const pauseState = useRef({ isExamPaused, awaitingPause });
  useLayoutEffect(() => {
    pauseState.current = { isExamPaused, awaitingPause };
  }, [isExamPaused, awaitingPause]);

  const retryPause = useCallback(() => {
    if (pauseState.current.isExamPaused || inFlight.current?.scope === scope) {
      return;
    }
    const request = { scope };
    inFlight.current = request;
    pauseState.current.awaitingPause = true;
    setPending(scope);
    setSendingScope(scope);
    dispatch(
      SessionActions.pauseUser(() => {
        if (inFlight.current === request) {
          inFlight.current = null;
          setSendingScope(null);
        }
      }),
    );
  }, [dispatch, scope]);

  const reportDetection = useCallback(() => {
    if (!pauseState.current.awaitingPause) {
      retryPause();
    }
  }, [retryPause]);

  return { awaitingPause, sending, reportDetection, retryPause };
}
