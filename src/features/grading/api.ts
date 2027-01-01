import { apiClient, coursePath } from 'src/commons/api/apiClient';
import type { QuestionType } from 'src/commons/assessment/AssessmentTypes';
import { castLibrary } from 'src/commons/utils/CastBackend';

import type {
  GradingAnswer,
  GradingOverview,
  GradingOverviews,
  GradingOverviewsParams,
  GradingQuery,
  GradingQuestion,
} from './GradingTypes';
import { backendParamsToProgressStatus } from './GradingUtils';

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

export async function getGrading(submissionId: number): Promise<GradingQuery> {
  const gradingResult = await apiClient.get<any>(coursePath(`admin/grading/${submissionId}`));
  const grading: GradingAnswer = gradingResult.answers.map((gradingQuestion: any) => {
    const { id, student, question, grade, team } = gradingQuestion;
    const result = {
      id,
      question: {
        answer: question.answer,
        lastModifiedAt: question.lastModifiedAt,
        autogradingResults: question.autogradingResults || [],
        choices: question.choices,
        content: question.content,
        id: question.id,
        library: castLibrary(question.library),
        // what the test cases run under; null for a question saved before the backend had it
        frontendGradingLibrary: question.frontendGradingLibrary
          ? castLibrary(question.frontendGradingLibrary)
          : undefined,
        solution: gradingQuestion.solution || question.solution || null,
        solutionTemplate: question.solutionTemplate,
        prepend: question.prepend || '',
        postpend: question.postpend || '',
        testcases: question.testcases || [],
        type: question.type as QuestionType,
        maxXp: question.maxXp,
      },
      student,
      team,
      grade: {
        xp: grade.xp,
        xpAdjustment: grade.xpAdjustment,
        comments: grade.comments,
      },
      ai_comments: gradingQuestion.ai_comments?.response?.split('|||') || [],
      prompts: gradingQuestion.prompts,
    } as GradingQuestion;

    if (gradingQuestion.grade.grader !== null) {
      result.grade.grader = gradingQuestion.grade.grader;
      result.grade.gradedAt = gradingQuestion.grade.gradedAt;
    }
    return result;
  });

  return {
    enable_llm_grading: gradingResult.enable_llm_grading,
    answers: grading,
    assessment: gradingResult.assessment,
  };
}

export const postGrading = async (
  submissionId: number,
  questionId: number,
  xpAdjustment: number,
  comments?: string,
) =>
  apiClient.postForStatus(coursePath(`admin/grading/${submissionId}/${questionId}`), {
    grading: { xpAdjustment, comments },
  });

export const postReautogradeAnswer = async (submissionId: number, questionId: number) =>
  apiClient.postForStatus(coursePath(`admin/grading/${submissionId}/${questionId}/autograde`));
