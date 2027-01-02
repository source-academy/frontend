import { useQuery } from '@tanstack/react-query';
import { useSession } from 'src/commons/hooks/useSession';

import { leaderboardQueries } from '../queries';

export function useContestsQuery() {
  const { courseId } = useSession();
  return useQuery({
    ...leaderboardQueries.contests(courseId),
    enabled: courseId !== undefined,
    // Staff publish contests at any time
    staleTime: 0,
  });
}
