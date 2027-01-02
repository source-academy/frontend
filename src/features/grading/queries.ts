import { createQueryKeys } from '@lukemorales/query-key-factory';

import type { GradingOverviewsParams } from './GradingTypes';

export const gradingQueries = createQueryKeys('grading', {
  overviews: (courseId: number, userId: number, params: GradingOverviewsParams) => ({
    queryKey: [courseId, userId, params],
  }),
});
