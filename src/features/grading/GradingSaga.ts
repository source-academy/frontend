import { call, put, select } from 'redux-saga/effects';
import SessionActions from 'src/commons/application/actions/SessionActions';
import { type OverallState, Role } from 'src/commons/application/ApplicationTypes';
import type { Tokens } from 'src/commons/application/types/SessionTypes';
import { coursePaths } from 'src/commons/navigation/coursePaths';
import { permissionsFor } from 'src/commons/permissions/permissions';
import { combineSagaHandlers } from 'src/commons/redux/utils';
import { routerNavigate, selectTokens } from 'src/commons/sagas/BackendSaga';
import {
  getGrading,
  handleResponseError,
  postGrading,
  postReautogradeAnswer,
} from 'src/commons/sagas/RequestsSaga';
import { actions } from 'src/commons/utils/ActionsHelper';
import { HTTP_STATUS } from 'src/commons/utils/httpStatus';
import { BRIEF_NOTIFICATION_TIMEOUT_MS } from 'src/commons/utils/notifications/notificationConstants';
import {
  showSuccessMessage,
  showWarningMessage,
} from 'src/commons/utils/notifications/NotificationsHelper';

import type { GradingQuery, GradingQuestion } from './GradingTypes';

const GradingSaga = combineSagaHandlers({
  [SessionActions.fetchGrading.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const id = action.payload;

    const grading: GradingQuery | null = yield call(getGrading, id, tokens);
    if (grading) {
      yield put(actions.updateGrading(id, grading));
    }
  },
  [SessionActions.submitGrading.type]: sendGrade,
  [SessionActions.submitGradingAndContinue.type]: sendGradeAndContinue,
  [SessionActions.reautogradeAnswer.type]: function* (action) {
    const { submissionId, questionId } = action.payload;
    const tokens: Tokens = yield selectTokens();
    const resp: Response | null = yield call(
      postReautogradeAnswer,
      submissionId,
      questionId,
      tokens,
    );

    yield call(handleReautogradeResponse, resp);
  },
});

function* sendGrade(
  action:
    | ReturnType<typeof actions.submitGrading>
    | ReturnType<typeof actions.submitGradingAndContinue>,
): any {
  const role: Role = yield select((state: OverallState) => state.session.role!);
  if (!permissionsFor(role).canGrade) {
    return yield call(showWarningMessage, 'Only staff can submit answers.');
  }

  const { submissionId, questionId, xpAdjustment, comments } = action.payload;
  const tokens: Tokens = yield selectTokens();

  const resp: Response | null = yield call(
    postGrading,
    submissionId,
    questionId,
    xpAdjustment,
    tokens,
    comments,
  );
  if (!resp || !resp.ok) {
    return yield handleResponseError(resp);
  }

  yield call(showSuccessMessage, 'Submitted!', BRIEF_NOTIFICATION_TIMEOUT_MS);

  // Now, update the grade for the question in the Grading in the store
  const grading: GradingQuery = yield select(
    (state: OverallState) => state.session.gradings[submissionId],
  );
  const newGrading = grading.answers.map((gradingQuestion: GradingQuestion) =>
    gradingQuestion.question.id === questionId
      ? {
          ...gradingQuestion,
          grade: {
            xpAdjustment,
            xp: gradingQuestion.grade.xp,
            comments,
            gradedAt: new Date().toISOString(),
          },
        }
      : gradingQuestion,
  );

  yield put(
    actions.updateGrading(submissionId, {
      answers: newGrading,
      assessment: grading.assessment,
      enable_llm_grading: false,
    }),
  );
}

function* sendGradeAndContinue(action: ReturnType<typeof actions.submitGradingAndContinue>) {
  yield* sendGrade(action);

  const { submissionId } = action.payload;
  const [currentQuestion, courseId]: [number | undefined, number] = yield select(
    (state: OverallState) => [state.workspaces.grading.currentQuestion, state.session.courseId!],
  );

  /**
   * Move to next question for grading: this only works because the
   * SUBMIT_GRADING_AND_CONTINUE Redux action is currently only
   * used in the Grading Workspace
   *
   * If the questionId is out of bounds, GradingWorkspace redirects back to the grading overview
   */
  yield routerNavigate(coursePaths(courseId).grading(submissionId, (currentQuestion || 0) + 1));
}

function* handleReautogradeResponse(resp: Response | null): any {
  if (resp && resp.ok) {
    return yield call(showSuccessMessage, 'Autograde job queued successfully.');
  }

  if (resp && resp.status === HTTP_STATUS.BAD_REQUEST) {
    return yield call(showWarningMessage, 'Cannot reautograde non-submitted submission.');
  }

  return yield call(showWarningMessage, 'Failed to queue autograde job.');
}

export default GradingSaga;
