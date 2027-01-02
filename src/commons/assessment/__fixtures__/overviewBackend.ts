import { queryClient } from 'src/queryClient';

import { answer } from '../../sagas/__fixtures__/fakeBackend';
import { type AssessmentOverview, AssessmentStatuses } from '../AssessmentTypes';
import { assessmentQueries } from '../queries';
import { assessmentOverviewSchema } from '../schemas';

export const OVERVIEWS = 'GET courses/1/assessments';

/** An overview as the backend sends it. */
export const overviewJson = (overview: Partial<AssessmentOverview>) => ({
  id: 2,
  courseId: 1,
  title: 'Runes',
  shortSummary: 'Summary',
  openAt: '2020-01-01T00:00:00.000Z',
  closeAt: '2100-01-01T00:00:00.000Z',
  type: 'Missions',
  isManuallyGraded: true,
  story: null,
  number: 'M1',
  reading: null,
  status: AssessmentStatuses.not_attempted,
  maxXp: 100,
  xp: 0,
  coverImage: null,
  private: false,
  isPublished: true,
  questionCount: 3,
  gradedCount: 1,
  isGradingPublished: false,
  earlySubmissionXp: 0,
  maxTeamSize: 1,
  hasVotingFeatures: false,
  hasTokenCounter: false,
  isVotingPublished: false,
  hoursBeforeEarlyXpDecay: 0,
  isAutosaveEnabled: true,
  ...overview,
});

type Overview = Parameters<typeof overviewJson>[0];

/** The lists that the backend answers with, in turn. */
export const answerOverviews = (...lists: Overview[][]) =>
  answer(OVERVIEWS, ...lists.map(list => ({ json: list.map(overviewJson) })));

/** The overviews that are there already when a screen opens. */
export function haveOverviews(...overviews: Overview[]) {
  answerOverviews(overviews);
  queryClient.setQueryData(
    assessmentQueries.overviews(1).queryKey,
    overviews.map(overview => assessmentOverviewSchema.parse(overviewJson(overview))),
  );
}
