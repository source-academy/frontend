import type { HighlightedLines, Position } from '../editor/EditorTypes';
import { createActions } from '../redux/utils';
import type { SaveStatus, WorkspaceLocation, WorkspaceState } from './WorkspaceTypes';

const newActions = createActions('workspace', {
  setTokenCount: (workspaceLocation: WorkspaceLocation, tokenCount: number) => ({
    workspaceLocation,
    tokenCount,
  }),
  browseReplHistoryDown: (workspaceLocation: WorkspaceLocation) => ({ workspaceLocation }),
  browseReplHistoryUp: (workspaceLocation: WorkspaceLocation) => ({ workspaceLocation }),
  clearReplInput: (workspaceLocation: WorkspaceLocation) => ({ workspaceLocation }),
  clearReplOutput: (workspaceLocation: WorkspaceLocation) => ({ workspaceLocation }),
  startReplOutputSection: (workspaceLocation: WorkspaceLocation) => ({ workspaceLocation }),
  clearReplOutputSection: (workspaceLocation: WorkspaceLocation) => ({ workspaceLocation }),
  evalEditor: (workspaceLocation: WorkspaceLocation) => ({ workspaceLocation }),
  evalRepl: (workspaceLocation: WorkspaceLocation) => ({ workspaceLocation }),
  evalTestcase: (workspaceLocation: WorkspaceLocation, testcaseId: number) => ({
    workspaceLocation,
    testcaseId,
  }),
  runAllTestcases: (workspaceLocation: WorkspaceLocation) => ({ workspaceLocation }),
  toggleFolderMode: (workspaceLocation: WorkspaceLocation) => ({ workspaceLocation }),
  enableTokenCounter: (workspaceLocation: WorkspaceLocation) => ({ workspaceLocation }),
  disableTokenCounter: (workspaceLocation: WorkspaceLocation) => ({ workspaceLocation }),
  setFolderMode: (workspaceLocation: WorkspaceLocation, isFolderModeEnabled: boolean) => ({
    workspaceLocation,
    isFolderModeEnabled,
  }),
  updateActiveEditorTabIndex: (
    workspaceLocation: WorkspaceLocation,
    activeEditorTabIndex: number | null,
  ) => ({ workspaceLocation, activeEditorTabIndex }),
  updateEditorValue: (
    workspaceLocation: WorkspaceLocation,
    editorTabIndex: number,
    newEditorValue: string,
  ) => ({ workspaceLocation, editorTabIndex, newEditorValue }),
  setEditorBreakpoint: (
    workspaceLocation: WorkspaceLocation,
    editorTabIndex: number,
    newBreakpoints: string[],
  ) => ({ workspaceLocation, editorTabIndex, newBreakpoints }),
  setEditorHighlightedLines: (
    workspaceLocation: WorkspaceLocation,
    editorTabIndex: number,
    newHighlightedLines: HighlightedLines[],
  ) => ({ workspaceLocation, editorTabIndex, newHighlightedLines }),
  moveCursor: (
    workspaceLocation: WorkspaceLocation,
    editorTabIndex: number,
    newCursorPosition: Position,
  ) => ({ workspaceLocation, editorTabIndex, newCursorPosition }),
  addEditorTab: (workspaceLocation: WorkspaceLocation, filePath: string, editorValue: string) => ({
    workspaceLocation,
    filePath,
    editorValue,
  }),
  removeEditorTab: (workspaceLocation: WorkspaceLocation, editorTabIndex: number) => ({
    workspaceLocation,
    editorTabIndex,
  }),
  removeEditorTabForFile: (workspaceLocation: WorkspaceLocation, removedFilePath: string) => ({
    workspaceLocation,
    removedFilePath,
  }),
  removeEditorTabsForDirectory: (
    workspaceLocation: WorkspaceLocation,
    removedDirectoryPath: string,
  ) => ({ workspaceLocation, removedDirectoryPath }),
  renameEditorTabForFile: (
    workspaceLocation: WorkspaceLocation,
    oldFilePath: string,
    newFilePath: string,
  ) => ({ workspaceLocation, oldFilePath, newFilePath }),
  renameEditorTabsForDirectory: (
    workspaceLocation: WorkspaceLocation,
    oldDirectoryPath: string,
    newDirectoryPath: string,
  ) => ({ workspaceLocation, oldDirectoryPath, newDirectoryPath }),
  updateReplValue: (newReplValue: string, workspaceLocation: WorkspaceLocation) => ({
    newReplValue,
    workspaceLocation,
  }),
  sendReplInputToOutput: (newOutput: string, workspaceLocation: WorkspaceLocation) => ({
    type: 'code',
    workspaceLocation,
    value: newOutput,
  }),
  resetTestcase: (workspaceLocation: WorkspaceLocation, index: number) => ({
    workspaceLocation,
    index,
  }),
  /**
   * Resets a workspace to its default properties.
   *
   * @param workspaceLocation the workspace to be reset
   * @param workspaceOptions an object with any number of properties
   *   in IWorkspaceState, that will take precedence over the default
   *   values. For example, one can use this to specify a particular
   *   editorValue.
   */
  resetWorkspace: (
    workspaceLocation: WorkspaceLocation,
    workspaceOptions?: Partial<WorkspaceState>,
  ) => ({ workspaceLocation, workspaceOptions }),
  updateWorkspace: (
    workspaceLocation: WorkspaceLocation,
    workspaceOptions?: Partial<WorkspaceState>,
  ) => ({ workspaceLocation, workspaceOptions }),
  updateCurrentAssessmentId: (assessmentId: number, questionId: number) => ({
    assessmentId,
    questionId,
  }),
  updateCurrentSubmissionId: (submissionId: number, questionId: number) => ({
    submissionId,
    questionId,
  }),
  updateHasUnsavedChanges: (workspaceLocation: WorkspaceLocation, hasUnsavedChanges: boolean) => ({
    workspaceLocation,
    hasUnsavedChanges,
  }),
  /** Sets the course's default language: a 1-based position in the language directory. */
  changeDefaultLanguage: (sourceChapter: number) => ({ sourceChapter }),
  promptAutocomplete: (
    workspaceLocation: WorkspaceLocation,
    row: number,
    column: number,
    callback: any, // TODO(#4776): define a type for this
  ) => ({ workspaceLocation, row, column, callback }),
  showMcqPane: (workspaceLocation: WorkspaceLocation, options: string[]) => ({
    workspaceLocation,
    options,
  }),
  // For grading table
  /** Saves the answer in the editor, if it should be, so that it becomes a version. */
  saveVersion: (workspaceLocation: WorkspaceLocation) => ({ workspaceLocation }),
  restoreVersion: (
    workspaceLocation: WorkspaceLocation,
    versionId: string,
    name: string | null | undefined,
    timestamp: number,
    code: string,
  ) => ({
    workspaceLocation,
    versionId,
    name,
    timestamp,
    code,
  }),
  updateSaveStatus: (workspaceLocation: WorkspaceLocation, saveStatus: SaveStatus) => ({
    workspaceLocation,
    saveStatus,
  }),
  setIsAutoSaving: (workspaceLocation: WorkspaceLocation, isAutoSaving: boolean) => ({
    workspaceLocation,
    isAutoSaving,
  }),
});

export default newActions;
