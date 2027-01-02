import { call } from 'redux-saga/effects';
import { BRIEF_NOTIFICATION_TIMEOUT_MS } from 'src/commons/utils/notifications/notificationConstants';

import type { GradingSummary } from '../../features/dashboard/DashboardTypes';
import { store } from '../application/store';
import type {
  CourseConfiguration,
  CourseRegistration,
  Tokens,
  User,
} from '../application/types/SessionTypes';
import type { AssessmentConfiguration } from '../assessment/AssessmentTypes';
import Constants from '../utils/Constants';
import { showWarningMessage } from '../utils/notifications/NotificationsHelper';
import { request } from '../utils/RequestHelper';

/**
 * GET /
 * (health check)
 */
export const getHealth = async (): Promise<Response | null> => {
  const resp = await request('', 'GET', {}, Constants.backendUrl);
  return resp;
};

/**
 * POST /auth/login
 */
export const postAuth = async (
  code: string,
  providerId: string,
  clientId?: string,
  redirectUri?: string,
): Promise<Tokens | null> => {
  const resp = await request('auth/login', 'POST', {
    body: {
      code,
      provider: providerId,
      ...(clientId ? { client_id: clientId } : {}),
      ...(redirectUri ? { redirect_uri: redirectUri } : {}),
    },
    errorMessage: 'Could not login. Please contact the module administrator.',
    withCredentials: true,
  });
  if (!resp) {
    return null;
  }
  const tokens = await resp.json();
  return {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
  };
};

/**
 * GET /user
 */
export const getUser = async (
  tokens: Tokens,
): Promise<{
  user: User | null;
  courseRegistration: CourseRegistration | null;
  courseConfiguration: CourseConfiguration | null;
  assessmentConfigurations: AssessmentConfiguration[] | null;
}> => {
  const resp = await request('user', 'GET', {
    ...tokens,
  });
  if (!resp || !resp.ok) {
    return {
      user: null,
      courseRegistration: null,
      courseConfiguration: null,
      assessmentConfigurations: null,
    };
  }

  return await resp.json();
};

/**
 * GET /user/latest_viewed_course
 */
export const getLatestCourseRegistrationAndConfiguration = async (
  tokens: Tokens,
): Promise<{
  courseRegistration: CourseRegistration | null;
  courseConfiguration: CourseConfiguration | null;
  assessmentConfigurations: AssessmentConfiguration[] | null;
}> => {
  const resp = await request('user/latest_viewed_course', 'GET', {
    ...tokens,
  });
  if (!resp || !resp.ok) {
    return {
      courseRegistration: null,
      courseConfiguration: null,
      assessmentConfigurations: null,
    };
  }

  return await resp.json();
};

/**
 * PUT /user/latest_viewed_course
 */
export const putLatestViewedCourse = async (
  tokens: Tokens,
  courseId: number,
): Promise<Response | null> => {
  const resp = await request(`user/latest_viewed_course`, 'PUT', {
    ...tokens,
    body: { courseId: courseId },
    noHeaderAccept: true,
  });

  return resp;
};

/**
 * GET /courses/{courseId}/user/total_xp
 */
export const getTotalXp = async (tokens: Tokens, courseRegId?: number): Promise<number | null> => {
  let resp;
  if (courseRegId !== undefined) {
    // If courseRegId is provided, get the total XP of a specific student
    resp = await request(`${courseId()}/admin/users/${courseRegId}/total_xp`, 'GET', {
      ...tokens,
    });
  } else {
    // Otherwise, get the total XP of the current user
    resp = await request(`${courseId()}/user/total_xp`, 'GET', {
      ...tokens,
    });
  }

  if (!resp || !resp.ok) {
    return null; // invalid accessToken _and_ refreshToken
  }
  const totalXp = await resp.json();
  return totalXp;
};

/**
 * GET /courses/{courseId}/admin/grading/summary
 */
export const getGradingSummary = async (tokens: Tokens): Promise<GradingSummary | null> => {
  const resp = await request(`${courseId()}/admin/grading/summary`, 'GET', {
    ...tokens,
  });
  if (!resp || !resp.ok) {
    return null;
  }

  return await resp.json();
};

/**
 * Handles display of warning notifications for failed HTTP requests, i.e. those with no response
 * or a HTTP error status code (not 2xx).
 *
 * @param {(Response|null)} resp Result of the failed HTTP request
 */
export function* handleResponseError(resp: Response | null): any {
  // Default: check if the response is null
  if (!resp) {
    yield call(showWarningMessage, "Couldn't reach our servers. Are you online?");
    return;
  }

  let respText = yield resp.text();

  if (respText.length > 100 && resp.status) {
    // This happens when error is not properly handled in backend
    // Hence returning status code instead for bug reporting
    respText = `Something went wrong (got ${resp.status} response)`;
  }

  yield call(showWarningMessage, respText);
}

const courseId: () => string = () => {
  const id = store.getState().session.courseId;
  if (id) {
    return `courses/${id}`;
  } else {
    // TODO(#4768): Rewrite this logic
    showWarningMessage(`No course selected!`, BRIEF_NOTIFICATION_TIMEOUT_MS);
    throw new Error(`No course selected`);
  }
};
