import { apiClient, coursePath } from 'src/commons/api/apiClient';
import type { AssessmentOverview } from 'src/commons/assessment/AssessmentTypes';

import type {
  AchievementGoal,
  AchievementItem,
  AchievementUser,
  GoalDefinition,
  GoalProgress,
} from './AchievementTypes';
import {
  backendifyAchievementItem,
  backendifyGoalDefinition,
  frontendifyAchievementGoal,
  frontendifyAchievementItem,
} from './utils/AchievementBackender';

export async function getAchievements(): Promise<AchievementItem[]> {
  const achievements = await apiClient.get<any[]>(coursePath('achievements'));
  return achievements.map(frontendifyAchievementItem);
}

async function getGoalsAt(path: string): Promise<AchievementGoal[]> {
  const goals = await apiClient.get<any[]>(coursePath(path));
  return goals.map(frontendifyAchievementGoal);
}

export const getGoals = async (studentCourseRegId: number) =>
  getGoalsAt(`admin/users/${studentCourseRegId}/goals`);

export const getOwnGoals = async () => getGoalsAt('self/goals');

export async function getAllUsers(): Promise<AchievementUser[]> {
  const users = await apiClient.get<AchievementUser[]>(coursePath('admin/users'));
  return users.map(({ name, courseRegId, group, username }) => ({
    name,
    courseRegId,
    group,
    username,
  }));
}

export async function getUserAssessmentOverviews(courseRegId: number) {
  const overviews = await apiClient.get<any[]>(
    coursePath(`admin/users/${courseRegId}/assessments`),
  );
  return overviews.map(({ gradedCount, questionCount, ...rest }) => rest as AssessmentOverview);
}

// TODO(#4767): confirmation notification
export const bulkUpdateAchievements = async (achievements: AchievementItem[]) =>
  apiClient.putForStatus(coursePath('admin/achievements'), {
    achievements: achievements.map(backendifyAchievementItem),
  });

// TODO(#4767): confirmation notification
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
