import { ApiError } from 'src/commons/api/errors';
import { showApiError } from 'src/commons/api/showApiError';
import { ProgressStatuses } from 'src/commons/assessment/AssessmentTypes';
import { mockFetchGradingOverview, mockGradingOverviews } from 'src/commons/mocks/GradingMocks';
import Constants from 'src/commons/utils/Constants';
import { HTTP_STATUS } from 'src/commons/utils/httpStatus';

import type { Tokens } from '../../commons/application/types/SessionTypes';
import {
  getGradingOverviews,
  postReautogradeSubmission,
  postUnsubmit,
  publishGrading,
  unpublishGrading,
} from './api';
import type { GradingOverviews, GradingOverviewsParams } from './GradingTypes';

// The grading requests of the overviews table, or their mocks when there is no backend.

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

function mockUnsubmit(submissionId: number): Response {
  const overview = mockGradingOverviews.find(o => o.submissionId === submissionId);
  if (overview?.progress !== ProgressStatuses.submitted) {
    return new Response('400: Bad Request', { status: 400 });
  }
  overview.progress = ProgressStatuses.attempted;
  return new Response();
}

/** For a caller that reads what the backend says to a conflict: it is returned like a success. */
export const toResponse = (request: Promise<unknown>) =>
  request.then(
    () => new Response(),
    error =>
      error instanceof ApiError && error.status === HTTP_STATUS.CONFLICT
        ? error.response
        : showApiError(error),
  );

export const unsubmitSubmission = async (submissionId: number) =>
  Constants.useBackend ? toResponse(postUnsubmit(submissionId)) : mockUnsubmit(submissionId);

export const publishSubmissionGrading = async (submissionId: number) =>
  Constants.useBackend ? toResponse(publishGrading(submissionId)) : null;

export const unpublishSubmissionGrading = async (submissionId: number) =>
  Constants.useBackend ? toResponse(unpublishGrading(submissionId)) : null;

export const reautogradeSubmission = async (submissionId: number) =>
  Constants.useBackend ? toResponse(postReautogradeSubmission(submissionId)) : null;
