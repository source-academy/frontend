import { useCallback, useEffect, useState } from 'react';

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
  const [sending, setSending] = useState(false);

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

  const reportDetection = useCallback(() => {
    setPending(scope);
    setSending(true);
    dispatch(SessionActions.pauseUser(() => setSending(false)));
  }, [dispatch, scope]);

  return { awaitingPause, sending, reportDetection };
}
