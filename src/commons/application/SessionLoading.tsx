import { Button, NonIdealState, Spinner } from '@blueprintjs/core';

import { useAppDispatch } from '../hooks/useAppDispatch';
import { useSession } from '../hooks/useSession';
import SessionActions from './actions/SessionActions';

function SessionLoading() {
  const dispatch = useAppDispatch();
  const { refreshStatus } = useSession();

  if (refreshStatus === 'failed' || refreshStatus === 'noCourse') {
    return (
      <NonIdealState
        title="Could not verify course access"
        action={
          <Button onClick={() => dispatch(SessionActions.fetchUserAndCourse())}>Retry</Button>
        }
      />
    );
  }
  return <NonIdealState description="Checking course access..." icon={<Spinner />} />;
}

export default SessionLoading;
