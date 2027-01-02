import { useMutation, useQueryClient } from '@tanstack/react-query';
import { refetchChanged } from 'src/commons/api/refetchChanged';
import { showChangeError } from 'src/commons/api/showApiError';
import { showSuccessMessage } from 'src/commons/utils/notifications/NotificationsHelper';

import type { AchievementItem, GoalDefinition, GoalProgress } from '../AchievementTypes';
import {
  bulkUpdateAchievements,
  bulkUpdateGoals,
  removeAchievement,
  removeGoal,
  updateGoalProgress,
} from '../api';
import { achievementQueries } from '../queries';

type Publication = {
  courseId: number | undefined;
  goals: GoalDefinition[];
  achievements: AchievementItem[];
  deletedGoalUuids: readonly string[];
  deletedAchievementUuids: readonly string[];
};

// TODO(#4767): confirmation notification
export function usePublishAchievements() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (publication: Publication) => {
      // Goals must exist in the backend before achievements can refer to them
      const { courseId } = publication;
      await bulkUpdateGoals(publication.goals, courseId);
      await bulkUpdateAchievements(publication.achievements, courseId);
      await Promise.all([
        ...publication.deletedGoalUuids.map(uuid => removeGoal(uuid, courseId)),
        ...publication.deletedAchievementUuids.map(uuid => removeAchievement(uuid, courseId)),
      ]);
    },
    onSuccess: async () => {
      await refetchChanged(queryClient, achievementQueries.goals._def);
      await refetchChanged(queryClient, achievementQueries.list._def);
    },
    onError: showChangeError,
  }).mutate;
}

export function useUpdateGoalProgress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ courseRegId, progress }: { courseRegId: number; progress: GoalProgress }) =>
      updateGoalProgress(courseRegId, progress),
    onSuccess: () => {
      showSuccessMessage('Goal updated');
      return refetchChanged(queryClient, achievementQueries.goals._def);
    },
    onError: showChangeError,
  }).mutate;
}
