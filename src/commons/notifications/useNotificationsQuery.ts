import { useQuery } from '@tanstack/react-query';

import { useSession } from '../hooks/useSession';
import { notificationQueries } from './queries';

type Options = {
  /** How old, in milliseconds, what was fetched before may be */
  staleTime?: number;
};

export function useNotificationsQuery(options: Options = {}) {
  const { courseId } = useSession();
  return useQuery({
    ...notificationQueries.list(courseId),
    enabled: courseId !== undefined,
    ...options,
  });
}
