import { expect, test, vi } from 'vitest';

import { observeDatasource } from '../../../../commons/utils/__fixtures__/gridObserver';
import { renderAt } from '../../../../commons/utils/__fixtures__/renderAt';
import LeaderboardActions from '../../../../features/leaderboard/LeaderboardActions';
import { Component as OverallLeaderboard } from './overall';

vi.mock('ag-grid-react', async () => ({
  AgGridReact: (await import('../../../../commons/utils/__fixtures__/AgGridProbe')).default,
}));

test('asks for the page of the table that is shown', async () => {
  const { store } = renderAt(<OverallLeaderboard />, {
    state: { session: { courseId: 7 }, leaderboard: { paginatedUserXp: { rows: [] } } },
  });
  const [datasource] = observeDatasource.mock.calls.at(-1)!;
  await datasource!.getRows({ startRow: 25, endRow: 50 } as any);

  expect(store.getActions()).toEqual(
    expect.arrayContaining([
      LeaderboardActions.getContests(),
      LeaderboardActions.getOverallLeaderboardXP(1, 25),
      LeaderboardActions.getOverallLeaderboardXP(2, 25),
    ]),
  );
});
