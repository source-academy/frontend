import { useQuery } from '@tanstack/react-query';
import { courseUserQueries } from 'src/commons/courseUsers/queries';
import { usePermissions } from 'src/commons/hooks/usePermissions';
import { useSession } from 'src/commons/hooks/useSession';

import { achievementQueries } from '../queries';

// Progress is made outside these pages, so they fetch it whenever they are opened
const staleTime = 0;

export function useAchievementsQuery() {
  const { courseId } = useSession();
  return useQuery({
    ...achievementQueries.list(courseId),
    enabled: courseId !== undefined,
    staleTime,
  });
}

/** The goals of the user, or of the student with `courseRegId`. */
export function useGoalsQuery(courseRegId?: number) {
  const { courseId } = useSession();
  return useQuery({
    ...achievementQueries.goals(courseId, courseRegId),
    enabled: courseId !== undefined,
    staleTime,
  });
}

/** The assessments of a student, as soon as one is chosen. */
export function useStudentAssessmentsQuery(courseRegId: number | undefined) {
  const { courseId } = useSession();
  return useQuery({
    ...achievementQueries.assessmentOverviews(courseId, courseRegId ?? 0),
    enabled: courseId !== undefined && courseRegId !== undefined,
    staleTime,
  });
}

export function useAchievementUsersQuery() {
  const { courseId } = useSession();
  const { canManageAchievements } = usePermissions();
  return useQuery({
    ...courseUserQueries.list(courseId),
    enabled: courseId !== undefined && canManageAchievements,
    staleTime,
  });
}
