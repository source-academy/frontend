import { answer } from 'src/commons/sagas/__fixtures__/fakeBackend';

import type { AchievementGoal, AchievementItem } from '../AchievementTypes';
import { backendifyAchievementItem } from '../utils/AchievementBackender';

export const ACHIEVEMENTS = 'GET courses/1/achievements';
export const OWN_GOALS = 'GET courses/1/self/goals';

const json = (items: AchievementItem[]) => ({ json: items.map(backendifyAchievementItem) });
const goalJson = (goals: AchievementGoal[]) => ({
  json: goals.map(goal => ({ ...goal, type: goal.meta.type })),
});

/** What the backend answers, as the application would have it; in turn, like `answer`. */
export const answerAchievements = (...answers: AchievementItem[][]) =>
  answer(ACHIEVEMENTS, ...answers.map(json));

export const answerGoals = (request: string, ...answers: AchievementGoal[][]) =>
  answer(request, ...answers.map(goalJson));
