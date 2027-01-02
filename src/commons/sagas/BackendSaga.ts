import type { SagaIterator } from 'redux-saga';
import { all, call, fork, put, select } from 'redux-saga/effects';

import SessionActions from '../application/actions/SessionActions';
import { type OverallState } from '../application/ApplicationTypes';
import type { RouterState } from '../application/types/CommonsTypes';
import type {
  CourseConfiguration,
  CourseRegistration,
  Tokens,
  User,
} from '../application/types/SessionTypes';
import { type AssessmentConfiguration } from '../assessment/AssessmentTypes';
import { combineSagaHandlers } from '../redux/utils';
import { actions } from '../utils/ActionsHelper';
import { computeFrontendRedirectUri, getClientId, getDefaultProvider } from '../utils/AuthHelper';
import { showSuccessMessage, showWarningMessage } from '../utils/notifications/NotificationsHelper';
import {
  getLatestCourseRegistrationAndConfiguration,
  getUser,
  handleResponseError,
  postAuth,
  putLatestViewedCourse,
} from './RequestsSaga';

export function selectTokens() {
  return select((state: OverallState) => ({
    accessToken: state.session.accessToken,
    refreshToken: state.session.refreshToken,
  }));
}

function selectRouter() {
  return select((state: OverallState) => state.router);
}
export function* routerNavigate(path: string) {
  const router: RouterState = yield selectRouter();
  return router?.navigate(path);
}

const newBackendSagaOne = combineSagaHandlers({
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

    const tokens: Tokens | null = yield call(postAuth, code, providerId, clientId, redirectUrl);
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
    const tokens: Tokens = yield selectTokens();

    // Note: courseRegistration, courseConfiguration and assessmentConfigurations
    // are either all null OR all not null
    const {
      user,
      courseRegistration,
      courseConfiguration,
      assessmentConfigurations,
    }: {
      user: User | null;
      courseRegistration: CourseRegistration | null;
      courseConfiguration: CourseConfiguration | null;
      assessmentConfigurations: AssessmentConfiguration[] | null;
    } = yield call(getUser, tokens);

    if (!user) {
      return;
    }

    yield put(actions.setUser(user));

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
});

const newBackendSagaTwo = combineSagaHandlers({
  [SessionActions.updateLatestViewedCourse.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const { courseId } = action.payload;

    const resp: Response | null = yield call(putLatestViewedCourse, tokens, courseId);
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }

    const {
      courseRegistration,
      courseConfiguration,
      assessmentConfigurations,
    }: {
      courseRegistration: CourseRegistration | null;
      courseConfiguration: CourseConfiguration | null;
      assessmentConfigurations: AssessmentConfiguration[] | null;
    } = yield call(getLatestCourseRegistrationAndConfiguration, tokens);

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

function* BackendSaga(): SagaIterator {
  yield all([fork(newBackendSagaOne), fork(newBackendSagaTwo)]);
}

export default BackendSaga;
