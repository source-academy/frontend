import { useMutation, useQueryClient } from '@tanstack/react-query';
import { showChangeError } from 'src/commons/api/showApiError';
import {
  type AssessmentOverview,
  AssessmentStatuses,
} from 'src/commons/assessment/AssessmentTypes';
import { assessmentQueries } from 'src/commons/assessment/queries';
import { useSession } from 'src/commons/hooks/useSession';
import Constants from 'src/commons/utils/Constants';
import { showSuccessMessage } from 'src/commons/utils/notifications/NotificationsHelper';

import { submitAssessment } from '../api';

const MESSAGE_TIMEOUT_MS = 2000;

/** Finalises the user's submission for an assessment. */
export function useSubmitAssessment() {
  const queryClient = useQueryClient();
  const { courseId } = useSession();
  return useMutation({
    mutationFn: async (assessmentId: number) =>
      Constants.useBackend ? submitAssessment(assessmentId, courseId) : true,
    onSuccess: async (_, assessmentId) => {
      showSuccessMessage('Submitted!', MESSAGE_TIMEOUT_MS);
      const { queryKey } = assessmentQueries.overviews(courseId);
      // An answer from before the submission must not undo what follows
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<AssessmentOverview[]>(queryKey, overviews =>
        overviews?.map(overview =>
          overview.id === assessmentId
            ? { ...overview, status: AssessmentStatuses.submitted }
            : overview,
        ),
      );
    },
    onError: showChangeError,
  }).mutate;
}
