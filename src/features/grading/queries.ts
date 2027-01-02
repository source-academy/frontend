import { createQueryKeys } from '@lukemorales/query-key-factory';

import { fetchGrading } from './gradingApi';
import type { GradingOverviewsParams } from './GradingTypes';

export const gradingQueries = createQueryKeys('grading', {
  overviews: (courseId: number, userId: number, params: GradingOverviewsParams) => ({
    queryKey: [courseId, userId, params],
  }),
  submission: (courseId: number | undefined, submissionId: number) => ({
    queryKey: [courseId, submissionId],
    queryFn: async () => fetchGrading(submissionId, courseId),
  }),
});
