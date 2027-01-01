import { resetBackend, store } from 'src/commons/sagas/__fixtures__/fakeBackend';
import { type FetchCase, testFetches } from 'src/commons/sagas/__fixtures__/requestCases';
import { beforeEach, vi } from 'vitest';

import LeaderboardActions from './LeaderboardActions';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

const state = () => store.getState();

beforeEach(resetBackend);

const leaderboardRow = { rank: 1, name: 'Ann', username: 'e1', total_xp: 50 };
const contestRow = {
  rank: 1,
  student_name: 'Ann',
  student_username: 'e1',
  final_score: 9,
  answer: 'code',
  submission_id: 3,
};
const contestEntry = {
  rank: 1,
  name: 'Ann',
  username: 'e1',
  score: 9,
  avatar: '',
  code: 'code',
  submissionId: 3,
  votingId: 8,
};

const cases: FetchCase[] = [
  {
    name: 'a page of the overall leaderboard',
    action: LeaderboardActions.getOverallLeaderboardXP(3, 25),
    request: 'GET courses/1/leaderboards/xp?offset=50&page_size=25',
    json: { users: [leaderboardRow], total_count: 60 },
    stored: () => state().leaderboard.paginatedUserXp,
    expected: {
      rows: [{ rank: 1, name: 'Ann', username: 'e1', xp: 50, avatar: '', achievements: '' }],
      userCount: 60,
    },
  },
  {
    name: 'the scores of a contest',
    action: LeaderboardActions.getAllContestScores(4, 10),
    request: 'GET courses/1/assessments/4/contest_score_leaderboard?count=10',
    json: { leaderboard: [contestRow], voting_id: 8 },
    stored: () => state().leaderboard.contestScore,
    expected: [contestEntry],
  },
  {
    name: 'the popular votes of a contest',
    action: LeaderboardActions.getAllContestPopularVotes(4, 10),
    request: 'GET courses/1/assessments/4/contest_popular_leaderboard?count=10',
    json: { leaderboard: [contestRow], voting_id: 8 },
    stored: () => state().leaderboard.contestPopularVote,
    expected: [contestEntry],
  },
  {
    name: 'the contests',
    action: LeaderboardActions.getContests(),
    request: 'GET courses/1/all_contests',
    json: [{ contest_id: 4, title: 'Runes' }],
    stored: () => state().leaderboard.contests,
    expected: [{ contest_id: 4, title: 'Runes' }],
  },
];

testFetches(cases);
