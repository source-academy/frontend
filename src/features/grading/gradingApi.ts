import { showApiError } from 'src/commons/api/showApiError';
import { toResponse } from 'src/commons/api/toResponse';
import { ProgressStatuses } from 'src/commons/assessment/AssessmentTypes';
import {
  mockFetchGradingOverview,
  mockGradingOverviews,
  mockGradingQuery,
} from 'src/commons/mocks/GradingMocks';
import Constants from 'src/commons/utils/Constants';

import type { Tokens } from '../../commons/application/types/SessionTypes';
import {
  getGrading,
  getGradingOverviews,
  postGrading,
  postReautogradeAnswer,
  postReautogradeSubmission,
  postUnsubmit,
  publishGrading,
  unpublishGrading,
} from './api';
import type { GradingOverviews, GradingOverviewsParams, GradingQuery } from './GradingTypes';

// The grading requests, or their mocks when there is no backend.

export async function fetchGradingOverviews(
  tokens: Tokens,
  params: GradingOverviewsParams,
): Promise<GradingOverviews> {
  if (!Constants.useBackend) {
    const { group, pageParams, filterParams, sortedBy } = params;
    // The mock does no paging, filtering or sorting
    const data = mockFetchGradingOverview(
      tokens.accessToken,
      group,
      pageParams,
      filterParams,
      sortedBy,
    );
    // Copies, so that a later change to the mock data does not also change what was fetched before
    return { count: data?.length ?? 0, data: data?.map(overview => ({ ...overview })) ?? [] };
  }
  const overviews = await getGradingOverviews(params).catch(showApiError);
  if (!overviews) {
    // The request has already warned the user
    throw new Error('Failed to fetch the grading overviews');
  }
  return overviews;
}

export const fetchGrading = async (
  submissionId: number,
  courseId?: number,
): Promise<GradingQuery> =>
  Constants.useBackend ? getGrading(submissionId, courseId) : structuredClone(mockGradingQuery);

export type Grade = { questionId: number; xpAdjustment: number | undefined; comments: string };

export async function saveGrade(
  submissionId: number,
  { questionId, xpAdjustment, comments }: Grade,
  courseId?: number,
) {
  if (Constants.useBackend) {
    await postGrading(submissionId, questionId, xpAdjustment, comments, courseId);
    return;
  }
  const answer = mockGradingQuery.answers.find(({ question }) => question.id === questionId);
  if (answer) {
    const gradedAt = new Date().toISOString();
    answer.grade = { ...answer.grade, xpAdjustment: xpAdjustment ?? 0, comments, gradedAt };
  }
}

function mockUnsubmit(submissionId: number): Response {
  const overview = mockGradingOverviews.find(o => o.submissionId === submissionId);
  if (overview?.progress !== ProgressStatuses.submitted) {
    return new Response('400: Bad Request', { status: 400 });
  }
  overview.progress = ProgressStatuses.attempted;
  return new Response();
}

export const unsubmitSubmission = async (submissionId: number) =>
  Constants.useBackend ? toResponse(postUnsubmit(submissionId)) : mockUnsubmit(submissionId);

export const publishSubmissionGrading = async (submissionId: number) =>
  Constants.useBackend ? toResponse(publishGrading(submissionId)) : null;

export const unpublishSubmissionGrading = async (submissionId: number) =>
  Constants.useBackend ? toResponse(unpublishGrading(submissionId)) : null;

export const reautogradeSubmission = async (submissionId: number) =>
  Constants.useBackend ? toResponse(postReautogradeSubmission(submissionId)) : null;

export const reautogradeAnswer = async (submissionId: number, questionId: number) =>
  Constants.useBackend ? toResponse(postReautogradeAnswer(submissionId, questionId)) : null;
