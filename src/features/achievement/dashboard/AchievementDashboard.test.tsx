import { act, render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { createStore } from 'src/commons/application/store';
import { expect, test, vi } from 'vitest';

import AchievementActions from '../AchievementActions';
import { observe } from './__fixtures__/achievementObserver';
import { Component as AchievementDashboard } from './AchievementDashboard';

vi.mock('./AchievementOverview', () => import('./__fixtures__/AchievementOverviewProbe'));
vi.mock('./AchievementView', () => import('src/commons/utils/__fixtures__/EmptyComponent'));

test('unrelated achievement Redux updates preserve the memoized inferencer', () => {
  const store = createStore();
  render(
    <Provider store={store}>
      <MemoryRouter>
        <AchievementDashboard />
      </MemoryRouter>
    </Provider>,
  );
  const initial = observe.mock.calls.at(-1)![0];
  act(() => {
    store.dispatch(AchievementActions.saveUsers([]));
  });
  expect(observe.mock.calls.at(-1)![0]).toBe(initial);
  act(() => {
    store.dispatch(AchievementActions.saveGoals([]));
  });
  expect(observe.mock.calls.at(-1)![0]).not.toBe(initial);
});
