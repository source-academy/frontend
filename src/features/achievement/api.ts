import { apiClient, coursePath } from 'src/commons/api/apiClient';
import type { AssessmentOverview } from 'src/commons/assessment/AssessmentTypes';
import { z } from 'zod';

import type { AchievementItem, GoalDefinition, GoalProgress } from './AchievementTypes';
import { achievementSchema, goalSchema } from './schemas';
import { backendifyAchievementItem, backendifyGoalDefinition } from './utils/AchievementBackender';

export const getAchievements = async (courseId?: number) =>
  apiClient.getValidated(coursePath('achievements', courseId), z.array(achievementSchema));

export const getGoals = async (studentCourseRegId: number) =>
  apiClient.getValidated(
    coursePath(`admin/users/${studentCourseRegId}/goals`),
    z.array(goalSchema),
  );

export const getOwnGoals = async (courseId?: number) =>
  apiClient.getValidated(coursePath('self/goals', courseId), z.array(goalSchema));

export async function getUserAssessmentOverviews(courseRegId: number) {
  const overviews = await apiClient.get<any[]>(
    coursePath(`admin/users/${courseRegId}/assessments`),
  );
  return overviews.map(({ gradedCount, questionCount, ...rest }) => rest as AssessmentOverview);
}

export const bulkUpdateAchievements = async (achievements: AchievementItem[], courseId?: number) =>
  apiClient.putForStatus(coursePath('admin/achievements', courseId), {
    achievements: achievements.map(backendifyAchievementItem),
  });

export const bulkUpdateGoals = async (goals: GoalDefinition[], courseId?: number) =>
  apiClient.putForStatus(coursePath('admin/goals', courseId), {
    goals: goals.map(backendifyGoalDefinition),
  });

export const updateOwnGoalProgress = async (progress: GoalProgress, courseId?: number) =>
  apiClient.postForStatus(coursePath(`self/goals/${progress.uuid}/progress`, courseId), {
    progress,
  });

export const updateGoalProgress = async (studentCourseRegId: number, progress: GoalProgress) =>
  apiClient.postForStatus(
    coursePath(`admin/users/${studentCourseRegId}/goals/${progress.uuid}/progress`),
    { progress },
  );

export const removeAchievement = async (uuid: string, courseId?: number) =>
  apiClient.delete(coursePath(`admin/achievements/${uuid}`, courseId), { uuid });

export const removeGoal = async (uuid: string, courseId?: number) =>
  apiClient.delete(coursePath(`admin/goals/${uuid}`, courseId), { uuid });
