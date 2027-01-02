import { useQuery } from '@tanstack/react-query';

import { useSession } from '../hooks/useSession';
import { xpQueries } from './queries';

type Options = {
  /** The student whose XP it is; the user when left out */
  courseRegId?: number;
  enabled?: boolean;
};

export function useTotalXpQuery({ courseRegId, enabled = true }: Options = {}) {
  const { courseId } = useSession();
  return useQuery({
    ...xpQueries.total(courseId, courseRegId),
    enabled: enabled && courseId !== undefined,
    // Submissions and grading change the XP, also by others
    staleTime: 0,
  });
}
