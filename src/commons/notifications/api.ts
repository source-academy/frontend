import { apiClient, coursePath } from '../api/apiClient';
import type { AssessmentType } from '../assessment/AssessmentTypes';
import type { Notification } from './NotificationTypes';

type NotificationResponse = Pick<Notification, 'id' | 'type'> & {
  assessment_id: number | null;
  assessment: { type: AssessmentType; title: string } | null;
  submission_id: number | null;
};

export const getNotifications = async (): Promise<Notification[]> => {
  const notifications = await apiClient.get<NotificationResponse[]>(coursePath('notifications'));
  return notifications.map(
    notification =>
      ({
        id: notification.id,
        type: notification.type,
        assessment_id: notification.assessment_id || undefined,
        assessment_type: notification.assessment?.type,
        assessment_title: notification.assessment?.title,
        submission_id: notification.submission_id || undefined,
      }) as Notification,
  );
};

export const acknowledgeNotifications = async (notificationIds: number[]) =>
  apiClient.postForStatus(coursePath('notifications/acknowledge'), { notificationIds });
