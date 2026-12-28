import { Button, NonIdealState, Spinner } from '@blueprintjs/core';
import { useContext, useEffect, useRef, useState } from 'react';

import SessionActions from '../application/actions/SessionActions';
import { useAppDispatch } from '../hooks/useAppDispatch';
import { useAppSelector } from '../hooks/useAppSelector';
import { useSession } from '../hooks/useSession';
import { ResumeAfterPauseContext } from '../pauseAcademyOverlay/ResumeAfterPauseContext';
import AssessmentWorkspace, { type AssessmentWorkspaceProps } from './AssessmentWorkspace';

export type AssessmentEntryProps = Omit<AssessmentWorkspaceProps, 'restoreDraft'> & {
  needsPassword: boolean;
};

function AssessmentEntry({ needsPassword, ...props }: AssessmentEntryProps) {
  const dispatch = useAppDispatch();
  const { assessments } = useSession();
  const { currentAssessment, currentQuestion } = useAppSelector(
    state => state.workspaces.assessment,
  );
  const consumePause = useContext(ResumeAfterPauseContext);
  const [restoreDraft] = useState(
    !!consumePause &&
      !!assessments[props.assessmentId] &&
      currentAssessment === props.assessmentId &&
      currentQuestion === props.questionId,
  );
  const [status, setStatus] = useState<'loading' | 'failed' | 'ready'>(
    restoreDraft ? 'ready' : 'loading',
  );
  const password = useRef<string | undefined>(undefined);

  useEffect(() => {
    consumePause?.();
    if (status !== 'loading') {
      return;
    }
    if (needsPassword && !password.current) {
      const code = window.prompt('Please enter password.', '');
      if (!code) {
        window.history.back();
        return;
      }
      password.current = code;
    }
    dispatch(
      SessionActions.fetchAssessment(props.assessmentId, password.current, {
        onComplete: success => setStatus(success ? 'ready' : 'failed'),
      }),
    );
    // Only check on entry or retry, not when navigating between questions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  return status === 'ready' ? (
    <AssessmentWorkspace {...props} restoreDraft={restoreDraft} />
  ) : status === 'failed' ? (
    <NonIdealState
      title="Could not verify course access"
      action={<Button onClick={() => setStatus('loading')}>Retry</Button>}
    />
  ) : (
    <NonIdealState description="Checking course access..." icon={<Spinner />} />
  );
}

export default AssessmentEntry;
