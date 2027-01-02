import { call, put, select } from 'redux-saga/effects';
import { queryClient } from 'src/queryClient';

import { reportApiError, showApiError } from '../api/showApiError';
import { toResponse } from '../api/toResponse';
import SessionActions from '../application/actions/SessionActions';
import { type OverallState } from '../application/ApplicationTypes';
import type { Tokens } from '../application/types/SessionTypes';
import { combineSagaHandlers } from '../redux/utils';
import { handleResponseError } from '../sagas/handleResponseError';
import { routerNavigate } from '../sagas/routerNavigate';
import { actions } from '../utils/ActionsHelper';
import { computeFrontendRedirectUri, getClientId, getDefaultProvider } from '../utils/AuthHelper';
import { showSuccessMessage, showWarningMessage } from '../utils/notifications/NotificationsHelper';
import { getLatestViewedCourse, getUser, logIn, updateLatestViewedCourse } from './api';

const SessionSaga = combineSagaHandlers({
  [SessionActions.fetchAuth.type]: function* (action): any {
    const { code, providerId: payloadProviderId } = action.payload;
    const isVscode: boolean = yield select((state: OverallState) => state.vscode.isVscode);

    const providerId = payloadProviderId || (getDefaultProvider() || [null])[0];
    if (!providerId) {
      yield call(
        showWarningMessage,
        'Could not log in; invalid provider or no providers configured.',
      );
      return yield routerNavigate('/');
    }

    const clientId = getClientId(providerId);
    const redirectUrl = computeFrontendRedirectUri(providerId, isVscode);

    const tokens: Tokens | null = yield call(() =>
      logIn(code, providerId, clientId, redirectUrl).catch(error =>
        reportApiError(error, 'Could not login. Please contact the module administrator.'),
      ),
    );
    if (!tokens) {
      return yield routerNavigate('/');
    }
    yield put(actions.setTokens(tokens));
    yield put(actions.fetchUserAndCourse());
    /**
     * NOTE: Navigation logic is now handled in <Login /> component.
     * - Due to route hoisting in react-router v6, which requires us to declare routes at the top level,
     *   we need to rerender the router to include Academy routes when the user logs in, which occurs in ApplicationWrapper.tsx.
     * - However, the current router instance we have access to HERE in this saga via `routerNavigate` is the old router instance.
     * - Thus handling navigation in <Login /> allows us to directly access the latest router via `useNavigate`.
     */
  },
  [SessionActions.fetchUserAndCourse.type]: function* (action) {
    // Note: courseRegistration, courseConfiguration and assessmentConfigurations
    // are either all null OR all not null
    const response: Awaited<ReturnType<typeof getUser>> | null = yield call(() =>
      getUser().catch(showApiError),
    );
    if (!response?.user) {
      return;
    }
    const { user, courseRegistration, courseConfiguration, assessmentConfigurations } = response;

    const previousUserId: number | undefined = yield select(
      (state: OverallState) => state.session.userId,
    );
    yield put(actions.setUser(user));
    if (previousUserId !== undefined && previousUserId !== user.userId) {
      // A login that replaces another leaves behind what was fetched for the other user
      yield call(() => queryClient.resetQueries());
    }

    // Handle case where user does not have a latest viewed course in the backend
    // but is enrolled in some course (this happens occationally due to e.g. removal from a course)
    if (courseConfiguration === null && user.courses.length > 0) {
      yield put(actions.updateLatestViewedCourse(user.courses[0].courseId));
    }

    if (courseRegistration && courseConfiguration && assessmentConfigurations) {
      yield put(actions.setCourseRegistration(courseRegistration));
      yield put(actions.setCourseConfiguration(courseConfiguration));
      yield put(actions.setAssessmentConfigurations(assessmentConfigurations));
    }
  },
  [SessionActions.updateLatestViewedCourse.type]: function* (action) {
    const { courseId } = action.payload;

    const resp: Response | null = yield call(() => toResponse(updateLatestViewedCourse(courseId)));
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }

    const course: Awaited<ReturnType<typeof getLatestViewedCourse>> | null = yield call(() =>
      getLatestViewedCourse().catch(showApiError),
    );
    const { courseRegistration, courseConfiguration, assessmentConfigurations } = course ?? {};

    if (!courseRegistration || !courseConfiguration || !assessmentConfigurations) {
      yield call(showWarningMessage, `Failed to load course!`);
      return yield routerNavigate('/welcome');
    }

    yield put(actions.setCourseConfiguration(courseConfiguration));
    yield put(actions.setAssessmentConfigurations(assessmentConfigurations));
    yield put(actions.setCourseRegistration(courseRegistration));

    yield call(showSuccessMessage, `Switched to ${courseConfiguration.courseName}!`, 5000);
  },
});

export default SessionSaga;
