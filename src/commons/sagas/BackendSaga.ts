import type { ILanguageDefinition } from '@sourceacademy/language-directory/dist/types';
import type { SagaIterator } from 'redux-saga';
import { all, call, fork, put, select, take } from 'redux-saga/effects';
import DashboardActions from 'src/features/dashboard/DashboardActions';
import LanguageDirectoryActions from 'src/features/directory/LanguageDirectoryActions';
import { resolveLibraryLanguage } from 'src/features/directory/libraryLanguage';

import type { GradingSummary } from '../../features/dashboard/DashboardTypes';
import SessionActions from '../application/actions/SessionActions';
import { type OverallState } from '../application/ApplicationTypes';
import type { RouterState } from '../application/types/CommonsTypes';
import type {
  CourseConfiguration,
  CourseRegistration,
  Tokens,
  User,
} from '../application/types/SessionTypes';
import {
  type Assessment,
  type AssessmentConfiguration,
  type AssessmentOverview,
  AssessmentStatuses,
  type Question,
} from '../assessment/AssessmentTypes';
import type { Notification, NotificationFilterFunction } from '../notifications/NotificationTypes';
import { combineSagaHandlers } from '../redux/utils';
import { actions } from '../utils/ActionsHelper';
import { computeFrontendRedirectUri, getClientId, getDefaultProvider } from '../utils/AuthHelper';
import { showSuccessMessage, showWarningMessage } from '../utils/notifications/NotificationsHelper';
import WorkspaceActions from '../workspace/WorkspaceActions';
import type { WorkspaceLocation } from '../workspace/WorkspaceTypes';
import {
  checkAnswerLastModifiedAt,
  getAssessment,
  getAssessmentOverviews,
  getGradingSummary,
  getLatestCourseRegistrationAndConfiguration,
  getNotifications,
  getTotalXp,
  getUser,
  handleResponseError,
  postAcknowledgeNotifications,
  postAnswer,
  postAssessment,
  postAuth,
  putLatestViewedCourse,
} from './RequestsSaga';
import { safeTakeEvery as takeEvery } from './SafeEffects';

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

/** Which assessment's language was asked for last: an older one that waits for the directory must not apply. */
let assessmentLanguageRequest = 0;

/**
 * Assessment workspaces don't expose a language dropdown of their own — they share the same
 * global languageDirectory Redux slice the Playground dropdown writes to. Setting it here on
 * assessment load is what makes the assessment's Run/testcase-grading use the right language
 * instead of whatever was last selected in the Playground.
 *
 * The language is the one that the first question's library names by its language and evaluator
 * ids (assessments don't mix languages across their own questions); an older question has only a
 * chapter, which is a 1-based index into the language directory's array (see
 * libraryLanguage.ts) - not a separate assessment-level field.
 */

function* selectAssessmentLanguageSaga(
  assessment: Assessment,
  request: number = ++assessmentLanguageRequest,
): Generator<any, void, any> {
  const languages: ILanguageDefinition[] = yield select(
    (state: OverallState) => state.languageDirectory.languages,
  );
  const library = assessment.questions[0]?.library;

  if (languages.length === 0) {
    // The language directory has not loaded yet, and the assessment must not lose its language to
    // that: the ids and the chapter are looked up in the directory, so wait for it, and then select
    // exactly what the question names (a name that the directory lacks clears the selection, and is
    // not replaced by another). An assessment opened since then has the say instead.
    yield fork(function* () {
      yield take(LanguageDirectoryActions.setLanguages.type);
      if (request === assessmentLanguageRequest) {
        yield call(selectAssessmentLanguageSaga, assessment, request);
      }
    });
    return;
  }

  const derived = resolveLibraryLanguage(languages, library);

  if (!derived) {
    // Otherwise a prior assessment's selection would leak into this one.
    yield put(LanguageDirectoryActions.clearSelectedLanguage());
    return;
  }
  yield put(LanguageDirectoryActions.setSelectedLanguage(derived.languageId));
  yield put(LanguageDirectoryActions.setSelectedEvaluator(derived.evaluatorId));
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
  [SessionActions.fetchAssessmentOverviews.type]: function* () {
    const tokens: Tokens = yield selectTokens();

    const assessmentOverviews: AssessmentOverview[] | null = yield call(
      getAssessmentOverviews,
      tokens,
    );
    if (assessmentOverviews) {
      yield put(actions.updateAssessmentOverviews(assessmentOverviews));
    }
  },
  [SessionActions.fetchTotalXp.type]: function* () {
    const tokens: Tokens = yield selectTokens();

    const res: { totalXp: number } = yield call(getTotalXp, tokens);
    if (res) {
      yield put(actions.updateTotalXp(res.totalXp));
    }
  },
  [SessionActions.fetchTotalXpAdmin.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();

    const courseRegId = action.payload;

    const res: { totalXp: number } = yield call(getTotalXp, tokens, courseRegId);
    if (res) {
      yield put(actions.updateTotalXp(res.totalXp));
    }
  },
  [SessionActions.fetchAssessment.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();

    const { assessmentId, assessmentPassword } = action.payload;

    const assessment: Assessment | null = yield call(
      getAssessment,
      assessmentId,
      tokens,
      undefined,
      assessmentPassword,
    );
    if (assessment) {
      yield put(actions.updateAssessment(assessment));
      yield call(selectAssessmentLanguageSaga, assessment);
    }
  },
  [SessionActions.fetchAssessmentAdmin.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();

    const { assessmentId, courseRegId } = action.payload;

    const assessment: Assessment | null = yield call(
      getAssessment,
      assessmentId,
      tokens,
      courseRegId,
    );
    if (assessment) {
      yield put(actions.updateAssessment(assessment));
      yield call(selectAssessmentLanguageSaga, assessment);
    }
  },
  [SessionActions.submitAnswer.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const questionId = action.payload.id;
    const answer = action.payload.answer;

    const resp: Response | null = yield call(postAnswer, questionId, answer, tokens);
    if (!resp || !resp.ok) {
      yield put(WorkspaceActions.updateSaveStatus('assessment', 'saveFailed'));
      return yield handleResponseError(resp);
    }

    // Now, update the answer for the question in the assessment in the store
    const assessmentId: number = yield select(
      (state: OverallState) => state.workspaces.assessment.currentAssessment!,
    );
    const assessment: any = yield select(
      (state: OverallState) => state.session.assessments[assessmentId],
    );
    const newQuestions = assessment.questions.slice().map((question: Question) => {
      if (question.id === questionId) {
        return { ...question, answer };
      }
      return question;
    });
    const newAssessment = {
      ...assessment,
      questions: newQuestions,
    };

    yield put(actions.updateAssessment(newAssessment));
    yield put(actions.updateHasUnsavedChanges('assessment' as WorkspaceLocation, false));
    return yield put(WorkspaceActions.updateSaveStatus('assessment', 'saved'));
  },
  [SessionActions.checkAnswerLastModifiedAt.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const questionId = action.payload.id;
    const lastModifiedAt = action.payload.lastModifiedAt;
    const saveAnswer = action.payload.saveAnswer;

    const resp: boolean | null = yield call(
      checkAnswerLastModifiedAt,
      questionId,
      lastModifiedAt,
      tokens,
    );
    saveAnswer(resp);
  },
  [SessionActions.submitAssessment.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const assessmentId = action.payload;

    const resp: Response | null = yield call(postAssessment, assessmentId, tokens);
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }

    yield call(showSuccessMessage, 'Submitted!', 2000);

    // Now, update the status of the assessment overview in the store
    const overviews: AssessmentOverview[] = yield select(
      (state: OverallState) => state.session.assessmentOverviews,
    );
    const newOverviews = overviews.map(overview => {
      if (overview.id === assessmentId) {
        return { ...overview, status: AssessmentStatuses.submitted };
      }
      return overview;
    });

    return yield put(actions.updateAssessmentOverviews(newOverviews));
  },
});

const newBackendSagaTwo = combineSagaHandlers({
  [SessionActions.fetchNotifications.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const notifications: Notification[] = yield call(getNotifications, tokens);

    yield put(actions.updateNotifications(notifications));
  },
  [SessionActions.acknowledgeNotifications.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const notificationFilter: NotificationFilterFunction | undefined = action.payload.withFilter;
    const notifications: Notification[] = yield select(
      (state: OverallState) => state.session.notifications,
    );

    let notificationsToAcknowledge = notifications;

    if (notificationFilter) {
      notificationsToAcknowledge = notificationFilter(notifications);
    }

    if (notificationsToAcknowledge.length === 0) {
      return;
    }

    const ids = notificationsToAcknowledge.map(n => n.id);
    const newNotifications: Notification[] = notifications.filter(
      notification => !ids.includes(notification.id),
    );

    yield put(actions.updateNotifications(newNotifications));

    const resp: Response | null = yield call(postAcknowledgeNotifications, tokens, ids);
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }
  },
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

function* oldBackendSagaThree(): SagaIterator {
  yield takeEvery(
    DashboardActions.fetchGroupGradingSummary.type,
    function* (action: ReturnType<typeof actions.fetchGroupGradingSummary>) {
      const tokens: Tokens = yield selectTokens();

      const groupOverviews: GradingSummary | null = yield call(getGradingSummary, tokens);
      if (groupOverviews) {
        yield put(actions.updateGroupGradingSummary(groupOverviews));
      }
    },
  );
}

function* BackendSaga(): SagaIterator {
  yield all([fork(newBackendSagaOne), fork(newBackendSagaTwo), fork(oldBackendSagaThree)]);
}

export default BackendSaga;
