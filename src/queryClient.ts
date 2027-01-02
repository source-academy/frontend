import { QueryCache, QueryClient } from '@tanstack/react-query';

import { isBackendError } from './commons/api/errors';
import { reportApiError } from './commons/api/showApiError';

const MAX_RETRIES = 3;

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: error => {
      if (isBackendError(error)) {
        reportApiError(error);
      }
    },
  }),
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      // The user is told at once when the backend fails
      retry: (failures, error) => !isBackendError(error) && failures < MAX_RETRIES,
      staleTime: 5 * 60 * 1000, // 5 minutes
    },
  },
});
