import { z } from 'zod';
import { apiClient, coursePath } from 'src/commons/api/apiClient';
import type { AssessmentOverview } from 'src/commons/assessment/AssessmentTypes';

import type { AchievementItem, GoalDefinition, GoalProgress } from './AchievementTypes';
import { achievementSchema, goalSchema } from './schemas';
import { backendifyAchievementItem, backendifyGoalDefinition } from './utils/AchievementBackender';

export const getAchievements = async () =>
  apiClient.getValidated(coursePath('achievements'), z.array(achievementSchema));

export const getGoals = async (studentCourseRegId: number) =>
  apiClient.getValidated(
    coursePath(`admin/users/${studentCourseRegId}/goals`),
    z.array(goalSchema),
  );

export const getOwnGoals = async () =>
  apiClient.getValidated(coursePath('self/goals'), z.array(goalSchema));

export async function getUserAssessmentOverviews(courseRegId: number) {
  const overviews = await apiClient.get<any[]>(
    coursePath(`admin/users/${courseRegId}/assessments`),
  );
  return overviews.map(({ gradedCount, questionCount, ...rest }) => rest as AssessmentOverview);
}

export const bulkUpdateAchievements = async (achievements: AchievementItem[]) =>
  apiClient.putForStatus(coursePath('admin/achievements'), {
    achievements: achievements.map(backendifyAchievementItem),
  });

export const bulkUpdateGoals = async (goals: GoalDefinition[]) =>
  apiClient.putForStatus(coursePath('admin/goals'), {
    goals: goals.map(backendifyGoalDefinition),
  });

export const updateOwnGoalProgress = async (progress: GoalProgress) =>
  apiClient.postForStatus(coursePath(`self/goals/${progress.uuid}/progress`), { progress });

export const updateGoalProgress = async (studentCourseRegId: number, progress: GoalProgress) =>
  apiClient.postForStatus(
    coursePath(`admin/users/${studentCourseRegId}/goals/${progress.uuid}/progress`),
    { progress },
  );

export const removeAchievement = async (uuid: string) =>
  apiClient.delete(coursePath(`admin/achievements/${uuid}`), { uuid });

export const removeGoal = async (uuid: string) =>
  apiClient.delete(coursePath(`admin/goals/${uuid}`), { uuid });
