import { useQuery } from '@tanstack/react-query';

import { useSession } from '../hooks/useSession';
import { notificationQueries } from './queries';

export function useNotificationsQuery() {
  const { courseId } = useSession();
  return useQuery({ ...notificationQueries.list(courseId), enabled: courseId !== undefined });
}
