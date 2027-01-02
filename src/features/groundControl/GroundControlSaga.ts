import type { SagaIterator } from 'redux-saga';
import { call, put } from 'redux-saga/effects';
import { toResponse } from 'src/commons/api/toResponse';
import { handleResponseError } from 'src/commons/sagas/handleResponseError';
import { safeTakeEvery as takeEvery } from 'src/commons/sagas/SafeEffects';
import { actions } from 'src/commons/utils/ActionsHelper';
import { BRIEF_NOTIFICATION_TIMEOUT_MS } from 'src/commons/utils/notifications/notificationConstants';
import { showSuccessMessage } from 'src/commons/utils/notifications/NotificationsHelper';

import {
  deleteAssessment,
  publishGradingAll,
  unpublishGradingAll,
  updateAssessment,
  uploadAssessment,
} from './api';
import GroundControlActions from './GroundControlActions';

function* GroundControlSaga(): SagaIterator {
  yield takeEvery(
    GroundControlActions.changeDateAssessment.type,
    function* (action: ReturnType<typeof actions.changeDateAssessment>): any {
      const id = action.payload.id;
      const closeAt = action.payload.closeAt;
      const openAt = action.payload.openAt;

      const resp: Response | null = yield call(() =>
        toResponse(updateAssessment(id, { openAt, closeAt })),
      );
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
      const id = action.payload.id;
      const maxTeamSize = action.payload.maxTeamSize;

      const resp: Response | null = yield call(() =>
        toResponse(updateAssessment(id, { maxTeamSize })),
      );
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
      const id = action.payload;

      const resp: Response | null = yield call(() => toResponse(deleteAssessment(id)));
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
      const id = action.payload.id;
      const togglePublishTo = action.payload.togglePublishAssessmentTo;

      const resp: Response | null = yield call(() =>
        toResponse(updateAssessment(id, { isPublished: togglePublishTo })),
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
      const { file, forceUpdate, assessmentConfigId } = action.payload;

      const resp: Response | null = yield call(() =>
        toResponse(uploadAssessment(file, forceUpdate, assessmentConfigId)),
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
      const id = action.payload.id;
      const hasVotingFeatures = action.payload.hasVotingFeatures;
      const hasTokenCounter = action.payload.hasTokenCounter;
      const isAutosaveEnabled = action.payload.isAutosaveEnabled;

      const resp: Response | null = yield call(() =>
        toResponse(updateAssessment(id, { hasVotingFeatures, hasTokenCounter, isAutosaveEnabled })),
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
      const id = action.payload.id;

      const resp: Response | null = yield call(() =>
        toResponse(
          updateAssessment(id, {
            assignEntriesForVoting: true,
          }),
        ),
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
      const id = action.payload;

      const resp: Response | null = yield call(() => toResponse(publishGradingAll(id)));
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
      const id = action.payload;

      const resp: Response | null = yield call(() => toResponse(unpublishGradingAll(id)));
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
