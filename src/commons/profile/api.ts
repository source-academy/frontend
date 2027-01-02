import { apiClient, coursePath } from '../api/apiClient';

/** The XP of the user, or of the student with `courseRegId`. */
export const getTotalXp = async (courseRegId?: number) =>
  apiClient.get<{ totalXp: number }>(
    coursePath(courseRegId === undefined ? 'user/total_xp' : `admin/users/${courseRegId}/total_xp`),
  );
