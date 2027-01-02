import type { QueryClient } from '@tanstack/react-query';

import { ApiError } from '../api/errors';
import { refetchChanged } from '../api/refetchChanged';
import { showChangeError } from '../api/showApiError';
import { HTTP_STATUS } from '../utils/httpStatus';
import { showWarningMessage } from '../utils/notifications/NotificationsHelper';
import { updateVersionName } from './api';
import { versionQueries } from './versionQueries';
import type { CodeVersionMetadata } from './WorkspaceTypes';

type Version = { courseId: number | undefined; questionId: number; versionId: string };

/** Shows the new name at once, and the old one again if the backend refuses it. */
export async function renameVersion(
  queryClient: QueryClient,
  { courseId, questionId, versionId }: Version,
  name: string,
) {
  const { queryKey } = versionQueries.list(courseId, questionId);
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData<CodeVersionMetadata[]>(queryKey, versions =>
    versions?.map(version => (version.id === versionId ? { ...version, name } : version)),
  );
  try {
    await updateVersionName(questionId, versionId, name, courseId);
  } catch (error) {
    // A conflict gets no report of its own, only the warning below
    if (!(error instanceof ApiError && error.status === HTTP_STATUS.CONFLICT)) {
      await showChangeError(error);
    }
    showWarningMessage('Failed to rename version');
    await refetchChanged(queryClient, queryKey);
  }
}
