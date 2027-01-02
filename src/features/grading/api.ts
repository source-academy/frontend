import { apiClient, coursePath } from 'src/commons/api/apiClient';

import type { GradingOverview, GradingOverviews, GradingOverviewsParams } from './GradingTypes';
import { backendParamsToProgressStatus } from './GradingUtils';
import { gradingSchema } from './schemas';

export const generateComments = async (answerId: number) =>
  apiClient.post<{ comments: string[] }>(coursePath(`admin/generate-comments/${answerId}`));

export const saveFinalComment = async (answerId: number, comment: string) =>
  apiClient.postForStatus(coursePath(`admin/save-final-comment/${answerId}`), { comment });

const toGradingOverviews = (gradingOverviews: any): GradingOverviews => {
  return {
    count: gradingOverviews.count,
    data: gradingOverviews.data.map((overview: any) => {
      const gradingOverview: GradingOverview = {
        assessmentId: overview.assessment.id,
        assessmentNumber: overview.assessment.assessmentNumber,
        assessmentName: overview.assessment.title,
        assessmentType: overview.assessment.type,
        studentId: overview.student ? overview.student.id : -1,
        studentName: overview.student ? overview.student.name : undefined,
        studentNames: overview.team
          ? overview.team.team_members.map((member: { name: any }) => member.name)
          : undefined,
        studentUsername: overview.student ? overview.student.username : undefined,
        studentUsernames: overview.team
          ? overview.team.team_members.map((member: { username: any }) => member.username)
          : undefined,
        submissionId: overview.id,
        submissionStatus: overview.status,
        groupName: overview.student ? overview.student.groupName : '-',
        groupLeaderId: overview.student ? overview.student.groupLeaderId : undefined,
        isGradingPublished: overview.isGradingPublished,
        progress: backendParamsToProgressStatus(
          overview.assessment.isManuallyGraded,
          overview.isGradingPublished,
          overview.status,
          overview.gradedCount,
          overview.assessment.questionCount,
        ),
        questionCount: overview.assessment.questionCount,
        gradedCount: overview.gradedCount,
        // XP
        initialXp: overview.xp,
        xpAdjustment: overview.xpAdjustment,
        currentXp: overview.xp + overview.xpAdjustment,
        maxXp: overview.assessment.maxXp,
        xpBonus: overview.xpBonus,
      };
      return gradingOverview;
    }),
  };
};

export async function getGradingOverviews({
  group,
  publishedFilter,
  pageParams,
  filterParams,
  sortedBy,
}: GradingOverviewsParams) {
  // The published filter comes after the others to override their progress filter, if any
  const params = new URLSearchParams({
    ...pageParams,
    ...filterParams,
    ...publishedFilter,
    ...sortedBy,
  } as unknown as Record<string, string>);
  params.append('group', `${group}`);
  return toGradingOverviews(await apiClient.get(coursePath(`admin/grading?${params}`)));
}

export const getAllGradingOverviews = async () =>
  toGradingOverviews(await apiClient.get(coursePath('admin/grading/all_submissions')));

export const postReautogradeSubmission = async (submissionId: number) =>
  apiClient.postForStatus(coursePath(`admin/grading/${submissionId}/autograde`));

export const postUnsubmit = async (submissionId: number) =>
  apiClient.postForStatus(coursePath(`admin/grading/${submissionId}/unsubmit`));

export const publishGrading = async (submissionId: number) =>
  apiClient.postForStatus(coursePath(`admin/grading/${submissionId}/publish_grades`));

export const unpublishGrading = async (submissionId: number) =>
  apiClient.postForStatus(coursePath(`admin/grading/${submissionId}/unpublish_grades`));

export const getGrading = async (submissionId: number, courseId?: number) =>
  apiClient.getValidated(coursePath(`admin/grading/${submissionId}`, courseId), gradingSchema);

export const postGrading = async (
  submissionId: number,
  questionId: number,
  xpAdjustment: number | undefined,
  comments?: string,
  courseId?: number,
) =>
  apiClient.postForStatus(coursePath(`admin/grading/${submissionId}/${questionId}`, courseId), {
    grading: { xpAdjustment, comments },
  });

export const postReautogradeAnswer = async (submissionId: number, questionId: number) =>
  apiClient.postForStatus(coursePath(`admin/grading/${submissionId}/${questionId}/autograde`));
