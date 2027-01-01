import { createReducer, type Reducer } from '@reduxjs/toolkit';
import { castDraft } from 'immer';

import { logOut } from '../application/actions/CommonsActions';
import InterpreterActions from '../application/actions/InterpreterActions';
import { createDefaultWorkspace, defaultWorkspaceManager } from '../application/ApplicationTypes';
import {
  setEditorSessionId,
  setSessionDetails,
  setSharedbConnected,
  setUpdateUserRoleCallback,
} from '../collabEditing/CollabEditingActions';
import type { SourceActionType } from '../utils/ActionsHelper';
import { handleEditorActions } from './reducers/editorReducer';
import { handleReplActions } from './reducers/replReducer';
import WorkspaceActions from './WorkspaceActions';
import { getWorkspaceLocation } from './workspaceLocation';
import type { WorkspaceManagerState } from './WorkspaceTypes';

/**
 * Takes in a IWorkspaceManagerState and maps it to a new state. The
 * pre-conditions are that
 *   - There exists an IWorkspaceState in the IWorkspaceManagerState of the key
 *     `location`.
 *   - `location` is defined (and exists) as a property 'workspaceLocation' in
 *     the action's payload.
 */
export const WorkspaceReducer: Reducer<WorkspaceManagerState, SourceActionType> = (
  state = defaultWorkspaceManager,
  action,
) => {
  // state = oldWorkspaceReducer(state, action);
  state = newWorkspaceReducer(state, action);
  return state;
};

const newWorkspaceReducer = createReducer(defaultWorkspaceManager, builder => {
  handleEditorActions(builder);
  handleReplActions(builder);

  builder
    .addCase(WorkspaceActions.setTokenCount, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      state[workspaceLocation].tokenCount = action.payload.tokenCount;
    })
    .addCase(logOut, (state, action) => {
      // Preserve the playground workspace even after log out
      const playgroundWorkspace = state.playground;
      return castDraft({
        ...defaultWorkspaceManager,
        playground: playgroundWorkspace,
      });
    })
    .addCase(WorkspaceActions.enableTokenCounter, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      state[workspaceLocation].hasTokenCounter = true;
    })
    .addCase(WorkspaceActions.disableTokenCounter, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      state[workspaceLocation].hasTokenCounter = false;
    })
    .addCase(WorkspaceActions.evalEditor, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      state[workspaceLocation].isRunning = true;
    })
    .addCase(InterpreterActions.evalInterpreterSuccess, (state, action) => {
      state[getWorkspaceLocation(action)].isRunning = false;
    })
    .addCase(InterpreterActions.evalTestcaseSuccess, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      const testcase = state[workspaceLocation].editorTestcases[action.payload.index];
      testcase.result = action.payload.value;
      testcase.errors = undefined;
      state[workspaceLocation].isRunning = false;
    })
    .addCase(InterpreterActions.evalTestcaseFailure, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      const testcase = state[workspaceLocation].editorTestcases[action.payload.index];
      testcase.result = undefined;
      testcase.errors = action.payload.value;
    })
    .addCase(InterpreterActions.evalInterpreterError, (state, action) => {
      state[getWorkspaceLocation(action)].isRunning = false;
    })
    .addCase(InterpreterActions.setIsRunning, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      state[workspaceLocation].isRunning = action.payload.isRunning;
    })
    .addCase(InterpreterActions.setIsWaitingForInput, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      state[workspaceLocation].isWaitingForInput = action.payload.isWaitingForInput;
    })
    /**
     * Called to signal the end of an interruption,
     * i.e called after the interpreter is told to stop interruption,
     * to cause UI changes.
     */
    .addCase(InterpreterActions.endInterruptExecution, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      // Mark the program as stopped, even if the evaluator has not finished stopping yet.
      state[workspaceLocation].isRunning = false;
    })
    .addCase(WorkspaceActions.resetTestcase, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      const testcase = state[workspaceLocation].editorTestcases[action.payload.index];
      testcase.result = undefined;
      testcase.errors = undefined;
    })
    /**
     * Resets the workspace to default settings, then applies
     * any specified settings (workspaceOptions)
     */
    .addCase(WorkspaceActions.resetWorkspace, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      // For some reason mutating the state directly results in type
      // errors, so we have to do it the old-fashioned way
      return {
        ...state,
        [workspaceLocation]: {
          ...state[workspaceLocation],
          ...createDefaultWorkspace(workspaceLocation),
          ...action.payload.workspaceOptions,
        },
      };
    })
    /**
     * Updates workspace without changing anything
     * which has not been specified
     */
    .addCase(WorkspaceActions.updateWorkspace, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      // For some reason mutating the state directly results in type
      // errors, so we have to do it the old-fashioned way
      return {
        ...state,
        [workspaceLocation]: {
          ...state[workspaceLocation],
          ...action.payload.workspaceOptions,
        },
      };
    })
    .addCase(setEditorSessionId, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      state[workspaceLocation].editorSessionId = action.payload.editorSessionId;
    })
    .addCase(setSessionDetails, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      return {
        ...state,
        [workspaceLocation]: {
          ...state[workspaceLocation],
          sessionDetails: {
            ...state[workspaceLocation].sessionDetails,
            ...action.payload.sessionDetails,
          },
        },
      };
    })
    .addCase(setSharedbConnected, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      state[workspaceLocation].sharedbConnected = action.payload.connected;
    })
    .addCase(WorkspaceActions.updateCurrentAssessmentId, (state, action) => {
      state.assessment.currentAssessment = action.payload.assessmentId;
      state.assessment.currentQuestion = action.payload.questionId;
    })
    .addCase(WorkspaceActions.updateCurrentSubmissionId, (state, action) => {
      state.grading.currentSubmission = action.payload.submissionId;
      state.grading.currentQuestion = action.payload.questionId;
    })
    .addCase(WorkspaceActions.updateHasUnsavedChanges, (state, action) => {
      // For some reason mutating the state directly results in type
      // errors, so we have to do it the old-fashioned way
      const workspaceLocation = getWorkspaceLocation(action);
      return {
        ...state,
        [workspaceLocation]: {
          ...state[workspaceLocation],
          hasUnsavedChanges: action.payload.hasUnsavedChanges,
        },
      };
    })
    .addCase(setUpdateUserRoleCallback, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      state[workspaceLocation].updateUserRoleCallback = action.payload.updateUserRoleCallback;
    })
    .addCase(WorkspaceActions.fetchVersionHistory, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      state[workspaceLocation].versionHistory.isLoading = true;
    })
    .addCase(WorkspaceActions.receiveVersionHistory, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      state[workspaceLocation].versionHistory.versions = action.payload.versions;
      state[workspaceLocation].versionHistory.isLoading = false;
    })
    .addCase(WorkspaceActions.selectVersion, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      state[workspaceLocation].versionHistory.selectedVersion = action.payload.version;
      state[workspaceLocation].versionHistory.selectedVersionCode = null;
      state[workspaceLocation].versionHistory.isLoadingCode = action.payload.version !== null;
    })
    .addCase(WorkspaceActions.receiveVersionCode, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      const versionHistory = state[workspaceLocation].versionHistory;
      if (versionHistory.selectedVersion?.id !== action.payload.versionId) {
        return;
      }
      versionHistory.selectedVersionCode = action.payload.code;
      versionHistory.isLoadingCode = false;
    })
    .addCase(WorkspaceActions.restoreVersion, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      const workspace = state[workspaceLocation];
      if (workspace.activeEditorTabIndex !== null) {
        workspace.editorTabs[workspace.activeEditorTabIndex].value = action.payload.code;
      }
    })
    .addCase(WorkspaceActions.toggleHistoryPanel, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      state[workspaceLocation].versionHistory.isHistoryPanelOpen =
        !state[workspaceLocation].versionHistory.isHistoryPanelOpen;
    })
    .addCase(WorkspaceActions.nameVersion, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      const version = state[workspaceLocation].versionHistory.versions.find(
        v => v.id === action.payload.versionId,
      );
      if (version) {
        version.name = action.payload.name;
      }
    })
    .addCase(WorkspaceActions.updateSaveStatus, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      state[workspaceLocation].saveStatus = action.payload.saveStatus;
    })
    .addCase(WorkspaceActions.setIsAutoSaving, (state, action) => {
      const workspaceLocation = getWorkspaceLocation(action);
      state[workspaceLocation].versionHistory.isAutoSaving = action.payload.isAutoSaving;
    });
});
