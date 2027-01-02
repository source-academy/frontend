import { useMutation, useQueryClient } from '@tanstack/react-query';

import { showChangeError } from '../api/showApiError';
import { useSession } from '../hooks/useSession';
import Constants from '../utils/Constants';
import { acknowledgeNotifications } from './api';
import type { Notification, NotificationFilterFunction } from './NotificationTypes';
import { notificationQueries } from './queries';

/**
 * Dismisses the notifications that the filter selects. They are gone at once, and stay so until the
 * next fetch when the backend refuses.
 */
export function useAcknowledgeNotifications() {
  const queryClient = useQueryClient();
  const { courseId } = useSession();
  return useMutation({
    mutationFn: async (select: NotificationFilterFunction) => {
      const { queryKey } = notificationQueries.list(courseId);
      const ids = select(queryClient.getQueryData<Notification[]>(queryKey) ?? []).map(n => n.id);
      if (ids.length === 0) {
        return;
      }
      // The answer to a fetch under way would bring them back
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<Notification[]>(queryKey, notifications =>
        notifications?.filter(({ id }) => !ids.includes(id)),
      );
      if (Constants.useBackend) {
        await acknowledgeNotifications(ids);
      }
    },
    onError: showChangeError,
  }).mutate;
}
