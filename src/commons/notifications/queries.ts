import { createQueryKeys } from '@lukemorales/query-key-factory';

import { mockNotifications } from '../mocks/UserMocks';
import Constants from '../utils/Constants';
import { getNotifications } from './api';

export const notificationQueries = createQueryKeys('notifications', {
  list: (courseId: number | undefined) => ({
    queryKey: [courseId],
    queryFn: async () => (Constants.useBackend ? getNotifications() : mockNotifications),
  }),
});
