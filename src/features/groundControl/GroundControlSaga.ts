import type { SagaIterator } from 'redux-saga';
import { call, put } from 'redux-saga/effects';
import type { Tokens } from 'src/commons/application/types/SessionTypes';
import { selectTokens } from 'src/commons/sagas/BackendSaga';
import {
  deleteAssessment,
  handleResponseError,
  publishGradingAll,
  unpublishGradingAll,
  updateAssessment,
  uploadAssessment,
} from 'src/commons/sagas/RequestsSaga';
import { safeTakeEvery as takeEvery } from 'src/commons/sagas/SafeEffects';
import { actions } from 'src/commons/utils/ActionsHelper';
import { BRIEF_NOTIFICATION_TIMEOUT_MS } from 'src/commons/utils/notifications/notificationConstants';
import { showSuccessMessage } from 'src/commons/utils/notifications/NotificationsHelper';

import GroundControlActions from './GroundControlActions';

function* GroundControlSaga(): SagaIterator {
  yield takeEvery(
    GroundControlActions.changeDateAssessment.type,
    function* (action: ReturnType<typeof actions.changeDateAssessment>): any {
      const tokens: Tokens = yield selectTokens();
      const id = action.payload.id;
      const closeAt = action.payload.closeAt;
      const openAt = action.payload.openAt;

      const resp: Response | null = yield updateAssessment(id, { openAt, closeAt }, tokens);
      if (!resp || !resp.ok) {
        return yield handleResponseError(resp);
      }

      yield put(actions.fetchAssessmentOverviews());
      yield call(showSuccessMessage, 'Updated successfully!', BRIEF_NOTIFICATION_TIMEOUT_MS);
    },
  );

  yield takeEvery(
    GroundControlActions.changeTeamSizeAssessment.type,
    function* (action: ReturnType<typeof actions.changeTeamSizeAssessment>): any {
      const tokens: Tokens = yield selectTokens();
      const id = action.payload.id;
      const maxTeamSize = action.payload.maxTeamSize;

      const resp: Response | null = yield updateAssessment(id, { maxTeamSize }, tokens);
      if (!resp || !resp.ok) {
        return yield handleResponseError(resp);
      }

      yield put(actions.fetchAssessmentOverviews());
      yield call(
        showSuccessMessage,
        'Team size updated successfully!',
        BRIEF_NOTIFICATION_TIMEOUT_MS,
      );
    },
  );

  yield takeEvery(
    GroundControlActions.deleteAssessment.type,
    function* (action: ReturnType<typeof actions.deleteAssessment>): any {
      const tokens: Tokens = yield selectTokens();
      const id = action.payload;

      const resp: Response | null = yield deleteAssessment(id, tokens);
      if (!resp || !resp.ok) {
        return yield handleResponseError(resp);
      }

      yield put(actions.fetchAssessmentOverviews());
      yield call(showSuccessMessage, 'Deleted successfully!', BRIEF_NOTIFICATION_TIMEOUT_MS);
    },
  );

  yield takeEvery(
    GroundControlActions.publishAssessment.type,
    function* (action: ReturnType<typeof actions.publishAssessment>): any {
      const tokens: Tokens = yield selectTokens();
      const id = action.payload.id;
      const togglePublishTo = action.payload.togglePublishAssessmentTo;

      const resp: Response | null = yield updateAssessment(
        id,
        { isPublished: togglePublishTo },
        tokens,
      );
      if (!resp || !resp.ok) {
        return yield handleResponseError(resp);
      }

      yield put(actions.fetchAssessmentOverviews());

      if (togglePublishTo) {
        yield call(showSuccessMessage, 'Published successfully!', BRIEF_NOTIFICATION_TIMEOUT_MS);
      } else {
        yield call(showSuccessMessage, 'Unpublished successfully!', BRIEF_NOTIFICATION_TIMEOUT_MS);
      }
    },
  );

  yield takeEvery(
    GroundControlActions.uploadAssessment.type,
    function* (action: ReturnType<typeof actions.uploadAssessment>): any {
      const tokens: Tokens = yield selectTokens();
      const { file, forceUpdate, assessmentConfigId } = action.payload;

      const resp: Response | null = yield uploadAssessment(
        file,
        tokens,
        forceUpdate,
        assessmentConfigId,
      );
      if (!resp || !resp.ok) {
        return yield handleResponseError(resp);
      }

      const respText: string = yield resp.text();
      if (respText === 'OK') {
        yield call(showSuccessMessage, 'Uploaded successfully!', 2000);
      } else if (respText === 'Force Update OK') {
        yield call(showSuccessMessage, 'Assessment force updated successfully!', 2000);
      }

      yield put(actions.fetchAssessmentOverviews());
    },
  );

  yield takeEvery(
    GroundControlActions.configureAssessment.type,
    function* (action: ReturnType<typeof actions.configureAssessment>): any {
      const tokens: Tokens = yield selectTokens();
      const id = action.payload.id;
      const hasVotingFeatures = action.payload.hasVotingFeatures;
      const hasTokenCounter = action.payload.hasTokenCounter;
      const isAutosaveEnabled = action.payload.isAutosaveEnabled;

      const resp: Response | null = yield updateAssessment(
        id,
        { hasVotingFeatures, hasTokenCounter, isAutosaveEnabled },
        tokens,
      );
      if (!resp || !resp.ok) {
        return yield handleResponseError(resp);
      }

      yield put(actions.fetchAssessmentOverviews());
      yield call(showSuccessMessage, 'Updated successfully!', BRIEF_NOTIFICATION_TIMEOUT_MS);
    },
  );

  yield takeEvery(
    GroundControlActions.assignEntriesForVoting.type,
    function* (action: ReturnType<typeof actions.assignEntriesForVoting>): any {
      const tokens: Tokens = yield selectTokens();
      const id = action.payload.id;

      const resp: Response | null = yield updateAssessment(
        id,
        {
          assignEntriesForVoting: true,
        },
        tokens,
      );
      if (!resp || !resp.ok) {
        return yield handleResponseError(resp);
      }

      yield put(actions.fetchAssessmentOverviews());
      yield call(showSuccessMessage, 'Updated successfully!', BRIEF_NOTIFICATION_TIMEOUT_MS);
    },
  );

  yield takeEvery(
    GroundControlActions.publishGradingAll.type,
    function* (action: ReturnType<typeof actions.publishGradingAll>): any {
      const tokens: Tokens = yield selectTokens();
      const id = action.payload;

      const resp: Response | null = yield publishGradingAll(id, tokens);
      if (!resp || !resp.ok) {
        return yield handleResponseError(resp);
      }

      yield put(actions.fetchAssessmentOverviews());
      yield call(
        showSuccessMessage,
        'Published all graded submissons successfully!',
        BRIEF_NOTIFICATION_TIMEOUT_MS,
      );
    },
  );

  yield takeEvery(
    GroundControlActions.unpublishGradingAll.type,
    function* (action: ReturnType<typeof actions.unpublishGradingAll>): any {
      const tokens: Tokens = yield selectTokens();
      const id = action.payload;

      const resp: Response | null = yield unpublishGradingAll(id, tokens);
      if (!resp || !resp.ok) {
        return yield handleResponseError(resp);
      }

      yield put(actions.fetchAssessmentOverviews());
      yield call(
        showSuccessMessage,
        'Unpublished all submissons successfully!',
        BRIEF_NOTIFICATION_TIMEOUT_MS,
      );
    },
  );
}

export default GroundControlSaga;
