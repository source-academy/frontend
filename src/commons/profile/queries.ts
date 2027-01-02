import { createQueryKeys } from '@lukemorales/query-key-factory';

import { mockTotalXp } from '../mocks/UserMocks';
import Constants from '../utils/Constants';
import { getTotalXp } from './api';

export const xpQueries = createQueryKeys('xp', {
  /** The XP of the user, or of the student with `courseRegId` */
  total: (courseId: number | undefined, courseRegId?: number) => ({
    queryKey: [courseId, courseRegId ?? 'own'],
    queryFn: async () => (Constants.useBackend ? getTotalXp(courseRegId) : mockTotalXp),
  }),
});
