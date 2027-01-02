import { ProgressStatuses } from 'src/commons/assessment/AssessmentTypes';
import { mockGradingOverviews } from 'src/commons/mocks/GradingMocks';
import { expect, test, vi } from 'vitest';

import { fetchGrading, fetchGradingOverviews, saveGrade, unsubmitSubmission } from './gradingApi';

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

  await unsubmitSubmission(submissionId);

  expect(before.progress).toBe(ProgressStatuses.submitted);
  expect((await find()).progress).toBe(ProgressStatuses.attempted);
});

test('a mock submission keeps a saved grade for when it is fetched again', async () => {
  const find = async () => (await fetchGrading(1)).answers.find(({ question }) => !question.id)!;
  const before = await find();

  await saveGrade(1, { questionId: 0, xpAdjustment: 123, comments: 'kept' });

  expect(before.grade.comments).not.toBe('kept');
  expect((await find()).grade).toMatchObject({ xpAdjustment: 123, comments: 'kept' });
});
