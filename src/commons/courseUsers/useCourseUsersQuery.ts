import { useQuery } from '@tanstack/react-query';

import { usePermissions } from '../hooks/usePermissions';
import { useSession } from '../hooks/useSession';
import { courseUserQueries } from './queries';

/** Everyone in the course. Only staff may see them. */
export function useCourseUsersQuery() {
  const { courseId } = useSession();
  const { canManageAchievements, canManageCourse } = usePermissions();
  return useQuery({
    ...courseUserQueries.list(courseId),
    enabled: courseId !== undefined && (canManageAchievements || canManageCourse),
    // Others enrol users, too
    staleTime: 0,
  });
}
