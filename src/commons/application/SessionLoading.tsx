import { Button, NonIdealState, Spinner } from '@blueprintjs/core';

type Props = { onRetry?: () => void };

function SessionLoading({ onRetry }: Props) {
  if (onRetry) {
    return (
      <NonIdealState
        title="Could not verify course access"
        action={<Button onClick={onRetry}>Retry</Button>}
      />
    );
  }
  return <NonIdealState description="Checking course access..." icon={<Spinner />} />;
}

export default SessionLoading;
