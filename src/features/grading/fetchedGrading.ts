import type { OverallState } from 'src/commons/application/ApplicationTypes';
import { queryClient } from 'src/queryClient';

import type { GradingQuery } from './GradingTypes';
import { gradingQueries } from './queries';

/** For sagas: the submission that an open grading workspace has fetched. */
export const fetchedGrading = (state: OverallState, submissionId: number) =>
  queryClient.getQueryData<GradingQuery>(
    gradingQueries.submission(state.session.courseId, submissionId).queryKey,
  );
