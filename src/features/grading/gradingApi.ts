import { ProgressStatuses } from 'src/commons/assessment/AssessmentTypes';
import { mockFetchGradingOverview, mockGradingOverviews } from 'src/commons/mocks/GradingMocks';
import {
  getGradingOverviews,
  postReautogradeSubmission,
  postUnsubmit,
  publishGrading,
  unpublishGrading,
} from 'src/commons/sagas/RequestsSaga';
import Constants from 'src/commons/utils/Constants';

import type { Tokens } from '../../commons/application/types/SessionTypes';
import type { GradingOverviews, GradingOverviewsParams } from './GradingTypes';

// The grading requests of the overviews table, or their mocks when there is no backend.

export async function fetchGradingOverviews(
  tokens: Tokens,
  { group, publishedFilter, pageParams, filterParams, sortedBy }: GradingOverviewsParams,
): Promise<GradingOverviews> {
  if (!Constants.useBackend) {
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
  const overviews = await getGradingOverviews(
    tokens,
    group,
    publishedFilter,
    pageParams,
    filterParams,
    sortedBy,
  );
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

export const unsubmitSubmission = async (submissionId: number, tokens: Tokens) =>
  Constants.useBackend ? postUnsubmit(submissionId, tokens) : mockUnsubmit(submissionId);

export const publishSubmissionGrading = async (submissionId: number, tokens: Tokens) =>
  Constants.useBackend ? publishGrading(submissionId, tokens) : null;

export const unpublishSubmissionGrading = async (submissionId: number, tokens: Tokens) =>
  Constants.useBackend ? unpublishGrading(submissionId, tokens) : null;

export const reautogradeSubmission = async (submissionId: number, tokens: Tokens) =>
  Constants.useBackend ? postReautogradeSubmission(submissionId, tokens) : null;
