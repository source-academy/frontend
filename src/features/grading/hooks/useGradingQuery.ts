import { useQuery } from '@tanstack/react-query';
import { useSession } from 'src/commons/hooks/useSession';

import { gradingQueries } from '../queries';

export function useGradingQuery(submissionId: number) {
  const { courseId } = useSession();
  return useQuery({
    ...gradingQueries.submission(courseId, submissionId),
    enabled: courseId !== undefined,
    // Other graders may have changed it since it was last shown
    staleTime: 0,
  });
}
