import { createQueryKeys } from '@lukemorales/query-key-factory';

import { getCourseUsers } from './api';

export const courseUserQueries = createQueryKeys('courseUsers', {
  list: (courseId: number | undefined) => ({ queryKey: [courseId], queryFn: getCourseUsers }),
});
