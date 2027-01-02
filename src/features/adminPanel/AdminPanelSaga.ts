import { call, put, select } from 'redux-saga/effects';
import SessionActions from 'src/commons/application/actions/SessionActions';
import { type OverallState, Role } from 'src/commons/application/ApplicationTypes';
import type {
  AdminPanelCourseRegistration,
  CourseConfiguration,
  CourseRegistration,
  Tokens,
  UpdateCourseConfiguration,
  User,
} from 'src/commons/application/types/SessionTypes';
import type { AssessmentConfiguration } from 'src/commons/assessment/AssessmentTypes';
import { coursePaths } from 'src/commons/navigation/coursePaths';
import { combineSagaHandlers } from 'src/commons/redux/utils';
import { routerNavigate, selectTokens } from 'src/commons/sagas/BackendSaga';
import {
  getAssessmentConfigs,
  getCourseConfig,
  getUser,
  getUserCourseRegistrations,
  handleResponseError,
  postCreateCourse,
  putAssessmentConfigs,
  putCourseConfig,
  putCourseResearchAgreement,
  putNewUsers,
  putUserRole,
  removeAssessmentConfig,
  removeUserCourseRegistration,
} from 'src/commons/sagas/RequestsSaga';
import { actions } from 'src/commons/utils/ActionsHelper';
import { BRIEF_NOTIFICATION_TIMEOUT_MS } from 'src/commons/utils/notifications/notificationConstants';
import {
  showSuccessMessage,
  showWarningMessage,
} from 'src/commons/utils/notifications/NotificationsHelper';
import WorkspaceActions from 'src/commons/workspace/WorkspaceActions';
import AcademyActions from 'src/features/academy/AcademyActions';

import type { UsernameRoleGroup } from './subcomponents/AddUserPanel';

const AdminPanelSaga = combineSagaHandlers({
  [SessionActions.fetchCourseConfig.type]: function* () {
    const tokens: Tokens = yield selectTokens();
    const { config }: { config: CourseConfiguration | null } = yield call(getCourseConfig, tokens);
    if (config) {
      yield put(actions.setCourseConfiguration(config));
    }
  },
  [WorkspaceActions.changeDefaultLanguage.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const { sourceChapter } = action.payload;

    const resp: Response | null = yield call(putCourseConfig, tokens, { sourceChapter });
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }

    yield put(actions.setCourseConfiguration({ sourceChapter }));
    yield call(showSuccessMessage, 'Updated successfully!', BRIEF_NOTIFICATION_TIMEOUT_MS);
  },
  [SessionActions.updateCourseConfig.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const courseConfig: UpdateCourseConfiguration = action.payload;
    const selectCourseId = (state: OverallState) => state.session.courseId;
    const courseId: number | undefined = yield select(selectCourseId);

    const resp: Response | null = yield call(putCourseConfig, tokens, courseConfig);
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }

    // The response may arrive after the user has moved to another course.
    if (courseId === (yield select(selectCourseId))) {
      yield put(actions.setCourseConfiguration(courseConfig));
    }
    yield call(showSuccessMessage, 'Updated successfully!', BRIEF_NOTIFICATION_TIMEOUT_MS);
  },
  [SessionActions.fetchAssessmentConfigs.type]: function* () {
    const tokens: Tokens = yield selectTokens();

    const assessmentConfigs: AssessmentConfiguration[] | null = yield call(
      getAssessmentConfigs,
      tokens,
    );
    if (assessmentConfigs) {
      yield put(actions.setAssessmentConfigurations(assessmentConfigs));
    }
  },
  [SessionActions.updateAssessmentConfigs.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const assessmentConfigs: AssessmentConfiguration[] = action.payload;

    const resp: Response | null = yield call(putAssessmentConfigs, tokens, assessmentConfigs);
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }

    const updatedAssessmentConfigs: AssessmentConfiguration[] | null = yield call(
      getAssessmentConfigs,
      tokens,
    );

    if (updatedAssessmentConfigs) {
      yield put(actions.setAssessmentConfigurations(updatedAssessmentConfigs));
    }
    yield call(showSuccessMessage, 'Updated successfully!', BRIEF_NOTIFICATION_TIMEOUT_MS);
  },
  [SessionActions.deleteAssessmentConfig.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const assessmentConfig: AssessmentConfiguration = action.payload;

    const resp: Response | null = yield call(removeAssessmentConfig, tokens, assessmentConfig);
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }
  },
  [SessionActions.fetchAdminPanelCourseRegistrations.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();

    const courseRegistrations: AdminPanelCourseRegistration[] | null = yield call(
      getUserCourseRegistrations,
      tokens,
    );
    if (courseRegistrations) {
      yield put(actions.setAdminPanelCourseRegistrations(courseRegistrations));
    }
  },
  [AcademyActions.createCourse.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const courseConfig: UpdateCourseConfiguration = action.payload;

    const resp: Response | null = yield call(postCreateCourse, tokens, courseConfig);
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }

    const {
      user,
      courseRegistration,
      courseConfiguration,
    }: {
      user: User | null;
      courseRegistration: CourseRegistration | null;
      courseConfiguration: CourseConfiguration | null;
      assessmentConfigurations: AssessmentConfiguration[] | null;
    } = yield call(getUser, tokens);

    if (!user || !courseRegistration || !courseConfiguration) {
      return yield showWarningMessage('An error occurred. Please try again.');
    }

    /**
     * setUser updates the Dropdown course selection menu with the updated courses
     *
     * Setting the role here handles an edge case where a user creates his first ever course.
     * Without it, the history.push below would not work as the /courses routes will not be rendered
     * (see Application.tsx)
     */
    yield put(actions.setUser(user));
    yield put(actions.setCourseRegistration({ role: Role.Student }));

    const placeholderAssessmentConfig: AssessmentConfiguration[] = [
      {
        type: 'Missions',
        assessmentConfigId: -1,
        isManuallyGraded: true,
        isGradingAutoPublished: false,
        displayInDashboard: true,
        isMinigame: false,
        hoursBeforeEarlyXpDecay: 0,
        hasTokenCounter: false,
        hasVotingFeatures: false,
        earlySubmissionXp: 0,
        isAutosaveEnabled: true,
      },
    ];

    const resp1: Response | null = yield call(
      putAssessmentConfigs,
      tokens,
      placeholderAssessmentConfig,
      courseRegistration.courseId,
    );
    if (!resp1 || !resp1.ok) {
      return yield handleResponseError(resp);
    }

    yield call(showSuccessMessage, 'Successfully created your new course!');
    yield routerNavigate(coursePaths(courseRegistration.courseId).course);
  },
  [AcademyActions.addNewUsersToCourse.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const { users, provider }: { users: UsernameRoleGroup[]; provider: string } = action.payload;

    const resp: Response | null = yield call(putNewUsers, tokens, users, provider);
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }

    yield put(actions.fetchAdminPanelCourseRegistrations());
    yield call(showSuccessMessage, 'Users added!');
  },
  [SessionActions.updateCourseResearchAgreement.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const { agreedToResearch } = action.payload;

    const resp: Response | null = yield call(putCourseResearchAgreement, tokens, agreedToResearch);
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }

    yield put(actions.setCourseRegistration({ agreedToResearch }));
    yield call(showSuccessMessage, 'Research preference saved!');
  },
  [SessionActions.updateUserRole.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const { courseRegId, role }: { courseRegId: number; role: Role } = action.payload;

    const resp: Response | null = yield call(putUserRole, tokens, courseRegId, role);
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }

    yield put(actions.fetchAdminPanelCourseRegistrations());
    yield call(showSuccessMessage, 'Role updated!');
  },
  [SessionActions.deleteUserCourseRegistration.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const { courseRegId }: { courseRegId: number } = action.payload;

    const resp: Response | null = yield call(removeUserCourseRegistration, tokens, courseRegId);
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }

    yield put(actions.fetchAdminPanelCourseRegistrations());
    yield call(showSuccessMessage, 'User deleted!');
  },
});

export default AdminPanelSaga;
