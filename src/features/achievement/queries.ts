import { createQueryKeys } from '@lukemorales/query-key-factory';

import { getAchievements, getGoals, getOwnGoals, getUserAssessmentOverviews } from './api';

type CourseId = number | undefined;

export const achievementQueries = createQueryKeys('achievements', {
  list: (courseId: CourseId) => ({
    queryKey: [courseId],
    queryFn: async () => getAchievements(courseId),
  }),
  /** The goals and the progress of the user, or of the student with `courseRegId` */
  goals: (courseId: CourseId, courseRegId?: number) => ({
    queryKey: [courseId, courseRegId ?? 'own'],
    queryFn: async () =>
      courseRegId === undefined ? getOwnGoals(courseId) : getGoals(courseRegId),
  }),
  assessmentOverviews: (courseId: CourseId, courseRegId: number) => ({
    queryKey: [courseId, courseRegId],
    queryFn: async () => getUserAssessmentOverviews(courseRegId),
  }),
});
