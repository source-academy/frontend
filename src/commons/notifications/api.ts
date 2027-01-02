import { z } from 'zod';

import { apiClient, coursePath } from '../api/apiClient';
import type { Notification } from './NotificationTypes';
import { notificationSchema } from './schemas';

export const getNotifications = async (): Promise<Notification[]> =>
  apiClient.getValidated(coursePath('notifications'), z.array(notificationSchema));

export const acknowledgeNotifications = async (notificationIds: number[]) =>
  apiClient.postForStatus(coursePath('notifications/acknowledge'), { notificationIds });
