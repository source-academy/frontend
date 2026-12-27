import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTokens } from 'src/commons/hooks/useTokens';
import { HTTP_STATUS } from 'src/commons/utils/httpStatus';
import {
  showSuccessMessage,
  showWarningMessage,
} from 'src/commons/utils/notifications/NotificationsHelper';
import { queries } from 'src/queryKeys';

import type { Tokens } from '../../../commons/application/types/SessionTypes';
import {
  publishSubmissionGrading,
  reautogradeSubmission,
  unpublishSubmissionGrading,
  unsubmitSubmission,
} from '../gradingApi';

const BRIEF_NOTIFICATION_TIMEOUT_MS = 2000;

async function notifyResponse(resp: Response | null, successMessage: string) {
  if (resp?.ok) {
    showSuccessMessage(successMessage, BRIEF_NOTIFICATION_TIMEOUT_MS);
    return;
  }
  if (!resp) {
    showWarningMessage("Couldn't reach our servers. Are you online?");
    return;
  }
  const text = await resp.text();
  // A long body means that the backend did not handle the error
  showWarningMessage(
    text.length > 100 ? `Something went wrong (got ${resp.status} response)` : text,
  );
}

function notifyReautogradeResponse(resp: Response | null) {
  if (resp?.ok) {
    showSuccessMessage('Autograde job queued successfully.');
  } else if (resp?.status === HTTP_STATUS.BAD_REQUEST) {
    showWarningMessage('Cannot reautograde non-submitted submission.');
  } else {
    showWarningMessage('Failed to queue autograde job.');
  }
}

function useSubmissionMutation(
  send: (submissionId: number, tokens: Tokens) => Promise<Response | null>,
  notify: (resp: Response | null) => void,
) {
  const queryClient = useQueryClient();
  const tokens = useTokens();

  return useMutation({
    mutationFn: (submissionId: number) => send(submissionId, tokens),
    onSuccess: async resp => {
      notify(resp);
      if (resp?.ok) {
        await queryClient.invalidateQueries({ queryKey: queries.grading.overviews._def });
      }
    },
  });
}

export function useGradingMutations() {
  const reautograde = useSubmissionMutation(reautogradeSubmission, notifyReautogradeResponse);
  const unsubmit = useSubmissionMutation(unsubmitSubmission, resp =>
    notifyResponse(resp, 'Unsubmit successful'),
  );
  const publish = useSubmissionMutation(publishSubmissionGrading, resp =>
    notifyResponse(resp, 'Publish grading successful'),
  );
  const unpublish = useSubmissionMutation(unpublishSubmissionGrading, resp =>
    notifyResponse(resp, 'Unpublish grading successful'),
  );

  return {
    reautograde: reautograde.mutate,
    unsubmit: unsubmit.mutate,
    publish: publish.mutate,
    unpublish: unpublish.mutate,
  };
}
