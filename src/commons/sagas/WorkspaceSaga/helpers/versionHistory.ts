import type { SagaIterator } from 'redux-saga';
import { call, debounce, delay, put, race, select, take, takeEvery } from 'redux-saga/effects';
import { queryClient } from 'src/queryClient';

import { canSaveAssessment } from '../../../../features/assessments/AssessmentUtils';
import { refetchChanged } from '../../../api/refetchChanged';
import SessionActions from '../../../application/actions/SessionActions';
import type { OverallState } from '../../../application/ApplicationTypes';
import { QuestionTypes } from '../../../assessment/AssessmentTypes';
import { fetchedOverview } from '../../../assessment/fetchedOverview';
import { renameVersion } from '../../../workspace/renameVersion';
import { versionQueries } from '../../../workspace/versionQueries';
import WorkspaceActions from '../../../workspace/WorkspaceActions';
import type { CodeVersionMetadata, WorkspaceLocation } from '../../../workspace/WorkspaceTypes';

const WORKSPACE_REQUEST_TIMEOUT_MS = 30_000;
const AUTOSAVE_DEBOUNCE_MS = 3_000;

/**
 * Checks whether autosave is enabled for the current assessment workspace.
 * Defaults to false if the config cannot be found.
 * Defaults to true for assessments created before feature implementation.
 * Also disabled once the student can no longer save (finalised/closed).
 */
function* shouldAutoSaveCurrentAssessment(): SagaIterator<boolean> {
  return yield select((state: OverallState) => {
    const assessmentId = state.workspaces.assessment.currentAssessment;
    if (assessmentId === undefined) {
      return false;
    }
    const overview = fetchedOverview(state, assessmentId);
    if (!overview) {
      return false;
    }
    return (overview.isAutosaveEnabled ?? true) && canSaveAssessment(state.session.role, overview);
  });
}

/** The id of the question that the assessment workspace shows. */
function* getCurrentQuestionId(): SagaIterator<number | undefined> {
  return yield select((state: OverallState) => {
    const { currentAssessment, currentQuestion } = state.workspaces.assessment;
    return currentAssessment === undefined || currentQuestion === undefined
      ? undefined
      : state.session.assessments[currentAssessment]?.questions[currentQuestion]?.id;
  });
}

export function* saveVersionSaga(
  action: ReturnType<typeof WorkspaceActions.saveVersion>,
): SagaIterator {
  const { workspaceLocation } = action.payload;
  // `performAutoSave` waits for a save that is under way, which makes a version of its own
  const wasSaving: boolean = yield select(
    (state: OverallState) => state.workspaces[workspaceLocation].isAutoSaving,
  );
  const newVersionCreated: boolean = yield call(performAutoSave, workspaceLocation);
  if (newVersionCreated || wasSaving) {
    yield call(refetchChanged, queryClient, versionQueries.list._def);
  }
}

/**
 * Saga to handle restoring a version
 */
export function* restoreVersionSaga(
  action: ReturnType<typeof WorkspaceActions.restoreVersion>,
): SagaIterator {
  const {
    workspaceLocation,
    name: restoredVersionName,
    timestamp: restoredVersionTimestamp,
  } = action.payload;

  if (workspaceLocation !== 'assessment') {
    return;
  }

  // Check if this is a team assessment
  const isTeamAssessment: boolean = yield select((state: OverallState) => {
    const assessmentId = state.workspaces.assessment.currentAssessment;
    if (assessmentId === undefined) {
      return false;
    }
    const overview = fetchedOverview(state, assessmentId);
    return overview ? overview.maxTeamSize !== 1 : false;
  });

  const autosaveEnabled: boolean = yield call(shouldAutoSaveCurrentAssessment);

  if (isTeamAssessment || !autosaveEnabled) {
    // For team assessments, dont submit
    yield put(WorkspaceActions.updateHasUnsavedChanges(workspaceLocation, true));
    return;
  }

  // Auto-save the restored code
  yield put(WorkspaceActions.updateHasUnsavedChanges(workspaceLocation, true));
  yield put(WorkspaceActions.updateSaveStatus(workspaceLocation, 'saving'));
  const newVersionCreated: boolean = yield call(performAutoSave, workspaceLocation);

  if (!newVersionCreated) {
    // Ensure save did not fail before updating unsaved changes to false
    const saveStatus: string = yield select(
      (state: OverallState) => state.workspaces[workspaceLocation].saveStatus,
    );
    if (saveStatus !== 'saveFailed') {
      yield put(WorkspaceActions.updateHasUnsavedChanges(workspaceLocation, false));
    }
    return;
  }

  const courseId: number | undefined = yield select(
    (state: OverallState) => state.session.courseId,
  );
  const questionId: number | undefined = yield call(getCurrentQuestionId);
  if (questionId === undefined) {
    return;
  }
  const listQuery = versionQueries.list(courseId, questionId);
  // A fetch from before the save does not have the version that saving has just made, the newest
  yield call(() => queryClient.cancelQueries({ queryKey: listQuery.queryKey }));
  const versions: CodeVersionMetadata[] = yield call(() =>
    queryClient
      .fetchQuery({ ...listQuery, staleTime: 0 })
      // The query client has reported it
      .catch(() => []),
  );
  if (versions.length > 0) {
    const label = restoredVersionName || new Date(restoredVersionTimestamp).toLocaleString();
    yield call(
      renameVersion,
      queryClient,
      { courseId, questionId, versionId: versions[0].id },
      `${label}-restored`,
    );
  }
}

/**
 * Performs auto-save by submitting the answer to the backend.
 * The backend handles saving as a version on submission.
 */
function* performAutoSave(workspaceLocation: WorkspaceLocation): SagaIterator {
  // Only assessment workspaces auto-save
  if (workspaceLocation !== 'assessment') {
    return false;
  }

  // Skip auto-save if autosave is disabled for this assessment
  const autosaveEnabled: boolean = yield call(shouldAutoSaveCurrentAssessment);
  if (!autosaveEnabled) {
    return false;
  }

  // Skip auto-save for MCQ questions
  const currentQuestionType: string | undefined = yield select((state: OverallState) => {
    const assessmentId = state.workspaces.assessment.currentAssessment;
    if (assessmentId === undefined) {
      return undefined;
    }
    const questionIndex = state.workspaces.assessment.currentQuestion;
    if (questionIndex === undefined) {
      return undefined;
    }
    return state.session.assessments[assessmentId]?.questions[questionIndex]?.type;
  });

  if (currentQuestionType !== QuestionTypes.programming) {
    return false;
  }

  // Skip auto-save for team assessments
  const isTeamAssessment: boolean = yield select((state: OverallState) => {
    const assessmentId = state.workspaces.assessment.currentAssessment;
    if (assessmentId === undefined) {
      return false;
    }
    const overview = fetchedOverview(state, assessmentId);
    return overview ? overview.maxTeamSize !== 1 : false;
  });

  if (isTeamAssessment) {
    return false;
  }

  // If another save is already in flight for this workspace, wait for it to finish before proceeding.
  const isAlreadySaving: boolean = yield select(
    (state: OverallState) => state.workspaces[workspaceLocation].isAutoSaving,
  );
  if (isAlreadySaving) {
    yield race({
      finished: take(
        (action: any) =>
          action.type === WorkspaceActions.setIsAutoSaving.type &&
          action.payload.workspaceLocation === workspaceLocation &&
          action.payload.isAutoSaving === false,
      ),
      timeout: delay(WORKSPACE_REQUEST_TIMEOUT_MS),
    });
  }

  yield put(WorkspaceActions.setIsAutoSaving(workspaceLocation, true));

  try {
    // Get the current code from the active editor tab
    const { editorTabs, activeEditorTabIndex } = yield select(
      (state: OverallState) => state.workspaces[workspaceLocation],
    );

    if (activeEditorTabIndex === null) {
      return false;
    }

    const code = editorTabs[activeEditorTabIndex].value;

    const questionId: number | undefined = yield call(getCurrentQuestionId);

    if (questionId === undefined) {
      return false;
    }

    // Skip if code matches the last submitted answer
    const lastSubmittedAnswer: string | undefined = yield select((state: OverallState) => {
      const assessmentId = state.workspaces.assessment.currentAssessment;
      const questionIndex = state.workspaces.assessment.currentQuestion;
      if (assessmentId === undefined || questionIndex === undefined) {
        return undefined;
      }
      return state.session.assessments[assessmentId]?.questions[questionIndex]?.answer as
        | string
        | undefined;
    });

    if (code === lastSubmittedAnswer) {
      yield put(WorkspaceActions.updateSaveStatus(workspaceLocation, 'saved'));
      return false;
    }

    // Submit the answer; the backend handles saving as a version.
    yield put(SessionActions.submitAnswer(questionId, code));

    // Wait for submit to complete before refreshing
    const { saveAction } = yield race({
      saveAction: take(
        (action: any) =>
          action.type === WorkspaceActions.updateSaveStatus.type &&
          action.payload.workspaceLocation === workspaceLocation &&
          (action.payload.saveStatus === 'saved' || action.payload.saveStatus === 'saveFailed'),
      ),
      timeout: delay(WORKSPACE_REQUEST_TIMEOUT_MS),
    });

    if (!saveAction || saveAction.payload.saveStatus === 'saveFailed') {
      return false;
    }

    return true;
  } finally {
    yield put(WorkspaceActions.setIsAutoSaving(workspaceLocation, false));
  }
}

/**
 * Watcher saga that debounces auto-save calls per workspace
 * Waits 3 seconds after the last edit before saving
 */
export function* watchAutoSave() {
  yield debounce(
    AUTOSAVE_DEBOUNCE_MS,
    WorkspaceActions.updateEditorValue.type,
    function* (action: ReturnType<typeof WorkspaceActions.updateEditorValue>) {
      const { workspaceLocation } = action.payload;
      if (workspaceLocation !== 'assessment') {
        return;
      }
      const autosaveEnabled: boolean = yield call(shouldAutoSaveCurrentAssessment);
      if (!autosaveEnabled) {
        return;
      }
      yield call(performAutoSave, workspaceLocation);
    },
  );
}

/**
 * Watcher saga that immediately sets save status to 'saving' when the user types.
 * This ensures the indicator shows "Saving" during the debounce wait period.
 */
export function* watchSavingStatus() {
  yield takeEvery(
    WorkspaceActions.updateEditorValue.type,
    function* (action: ReturnType<typeof WorkspaceActions.updateEditorValue>) {
      const { workspaceLocation } = action.payload;
      if (workspaceLocation !== 'assessment') {
        return;
      }
      const autosaveEnabled: boolean = yield call(shouldAutoSaveCurrentAssessment);
      if (!autosaveEnabled) {
        return;
      }
      yield put(WorkspaceActions.updateSaveStatus(workspaceLocation, 'saving'));
    },
  );
}
