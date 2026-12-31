import { expect, test, vi } from 'vitest';

import { renderAt } from '../../../../commons/utils/__fixtures__/renderAt';
import LeaderboardActions from '../../../../features/leaderboard/LeaderboardActions';
import { Component as OverallLeaderboard } from './overall';

const { datasource } = vi.hoisted(() => ({ datasource: { current: undefined as any } }));
vi.mock('ag-grid-react', () => ({
  AgGridReact: (props: any) => {
    datasource.current = props.datasource;
    return null;
  },
}));

test('asks for the page of the table that is shown', async () => {
  const { store } = renderAt(<OverallLeaderboard />, {
    state: { session: { courseId: 7 }, leaderboard: { paginatedUserXp: { rows: [] } } },
  });
  await datasource.current.getRows({ startRow: 25, endRow: 50 });

  expect(store.getActions()).toEqual(
    expect.arrayContaining([
      LeaderboardActions.getContests(),
      LeaderboardActions.getOverallLeaderboardXP(1, 25),
      LeaderboardActions.getOverallLeaderboardXP(2, 25),
    ]),
  );
});
