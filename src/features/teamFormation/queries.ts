import { createQueryKeys } from '@lukemorales/query-key-factory';

import { getTeam } from './api';
import { fetchStudents, fetchTeams } from './teamApi';

type CourseId = number | undefined;

export const teamQueries = createQueryKeys('teams', {
  list: (courseId: CourseId) => ({ queryKey: [courseId], queryFn: fetchTeams }),
  students: (courseId: CourseId) => ({ queryKey: [courseId], queryFn: fetchStudents }),
  /** The team of the user for an assessment */
  own: (courseId: CourseId, assessmentId: number) => ({
    queryKey: [courseId, assessmentId],
    queryFn: () => getTeam(assessmentId),
  }),
});
