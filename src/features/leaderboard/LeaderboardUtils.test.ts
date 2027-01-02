import { beforeEach, describe, expect, test, vi } from 'vitest';

import { NetworkError } from '../../commons/api/errors';
import { queryClient } from '../../queryClient';
import { contestLeaderboardLoader, leaderboardLoader } from './LeaderboardUtils';

const state = vi.hoisted(() => ({
  session: { enableOverallLeaderboard: true, enableContestLeaderboard: true },
}));
const getAllContests = vi.hoisted(() => vi.fn());
vi.mock('./api', () => ({ getAllContests }));
vi.mock('src/commons/application/store', () => ({ store: { getState: () => state } }));

const destination = async (
  loader: typeof leaderboardLoader,
  path: string,
  params: Record<string, string> = {},
) => {
  const response = (await loader({
    request: new Request(`http://localhost${path}`),
    params: { courseId: '7', ...params },
  } as any)) as Response | null;
  return response && response.headers.get('Location');
};

beforeEach(() => {
  state.session = { enableOverallLeaderboard: true, enableContestLeaderboard: true };
  queryClient.clear();
  getAllContests.mockResolvedValue([{ contest_id: 4, title: 'Runes', published: true }]);
});

describe('leaderboardLoader', () => {
  const root = '/courses/7/leaderboard';

  test('prefers the overall leaderboard', async () => {
    expect(await destination(leaderboardLoader, root)).toBe('/courses/7/leaderboard/overall');
  });

  test('falls back to the contests', async () => {
    state.session.enableOverallLeaderboard = false;
    expect(await destination(leaderboardLoader, root)).toBe('/courses/7/leaderboard/contests');
  });

  test('lets the pages below it through', async () => {
    expect(await destination(leaderboardLoader, `${root}/overall`)).toBeNull();
  });

  test('turns away when the course has no leaderboard', async () => {
    state.session = { enableOverallLeaderboard: false, enableContestLeaderboard: false };
    expect(await destination(leaderboardLoader, root)).toBe('/courses/7/not-found');
  });
});

describe('contestLeaderboardLoader', () => {
  const path = '/courses/7/leaderboard/contests';

  test('leads to the scores of the first published contest', async () => {
    expect(await destination(contestLeaderboardLoader, path)).toBe(
      '/courses/7/leaderboard/contests/4/score',
    );
  });

  test('finds a contest that has just been published', async () => {
    getAllContests.mockResolvedValue([{ contest_id: 4, title: 'Runes', published: false }]);
    expect(await destination(contestLeaderboardLoader, path)).toBe('/courses/7/not-found');

    getAllContests.mockResolvedValue([{ contest_id: 4, title: 'Runes', published: true }]);
    expect(await destination(contestLeaderboardLoader, path)).toBe(
      '/courses/7/leaderboard/contests/4/score',
    );
  });

  test('turns away when the contests cannot be fetched', async () => {
    getAllContests.mockRejectedValue(new NetworkError());
    expect(await destination(contestLeaderboardLoader, path)).toBe('/courses/7/not-found');
  });

  test('turns away from an unknown kind of leaderboard', async () => {
    const params = { contestId: '4', leaderboardType: 'other' };
    expect(await destination(contestLeaderboardLoader, path, params)).toBe('/courses/7/not-found');
  });

  test('turns away when no contest is published', async () => {
    getAllContests.mockResolvedValue([]);
    expect(await destination(contestLeaderboardLoader, path)).toBe('/courses/7/not-found');
  });

  test('turns away when the course has no contest leaderboard', async () => {
    state.session.enableContestLeaderboard = false;
    expect(await destination(contestLeaderboardLoader, path)).toBe('/courses/7/not-found');
  });
});
