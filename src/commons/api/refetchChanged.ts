import type { QueryClient, QueryKey } from '@tanstack/react-query';

/**
 * Fetches again what a change has made out of date. A fetch that is under way may have been answered
 * before the change, and invalidating alone would settle for its answer if it is the first one.
 */
export async function refetchChanged(queryClient: QueryClient, queryKey: QueryKey) {
  await queryClient.cancelQueries({ queryKey });
  await queryClient.invalidateQueries({ queryKey });
}
