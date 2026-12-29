import { createQueryKeys } from '@lukemorales/query-key-factory';

import type { GradingOverviewsParams } from '../features/grading/GradingTypes';

export const grading = createQueryKeys('grading', {
  overviews: (courseId: number, userId: number, params: GradingOverviewsParams) => ({
    queryKey: [courseId, userId, params],
  }),
});
