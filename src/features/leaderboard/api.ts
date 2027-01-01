import { apiClient, coursePath } from 'src/commons/api/apiClient';

import type {
  ContestLeaderboardRow,
  LeaderboardContestDetails,
  LeaderboardRow,
} from './LeaderboardTypes';

const toRow = (row: any): LeaderboardRow => ({
  rank: row.rank,
  name: row.name,
  username: row.username,
  xp: row.total_xp,
  avatar: '',
  achievements: '',
});

export async function getOverallLeaderboardXP(page: number, pageSize: number) {
  const offset = (page - 1) * pageSize;
  const params = new URLSearchParams({ offset: `${offset}`, page_size: `${pageSize}` });
  const data = await apiClient.get<{ users: any[]; total_count: number }>(
    coursePath(`leaderboards/xp?${params}`),
  );
  return { rows: data.users.map(toRow), userCount: data.total_count };
}

export async function getAllOverallLeaderboardXP() {
  const data = await apiClient.get<{ users: any[] }>(coursePath('leaderboards/xp_all'));
  return data.users.map(toRow);
}

async function getContestLeaderboard(
  assessmentId: number,
  kind: 'score' | 'popular',
  count: number,
): Promise<ContestLeaderboardRow[]> {
  const params = new URLSearchParams({ count: `${count}` });
  const data = await apiClient.get<{ leaderboard: any[]; voting_id: number }>(
    coursePath(`assessments/${assessmentId}/contest_${kind}_leaderboard?${params}`),
  );
  return data.leaderboard.map(row => ({
    rank: row.rank,
    name: row.student_name,
    username: row.student_username,
    score: row.final_score,
    avatar: '',
    code: row.answer,
    submissionId: row.submission_id,
    votingId: data.voting_id,
  }));
}

export const getContestScoreLeaderboard = async (assessmentId: number, count: number) =>
  getContestLeaderboard(assessmentId, 'score', count);

export const getContestPopularVoteLeaderboard = async (assessmentId: number, count: number) =>
  getContestLeaderboard(assessmentId, 'popular', count);

export const getAllContests = async () =>
  apiClient.get<LeaderboardContestDetails[]>(coursePath('all_contests'));
