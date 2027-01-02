import { act } from 'react';
import { dispatch, resetBackend, settle } from 'src/commons/sagas/__fixtures__/fakeBackend';
import { renderWithBackend } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import { actions } from 'src/commons/utils/ActionsHelper';
import { expect, test, vi } from 'vitest';

import { answerAchievements, answerGoals, OWN_GOALS } from '../__fixtures__/achievementBackend';
import { observe } from './__fixtures__/achievementObserver';
import AchievementDashboard from './AchievementDashboard';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});
vi.mock('./AchievementOverview', () => import('./__fixtures__/AchievementOverviewProbe'));
vi.mock('./AchievementView', () => import('src/commons/utils/__fixtures__/EmptyComponent'));

test('a change that does not concern the achievements does not work them out again', async () => {
  resetBackend();
  answerAchievements([]);
  answerGoals(OWN_GOALS, []);
  renderWithBackend(<AchievementDashboard />);
  await act(settle);
  const initial = observe.mock.calls.at(-1)![0];
  const calls = observe.mock.calls.length;
  await act(() => dispatch(actions.setCourseRegistration({ group: 'Other' } as any)));

  expect(observe.mock.calls.length).toBeGreaterThan(calls);
  expect(observe.mock.calls.at(-1)![0]).toBe(initial);
});
