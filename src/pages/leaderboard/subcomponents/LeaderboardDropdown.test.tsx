import { screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { renderAt } from '../../../commons/utils/__fixtures__/renderAt';
import LeaderboardDropdown from './LeaderboardDropdown';

test('offers the pages of the leaderboards of the course', () => {
  renderAt(<LeaderboardDropdown />, {
    state: {
      session: { courseId: 7, enableOverallLeaderboard: true, enableContestLeaderboard: true },
      leaderboard: { contests: [{ contest_id: 4, title: 'Runes', published: true }] },
    },
  });
  const values = screen.getAllByRole<HTMLOptionElement>('option').map(option => option.value);
  expect(values).toEqual([
    '/courses/7/leaderboard/overall',
    '/courses/7/leaderboard/contests/4/score',
    '/courses/7/leaderboard/contests/4/popularvote',
  ]);
});
