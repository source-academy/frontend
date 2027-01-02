import { createQueryKeys } from '@lukemorales/query-key-factory';

import { getAllContests, getContestLeaderboard, getOverallLeaderboardXP } from './api';
import type { ContestLeaderboardType } from './LeaderboardTypes';

type CourseId = number | undefined;

export const leaderboardQueries = createQueryKeys('leaderboard', {
  overall: (courseId: CourseId, page: number, pageSize: number) => ({
    queryKey: [courseId, page, pageSize],
    queryFn: () => getOverallLeaderboardXP(page, pageSize),
  }),
  contest: (
    courseId: CourseId,
    contestId: number,
    type: ContestLeaderboardType,
    count: number,
  ) => ({
    queryKey: [courseId, contestId, type, count],
    queryFn: () => getContestLeaderboard(contestId, type, count),
  }),
  contests: (courseId: CourseId) => ({
    queryKey: [courseId],
    queryFn: getAllContests,
  }),
});
