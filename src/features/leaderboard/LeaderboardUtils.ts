import { type LoaderFunction, redirect, replace } from 'react-router';
import { store } from 'src/commons/application/store';
import { coursePaths } from 'src/commons/navigation/coursePaths';
import { queryClient } from 'src/queryClient';

import { leaderboardQueries } from './queries';

export const leaderboardLoader: LoaderFunction = ({ request, params }) => {
  const paths = coursePaths(params.courseId);
  const { enableOverallLeaderboard, enableContestLeaderboard } = store.getState().session;
  if (!enableOverallLeaderboard && !enableContestLeaderboard) {
    return redirect(paths.notFound);
  }
  // If if it a sub-path, pass through transparently
  const path = new URL(request.url).pathname;
  const rootRegex = new RegExp(`^${paths.leaderboard}/?$`);
  if (!rootRegex.test(path)) {
    // Don't try to redirect subpaths, pass through and proceed
    return null;
  }
  // Prefer showing overall
  return enableOverallLeaderboard
    ? replace(paths.overallLeaderboard)
    : replace(paths.contestLeaderboard());
};

export const contestLeaderboardLoader: LoaderFunction = async ({ params }) => {
  const paths = coursePaths(params.courseId);
  const { enableContestLeaderboard, courseId } = store.getState().session;
  if (!enableContestLeaderboard) {
    return redirect(paths.notFound);
  }
  const contests = await queryClient
    .fetchQuery({ ...leaderboardQueries.contests(courseId), staleTime: 0 })
    .catch(() => []);
  const fallback = contests.find(c => c.published);
  if (!fallback) {
    // No contests are ready to show scores yet
    return redirect(paths.notFound);
  }
  if (!params.contestId) {
    // Fallback to default contest ID
    // Prefer score leaderboard
    return replace(paths.contestLeaderboard(fallback.contest_id, 'score'));
  }
  const leaderboardType = params.leaderboardType!;
  if (!['score', 'popularvote'].includes(leaderboardType)) {
    return redirect(paths.notFound);
  }
  // Pass through and proceed
  return null;
};

export function convertToRandomNumber(id: string): number {
  const str = id.slice(1);
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
  }
  return (Math.abs(hash) % 7) + 1;
}
