import type { ILanguageDefinition } from '@sourceacademy/language-directory/dist/types';
import { call, fork, put, select, take } from 'redux-saga/effects';
import SessionActions from 'src/commons/application/actions/SessionActions';
import type { OverallState } from 'src/commons/application/ApplicationTypes';
import type { Tokens } from 'src/commons/application/types/SessionTypes';
import {
  type Assessment,
  type AssessmentOverview,
  AssessmentStatuses,
  type Question,
} from 'src/commons/assessment/AssessmentTypes';
import { combineSagaHandlers } from 'src/commons/redux/utils';
import { selectTokens } from 'src/commons/sagas/BackendSaga';
import {
  checkAnswerLastModifiedAt,
  getAssessment,
  getAssessmentOverviews,
  handleResponseError,
  postAnswer,
  postAssessment,
} from 'src/commons/sagas/RequestsSaga';
import { actions } from 'src/commons/utils/ActionsHelper';
import { showSuccessMessage } from 'src/commons/utils/notifications/NotificationsHelper';
import WorkspaceActions from 'src/commons/workspace/WorkspaceActions';
import type { WorkspaceLocation } from 'src/commons/workspace/WorkspaceTypes';
import LanguageDirectoryActions from 'src/features/directory/LanguageDirectoryActions';
import { resolveLibraryLanguage } from 'src/features/directory/libraryLanguage';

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

const AssessmentsSaga = combineSagaHandlers({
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

export default AssessmentsSaga;
