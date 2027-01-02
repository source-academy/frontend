import { createQueryKeys } from '@lukemorales/query-key-factory';

import { mockAssessmentOverviews } from '../mocks/AssessmentMocks';
import Constants from '../utils/Constants';
import { getAssessmentOverviews } from './api';

export const assessmentQueries = createQueryKeys('assessments', {
  /** The assessments of a course, with how far the user has got in each */
  overviews: (courseId: number | undefined) => ({
    queryKey: [courseId],
    queryFn: async () =>
      Constants.useBackend ? getAssessmentOverviews(courseId) : mockAssessmentOverviews,
  }),
});
