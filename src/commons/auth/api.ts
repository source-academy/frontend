import { apiClient } from '../api/apiClient';
import { send } from '../api/send';
import type {
  CourseConfiguration,
  CourseRegistration,
  Tokens,
  User,
} from '../application/types/SessionTypes';
import type { AssessmentConfiguration } from '../assessment/AssessmentTypes';

/** The course that the user is in. The three are all `null` for a user without one. */
type CourseOfUser = {
  courseRegistration: CourseRegistration | null;
  courseConfiguration: CourseConfiguration | null;
  assessmentConfigurations: AssessmentConfiguration[] | null;
};

/** Sent without tokens, as it is what gets them. */
export const logIn = async (
  code: string,
  provider: string,
  clientId?: string,
  redirectUri?: string,
): Promise<Tokens> => {
  const response = await send('auth/login', 'POST', {
    body: {
      code,
      provider,
      ...(clientId ? { client_id: clientId } : {}),
      ...(redirectUri ? { redirect_uri: redirectUri } : {}),
    },
    withCredentials: true,
  });
  const tokens = await response.json();
  return { accessToken: tokens.access_token, refreshToken: tokens.refresh_token };
};

export const getUser = async () => apiClient.get<CourseOfUser & { user: User | null }>('user');

export const getLatestViewedCourse = async () =>
  apiClient.get<CourseOfUser>('user/latest_viewed_course');

export const updateLatestViewedCourse = async (courseId: number) =>
  apiClient.putForStatus('user/latest_viewed_course', { courseId });
