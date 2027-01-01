import { waitFor } from '@testing-library/react';
import { Role } from 'src/commons/application/ApplicationTypes';
import { renderAt } from 'src/commons/utils/__fixtures__/renderAt';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { useGradingOverviewsQuery } from '../hooks/useGradingOverviewsQuery';
import Grading from './Grading';

vi.mock('../hooks/useGradingOverviewsQuery', () => ({
  useGradingOverviewsQuery: vi.fn(() => ({ isError: false, isFetching: true })),
}));

beforeEach(() => vi.clearAllMocks());

const open = (role: Role, url = '/courses/7/grading') =>
  renderAt(<Grading />, {
    url,
    path: '/courses/:courseId/grading/:submissionId?',
    state: { session: { courseId: 7, role, group: '1A' } },
  });

describe('the submissions listed by default', () => {
  test.each([
    [Role.Staff, true],
    [Role.Admin, false],
  ])('for %s are those of their own groups: %s', (role, ownGroups) => {
    open(role);
    expect(vi.mocked(useGradingOverviewsQuery).mock.lastCall![0].group).toBe(ownGroups);
  });
});

test('a submission that is not a number leads back to the list', async () => {
  const { pathname } = open(Role.Staff, '/courses/7/grading/abc');
  await waitFor(() => expect(pathname()).toBe('/courses/7/grading'));
});
