import { apiClient, coursePath } from 'src/commons/api/apiClient';
import type { z } from 'zod';

import type {
  ContestLeaderboardRow,
  ContestLeaderboardType,
  LeaderboardRow,
} from './LeaderboardTypes';
import { contestLeaderboardSchema, contestsSchema, usersPageSchema, usersSchema } from './schemas';

const toRow = ({
  rank,
  name,
  username,
  total_xp: xp,
}: z.infer<typeof usersSchema>['users'][number]): LeaderboardRow => ({
  rank,
  name: name ?? '',
  username,
  xp,
  avatar: '',
  achievements: '',
});

export async function getOverallLeaderboardXP(page: number, pageSize: number) {
  const offset = (page - 1) * pageSize;
  const params = new URLSearchParams({ offset: `${offset}`, page_size: `${pageSize}` });
  const data = await apiClient.getValidated(
    coursePath(`leaderboards/xp?${params}`),
    usersPageSchema,
  );
  return { rows: data.users.map(toRow), userCount: data.total_count };
}

export async function getAllOverallLeaderboardXP() {
  const data = await apiClient.getValidated(coursePath('leaderboards/xp_all'), usersSchema);
  return data.users.map(toRow);
}

export async function getContestLeaderboard(
  assessmentId: number,
  type: ContestLeaderboardType,
  count: number,
): Promise<ContestLeaderboardRow[]> {
  const params = new URLSearchParams({ count: `${count}` });
  const kind = type === 'score' ? 'score' : 'popular';
  const data = await apiClient.getValidated(
    coursePath(`assessments/${assessmentId}/contest_${kind}_leaderboard?${params}`),
    contestLeaderboardSchema,
  );
  return data.leaderboard.map(row => ({
    rank: row.rank,
    name: row.student_name ?? '',
    username: row.student_username,
    score: row.final_score,
    avatar: '',
    code: row.answer,
    votingId: data.voting_id ?? assessmentId,
  }));
}

export const getAllContests = async () =>
  apiClient.getValidated(coursePath('all_contests'), contestsSchema);
