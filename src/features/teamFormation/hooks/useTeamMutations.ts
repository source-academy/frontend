import { useMutation, useQueryClient } from '@tanstack/react-query';
import { refetchChanged } from 'src/commons/api/refetchChanged';
import { showChangeError } from 'src/commons/api/showApiError';
import type { AssessmentOverview } from 'src/commons/assessment/AssessmentTypes';
import { BRIEF_NOTIFICATION_TIMEOUT_MS } from 'src/commons/utils/notifications/notificationConstants';
import { showSuccessMessage } from 'src/commons/utils/notifications/NotificationsHelper';

import { teamQueries } from '../queries';
import type { Student } from '../schemas';
import { createTeams, deleteTeam, updateTeam, uploadTeams } from '../teamApi';
import type { OptionType } from '../TeamFormationForm';

/** The callbacks are those of the mutation, so they run even when the page has been left. */
function useTeamMutation<T>(send: (change: T) => Promise<unknown>, done: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: () => {
      showSuccessMessage(done, BRIEF_NOTIFICATION_TIMEOUT_MS);
      return refetchChanged(queryClient, teamQueries.list._def);
    },
    onError: showChangeError,
  }).mutate;
}

type Creation = { assessment: AssessmentOverview; teams: OptionType[][] };
type Upload = { assessment: AssessmentOverview; file: File; students: Student[] | undefined };

export const useCreateTeams = () =>
  useTeamMutation(
    ({ assessment, teams }: Creation) => createTeams(assessment, teams),
    'Team created successfully',
  );

export const useUploadTeams = () =>
  useTeamMutation(
    ({ assessment, file, students }: Upload) => uploadTeams(assessment, file, students),
    'Team created successfully',
  );

export const useUpdateTeam = () =>
  useTeamMutation(
    ({ teamId, assessment, teams }: Creation & { teamId: number }) =>
      updateTeam(teamId, assessment, teams),
    'Team updated successfully',
  );

export const useDeleteTeam = () => useTeamMutation(deleteTeam, 'Team deleted successfully');
