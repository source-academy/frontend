import { ProgressStatuses } from 'src/commons/assessment/AssessmentTypes';
import { mockGradingOverviews } from 'src/commons/mocks/GradingMocks';
import { expect, test, vi } from 'vitest';

import { fetchGradingOverviews, unsubmitSubmission } from './gradingApi';

vi.mock('src/commons/mocks/UserMocks', async importActual => ({
  ...(await importActual()),
  mockFetchRole: () => 'staff',
}));

const tokens = { accessToken: 'access', refreshToken: 'refresh' };
const params = {
  group: false,
  publishedFilter: {},
  pageParams: { offset: 0, pageSize: 10 },
  filterParams: {},
  sortedBy: { sortBy: '', sortDirection: '' },
};

test('unsubmitting a mock submission leaves what was fetched before as it was', async () => {
  const { submissionId } = mockGradingOverviews[0];
  mockGradingOverviews[0].progress = ProgressStatuses.submitted;
  const find = async () =>
    (await fetchGradingOverviews(tokens, params)).data.find(o => o.submissionId === submissionId)!;
  const before = await find();

  await unsubmitSubmission(submissionId, tokens);

  expect(before.progress).toBe(ProgressStatuses.submitted);
  expect((await find()).progress).toBe(ProgressStatuses.attempted);
});
