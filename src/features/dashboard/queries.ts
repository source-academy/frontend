import { createQueryKeys } from '@lukemorales/query-key-factory';
import { mockGradingSummary } from 'src/commons/mocks/GradingMocks';
import Constants from 'src/commons/utils/Constants';

import { getGradingSummary } from './api';
import type { GradingSummary } from './schemas';

export const dashboardQueries = createQueryKeys('dashboard', {
  gradingSummary: (courseId: number | undefined) => ({
    queryKey: [courseId],
    queryFn: async (): Promise<GradingSummary> =>
      Constants.useBackend ? getGradingSummary() : mockGradingSummary,
  }),
});
