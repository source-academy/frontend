import { useMutation, useQueryClient } from '@tanstack/react-query';
import { showChangeError } from 'src/commons/api/showApiError';
import { usePermissions } from 'src/commons/hooks/usePermissions';
import { useSession } from 'src/commons/hooks/useSession';
import { BRIEF_NOTIFICATION_TIMEOUT_MS } from 'src/commons/utils/notifications/notificationConstants';
import {
  showSuccessMessage,
  showWarningMessage,
} from 'src/commons/utils/notifications/NotificationsHelper';

import { type Grade, saveGrade } from '../gradingApi';
import type { GradingQuery } from '../GradingTypes';
import { gradingQueries } from '../queries';

type Options = { onSuccess?: () => void; onError?: () => void };

export function useSaveGrade(submissionId: number) {
  const queryClient = useQueryClient();
  const { courseId } = useSession();
  const { canGrade } = usePermissions();

  const { mutate } = useMutation({
    mutationFn: async (grade: Grade) => saveGrade(submissionId, grade, courseId),
    onSuccess: async (_, { questionId, xpAdjustment = 0, comments }) => {
      showSuccessMessage('Submitted!', BRIEF_NOTIFICATION_TIMEOUT_MS);
      const { queryKey } = gradingQueries.submission(courseId, submissionId);
      // An answer from before the grade was saved must not undo what follows
      await queryClient.cancelQueries({ queryKey });
      const gradedAt = new Date().toISOString();
      queryClient.setQueryData<GradingQuery>(
        queryKey,
        grading =>
          grading && {
            ...grading,
            answers: grading.answers.map(answer =>
              answer.question.id === questionId
                ? { ...answer, grade: { xp: answer.grade.xp, xpAdjustment, comments, gradedAt } }
                : answer,
            ),
          },
      );
    },
    onError: showChangeError,
  });

  return (grade: Grade, options?: Options) => {
    if (canGrade) {
      mutate(grade, options);
    } else {
      showWarningMessage('Only staff can submit answers.');
      options?.onError?.();
    }
  };
}
