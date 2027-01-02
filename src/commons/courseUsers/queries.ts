import { createQueryKeys } from '@lukemorales/query-key-factory';

import { mockCourseUsers } from '../mocks/UserMocks';
import Constants from '../utils/Constants';
import { getCourseUsers } from './api';

export const courseUserQueries = createQueryKeys('courseUsers', {
  list: (courseId: number | undefined) => ({
    queryKey: [courseId],
    queryFn: async () => (Constants.useBackend ? getCourseUsers() : mockCourseUsers),
  }),
});
