import {
  answer,
  dispatch,
  resetBackend,
  sent,
  sentRequests,
  successes,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { beforeEach, expect, test, vi } from 'vitest';

import AcademyActions from './AcademyActions';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

beforeEach(resetBackend);

test('creating a course gives it a first assessment type', async () => {
  answer('GET user', {
    json: {
      user: { userId: 1, courses: [] },
      courseRegistration: { courseId: 6 },
      courseConfiguration: {},
    },
  });
  await dispatch(AcademyActions.createCourse({ courseName: 'New' }));
  expect(sent()).toEqual([
    'POST config/create',
    'GET user',
    'PUT courses/6/admin/config/assessment_configs',
  ]);
  expect(sentRequests()[0].body).toEqual({ courseName: 'New', enableStories: false });
  expect(successes()).toHaveLength(1);
});
