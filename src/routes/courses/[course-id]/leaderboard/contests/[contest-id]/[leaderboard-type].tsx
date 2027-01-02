import { useParams } from 'react-router';
import ContestLeaderboard from 'src/features/leaderboard/ContestLeaderboard';
import { useContestsQuery } from 'src/features/leaderboard/hooks/useContestsQuery';
import type { ContestLeaderboardType } from 'src/features/leaderboard/LeaderboardTypes';

import { Component as NotFound } from '../../../../../not-found';

function ContestLeaderboardWrapper() {
  const { contestId, leaderboardType: type } = useParams<{
    contestId: string;
    leaderboardType: ContestLeaderboardType;
  }>();
  const { data: contests, isPending } = useContestsQuery();
  if (isPending) {
    return null;
  }
  const contest = contests?.find(d => d.contest_id === parseInt(contestId!, 10));
  return contest ? <ContestLeaderboard type={type!} contest={contest} /> : <NotFound />;
}

export const Component = ContestLeaderboardWrapper;
