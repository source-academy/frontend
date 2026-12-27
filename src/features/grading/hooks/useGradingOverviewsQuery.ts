import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Role } from 'src/commons/application/ApplicationTypes';
import { useSession } from 'src/commons/hooks/useSession';
import { useTokens } from 'src/commons/hooks/useTokens';
import { queries } from 'src/queryKeys';

import { fetchGradingOverviews } from '../gradingApi';
import type { GradingOverviews, GradingOverviewsParams } from '../GradingTypes';

/**
 * @param isShown whether the list is on the screen. The submissions are fetched again each time it
 * comes back, as grading one of them changes it.
 */
export function useGradingOverviewsQuery(params: GradingOverviewsParams, isShown: boolean) {
  const { courseId, userId, role } = useSession();
  const tokens = useTokens({ throwWhenEmpty: false });
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: queries.grading.overviews(courseId!, userId!, params).queryKey,
    queryFn: () => fetchGradingOverviews(tokens as Required<typeof tokens>, params),
    enabled: isShown && !!tokens.accessToken && courseId !== undefined && role !== Role.Student,
    // Other graders may have changed the submissions since they were last shown
    staleTime: 0,
    retry: false,
  });

  // Keep showing the previous rows while other ones load, and if loading them fails
  const [shown, setShown] = useState<{ courseId?: number; data?: GradingOverviews }>({});
  if (data && data !== shown.data) {
    setShown({ courseId, data });
  }

  return {
    overviews: data ?? (shown.courseId === courseId ? shown.data : undefined),
    isError,
    isFetching,
    refetch,
  };
}
