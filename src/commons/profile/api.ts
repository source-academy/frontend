import { apiClient, coursePath } from '../api/apiClient';
import { totalXpSchema } from './schemas';

/** The XP of the user, or of the student with `courseRegId`. */
export async function getTotalXp(courseRegId?: number): Promise<number> {
  const path = courseRegId === undefined ? 'user/total_xp' : `admin/users/${courseRegId}/total_xp`;
  return (await apiClient.getValidated(coursePath(path), totalXpSchema)).totalXp;
}
