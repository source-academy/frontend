import { cloneDeep } from 'lodash-es';
import type { SagaIterator } from 'redux-saga';
import { call, put, select, takeEvery } from 'redux-saga/effects';
import { coursePaths } from 'src/commons/navigation/coursePaths';

import SessionActions from '../application/actions/SessionActions';
import { type OverallState } from '../application/ApplicationTypes';
import type { Tokens } from '../application/types/SessionTypes';
import type { Question } from '../assessment/AssessmentTypes';
import { routerNavigate } from '../sagas/routerNavigate';
import { actions } from '../utils/ActionsHelper';
import { showSuccessMessage } from '../utils/notifications/NotificationsHelper';
import WorkspaceActions from '../workspace/WorkspaceActions';
import { mockAssessmentConfigurations, mockAssessments } from './AssessmentMocks';
import { mockCourseConfigurations, mockCourseRegistrations, mockUser } from './UserMocks';

// TODO(#4771): Removal/implementation pending on outcome of
// https://github.com/source-academy/frontend/issues/2974
export function* mockBackendSaga(): SagaIterator {
  yield takeEvery(
    SessionActions.fetchAuth.type,
    function* (action: ReturnType<typeof actions.fetchAuth>) {
      const tokens: Tokens = {
        accessToken: 'accessToken',
        refreshToken: 'refreshToken',
      };

      yield put(actions.setTokens(tokens));
      yield mockGetUserAndCourse();
      const courseId: number = yield select((state: OverallState) => state.session.courseId!);
      yield routerNavigate(coursePaths(courseId).course);
    },
  );

  const mockGetUserAndCourse = function* () {
    const user = cloneDeep(mockUser);
    const courseRegistration = cloneDeep(mockCourseRegistrations[0]);
    const courseConfiguration = cloneDeep(mockCourseConfigurations[0]);
    const assessmentConfigurations = cloneDeep(mockAssessmentConfigurations[0]);
    yield put(actions.setUser(user));
    yield put(actions.setCourseRegistration(courseRegistration));
    yield put(actions.setCourseConfiguration(courseConfiguration));
    yield put(actions.setAssessmentConfigurations(assessmentConfigurations));
  };

  yield takeEvery(SessionActions.fetchUserAndCourse.type, mockGetUserAndCourse);

  yield takeEvery(SessionActions.fetchCourseConfig.type, function* () {
    const courseConfiguration = cloneDeep(mockCourseConfigurations[0]);
    yield put(actions.setCourseConfiguration(courseConfiguration));
  });

  // Mirrors AdminPanelSaga's changeDefaultLanguage handler (Ground Control's "Default language"
  // selector), minus the network round-trip - lets that control be exercised against the mock
  // backend instead of silently no-oping.
  yield takeEvery(
    WorkspaceActions.changeDefaultLanguage.type,
    function* (action: ReturnType<typeof WorkspaceActions.changeDefaultLanguage>) {
      yield put(actions.setCourseConfiguration({ sourceChapter: action.payload.sourceChapter }));
      yield call(showSuccessMessage, 'Updated successfully!', 1000);
    },
  );

  yield takeEvery(
    SessionActions.fetchAssessment.type,
    function* (action: ReturnType<typeof actions.fetchAssessment>) {
      const { assessmentId: id } = action.payload;
      const assessment = mockAssessments[id - 1];
      yield put(actions.updateAssessment(cloneDeep(assessment)));
    },
  );

  yield takeEvery(
    SessionActions.submitAnswer.type,
    function* (action: ReturnType<typeof actions.submitAnswer>): any {
      const questionId = action.payload.id;
      const answer = action.payload.answer;
      // Now, update the answer for the question in the assessment in the store
      const assessmentId = yield select(
        (state: OverallState) => state.workspaces.assessment.currentAssessment!,
      );
      const assessment = yield select(
        (state: OverallState) => state.session.assessments[assessmentId],
      );
      // Kept in the mock data too, for a later fetch
      const saved = mockAssessments[assessmentId - 1]?.questions.find(q => q.id === questionId);
      if (saved) {
        saved.answer = answer;
      }
      const newQuestions = assessment.questions.map((question: Question) =>
        question.id === questionId ? { ...question, answer } : question,
      );
      const newAssessment = {
        ...assessment,
        questions: newQuestions,
      };
      yield put(actions.updateAssessment(newAssessment));
      yield put(actions.updateSaveStatus('assessment', 'saved'));
      return yield put(actions.updateHasUnsavedChanges('assessment', false));
    },
  );

  yield takeEvery(
    SessionActions.updateLatestViewedCourse.type,
    function* (action: ReturnType<typeof actions.updateLatestViewedCourse>) {
      const { courseId } = action.payload;
      const idx = courseId - 1; // zero-indexed

      const courseConfiguration = cloneDeep(mockCourseConfigurations[idx]);
      yield put(actions.setCourseConfiguration(courseConfiguration));
      yield put(actions.setAssessmentConfigurations(cloneDeep(mockAssessmentConfigurations[idx])));
      yield put(actions.setCourseRegistration(cloneDeep(mockCourseRegistrations[idx])));
      yield call(showSuccessMessage, `Switched to ${courseConfiguration.courseName}!`, 5000);
    },
  );

  yield takeEvery(
    SessionActions.updateCourseConfig.type,
    function* (action: ReturnType<typeof actions.updateCourseConfig>) {
      const courseConfig = action.payload;

      yield put(actions.setCourseConfiguration(courseConfig));
      yield call(showSuccessMessage, 'Updated successfully!', 1000);
    },
  );

  yield takeEvery(
    SessionActions.updateAssessmentConfigs.type,
    function* (action: ReturnType<typeof actions.updateAssessmentConfigs>): any {
      const assessmentConfig = action.payload;

      yield put(actions.setAssessmentConfigurations(assessmentConfig));
      yield call(showSuccessMessage, 'Updated successfully!', 1000);
    },
  );
}
