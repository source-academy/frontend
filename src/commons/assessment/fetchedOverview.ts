import { queryClient } from 'src/queryClient';

import type { OverallState } from '../application/ApplicationTypes';
import type { AssessmentOverview } from './AssessmentTypes';
import { assessmentQueries } from './queries';

/** For sagas: the overview that an open assessment workspace has fetched. */
export const fetchedOverview = (state: OverallState, assessmentId: number) =>
  queryClient
    .getQueryData<AssessmentOverview[]>(
      assessmentQueries.overviews(state.session.courseId).queryKey,
    )
    ?.find(({ id }) => id === assessmentId);
