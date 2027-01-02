import { useMutation, useQueryClient } from '@tanstack/react-query';
import { refetchChanged } from 'src/commons/api/refetchChanged';
import { showChangeError } from 'src/commons/api/showApiError';
import { assessmentQueries } from 'src/commons/assessment/queries';
import Constants from 'src/commons/utils/Constants';
import { BRIEF_NOTIFICATION_TIMEOUT_MS } from 'src/commons/utils/notifications/notificationConstants';
import { showSuccessMessage } from 'src/commons/utils/notifications/NotificationsHelper';

import {
  type AssessmentChanges,
  deleteAssessment,
  publishGradingAll,
  unpublishGradingAll,
  updateAssessment,
  uploadAssessment,
} from '../api';

const ignoreChange = () => {};

/** `done` is what to tell the user, if anything. */
function useGroundControlMutation<Change, Result>(
  send: (change: Change) => Promise<Result>,
  done: (change: Change, result: Result) => string | undefined,
) {
  const queryClient = useQueryClient();
  const { mutate } = useMutation({
    mutationFn: send,
    onSuccess: (result, change) => {
      const message = done(change, result);
      if (message) {
        showSuccessMessage(message, BRIEF_NOTIFICATION_TIMEOUT_MS);
      }
      return refetchChanged(queryClient, assessmentQueries.overviews._def);
    },
    onError: showChangeError,
  });
  return Constants.useBackend ? mutate : ignoreChange;
}

type Update = { id: number; changes: AssessmentChanges };
type Upload = { file: File; forceUpdate: boolean; assessmentConfigId: number };

function updatedMessage({ isPublished, maxTeamSize }: AssessmentChanges) {
  if (isPublished !== undefined) {
    return isPublished ? 'Published successfully!' : 'Unpublished successfully!';
  }
  return maxTeamSize === undefined ? 'Updated successfully!' : 'Team size updated successfully!';
}

const uploadedMessages: Record<string, string> = {
  OK: 'Uploaded successfully!',
  'Force Update OK': 'Assessment force updated successfully!',
};

export const useUpdateAssessment = () =>
  useGroundControlMutation(
    ({ id, changes }: Update) => updateAssessment(id, changes),
    ({ changes }) => updatedMessage(changes),
  );

export const useUploadAssessment = () =>
  useGroundControlMutation(
    ({ file, forceUpdate, assessmentConfigId }: Upload) =>
      uploadAssessment(file, forceUpdate, assessmentConfigId),
    (_, answer) => uploadedMessages[answer],
  );

export const useDeleteAssessment = () =>
  useGroundControlMutation(deleteAssessment, () => 'Deleted successfully!');

export const usePublishGradingAll = () =>
  useGroundControlMutation(
    publishGradingAll,
    () => 'Published all graded submissons successfully!',
  );

export const useUnpublishGradingAll = () =>
  useGroundControlMutation(unpublishGradingAll, () => 'Unpublished all submissons successfully!');
