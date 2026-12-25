import { useContext, useEffect, useState } from 'react';

import SessionActions from '../application/actions/SessionActions';
import { Role } from '../application/ApplicationTypes';
import SessionLoading from '../application/SessionLoading';
import { useAppDispatch } from '../hooks/useAppDispatch';
import { useAppSelector } from '../hooks/useAppSelector';
import { useSession } from '../hooks/useSession';
import { ResumeAfterPauseContext } from '../pauseAcademyOverlay/ResumeAfterPauseContext';
import AssessmentWorkspace, { type AssessmentWorkspaceProps } from './AssessmentWorkspace';

type Props = Omit<AssessmentWorkspaceProps, 'assessmentPassword' | 'restoreDraft'> & {
  needsPassword: boolean;
};

function AssessmentEntry({ needsPassword, ...props }: Props) {
  const dispatch = useAppDispatch();
  const { role, refreshStatus, assessments, isExamPaused } = useSession();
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
  const [entered, setEntered] = useState(restoreDraft);
  const [password, setPassword] = useState<string>();

  useEffect(() => {
    consumePause?.();
    if (entered) {
      return;
    }
    const code = needsPassword ? window.prompt('Please enter password.', '') : '';
    if (needsPassword && !code) {
      window.history.back();
      return;
    }
    // The browser prompt is synchronous and its result is only available after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPassword(code ?? '');
    // The tab may predate exam activation, even for an already unlocked assessment.
    if (role === Role.Student) {
      dispatch(SessionActions.fetchUserAndCourse());
    }
    // Only check on entry, not when navigating between questions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!entered) {
    if (
      password === undefined ||
      (role === Role.Student && refreshStatus !== 'ready') ||
      isExamPaused
    ) {
      return <SessionLoading />;
    }
    setEntered(true);
  }
  return (
    <AssessmentWorkspace
      {...props}
      restoreDraft={restoreDraft}
      assessmentPassword={password || undefined}
    />
  );
}

export default AssessmentEntry;
