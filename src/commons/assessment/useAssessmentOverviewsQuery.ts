import { useQuery } from '@tanstack/react-query';

import { useSession } from '../hooks/useSession';
import { assessmentQueries } from './queries';

type Options = {
  enabled?: boolean;
  /** How old, in milliseconds, what was fetched before may be */
  staleTime?: number;
};

export function useAssessmentOverviewsQuery({ enabled = true, ...options }: Options = {}) {
  const { courseId } = useSession();
  return useQuery({
    ...assessmentQueries.overviews(courseId),
    enabled: enabled && courseId !== undefined,
    ...options,
  });
}
