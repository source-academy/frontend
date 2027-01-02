import NotificationBadge from '../ui/notificationBadge/NotificationBadge';
import { filterNotificationsById } from './NotificationBadgeHelper';
import {
  type NotificationFilterFunction,
  type NotificationType,
  NotificationTypes,
} from './NotificationTypes';
import { useAcknowledgeNotifications } from './useAcknowledgeNotifications';
import { useNotificationsQuery } from './useNotificationsQuery';

type Props = {
  className?: string;
  disableHover?: boolean;
  large?: boolean;
  notificationFilter?: NotificationFilterFunction;
};

function notificationMessage(type: NotificationType) {
  switch (type) {
    case NotificationTypes.new:
      return 'This assessment is new.';
    case NotificationTypes.submitted:
      return 'This submission is new.';
    case NotificationTypes.unsubmitted:
      return 'This assessment has been unsubmitted.';
    case NotificationTypes.published_grading:
      return "This submission's grading has been published.";
    case NotificationTypes.unpublished_grading:
      return "This submission's grading has been unpublished.";
    case NotificationTypes.new_message:
      return 'There are new messages.';
    default:
      return 'Unknown notification';
  }
}

function SessionNotificationBadge({ notificationFilter, ...presentationProps }: Props) {
  const { data: notifications = [] } = useNotificationsQuery();
  const acknowledge = useAcknowledgeNotifications();
  const filtered = notificationFilter ? notificationFilter(notifications) : notifications;
  return (
    <NotificationBadge
      {...presentationProps}
      notifications={filtered.map(notification => ({
        id: notification.id,
        message: notificationMessage(notification.type),
      }))}
      onRemove={id => acknowledge(filterNotificationsById(id))}
    />
  );
}

export default SessionNotificationBadge;
