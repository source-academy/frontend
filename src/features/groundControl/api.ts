import { apiClient, coursePath } from 'src/commons/api/apiClient';
import type { ContestEntry } from 'src/commons/assessment/AssessmentTypes';

const contest = (assessmentId: number, path: string) =>
  coursePath(`assessments/${assessmentId}/${path}`);
const adminContest = (assessmentId: number, path: string) =>
  coursePath(`admin/assessments/${assessmentId}/${path}`);

export const calculateContestScore = async (assessmentId: number) =>
  apiClient.postForStatus(adminContest(assessmentId, 'contest_calculate_score'));

export const dispatchContestXp = async (assessmentId: number) =>
  apiClient.postForStatus(adminContest(assessmentId, 'contest_dispatch_xp'));

async function getLeaderboard(
  assessmentId: number,
  kind: 'score' | 'popular',
  count: number | undefined,
) {
  const params = new URLSearchParams({ count: `${count}` });
  const { leaderboard } = await apiClient.get<{ leaderboard: ContestEntry[] }>(
    contest(assessmentId, `contest_${kind}_leaderboard?${params}`),
  );
  return leaderboard.map(({ rank, student_name, final_score, answer, submission_id }) => ({
    rank,
    student_name,
    final_score,
    answer,
    submission_id,
  }));
}

export const getScoreLeaderboard = async (assessmentId: number, count: number | undefined) =>
  getLeaderboard(assessmentId, 'score', count);

export const getPopularVoteLeaderboard = async (assessmentId: number, count: number | undefined) =>
  getLeaderboard(assessmentId, 'popular', count);

export type AssessmentChanges = {
  openAt?: string;
  closeAt?: string;
  isPublished?: boolean;
  maxTeamSize?: number;
  hasTokenCounter?: boolean;
  hasVotingFeatures?: boolean;
  isAutosaveEnabled?: boolean;
  assignEntriesForVoting?: boolean;
};

export const updateAssessment = async (assessmentId: number, changes: AssessmentChanges) =>
  apiClient.postForStatus(coursePath(`admin/assessments/${assessmentId}`), changes);

export const deleteAssessment = async (assessmentId: number) =>
  apiClient.delete(coursePath(`admin/assessments/${assessmentId}`));

/** Resolves with what the backend says was done. */
export async function uploadAssessment(
  file: File,
  forceUpdate: boolean,
  assessmentConfigId: number,
) {
  const form = new FormData();
  form.append('assessment[file]', file);
  form.append('forceUpdate', String(forceUpdate));
  form.append('assessmentConfigId', String(assessmentConfigId));
  return apiClient.postForText(coursePath('admin/assessments'), form);
}

export const publishGradingAll = async (assessmentId: number) =>
  apiClient.postForStatus(coursePath(`admin/grading/${assessmentId}/publish_all_grades`));

export const unpublishGradingAll = async (assessmentId: number) =>
  apiClient.postForStatus(coursePath(`admin/grading/${assessmentId}/unpublish_all_grades`));
