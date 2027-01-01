import { useMemo } from 'react';

import type { NormalEditorContainerProps } from '../editor/EditorContainer';
import { convertEditorTabStateToProps } from '../editor/editorTabs';
import { useAppDispatch } from '../hooks/useAppDispatch';
import { useAppSelector } from '../hooks/useAppSelector';
import WorkspaceActions from './WorkspaceActions';
import type { WorkspaceLocation } from './WorkspaceTypes';

export function useEditorProps(location: WorkspaceLocation) {
  const dispatch = useAppDispatch();
  const isFolderModeEnabled = useAppSelector(
    state => state.workspaces[location].isFolderModeEnabled,
  );
  const activeEditorTabIndex = useAppSelector(
    state => state.workspaces[location].activeEditorTabIndex,
  );
  const editorTabs = useAppSelector(state => state.workspaces[location].editorTabs);

  // Must stay the same between renders: the pages list these as dependencies of their effects.
  const handlers = useMemo(
    () => ({
      handleEditorEval: () => dispatch(WorkspaceActions.evalEditor(location)),
      handleEditorValueChange: (editorTabIndex: number, newEditorValue: string) =>
        dispatch(WorkspaceActions.updateEditorValue(location, editorTabIndex, newEditorValue)),
      handleEditorUpdateBreakpoints: (editorTabIndex: number, newBreakpoints: string[]) =>
        dispatch(WorkspaceActions.setEditorBreakpoint(location, editorTabIndex, newBreakpoints)),
      handlePromptAutocomplete: (row: number, col: number, callback: any) =>
        dispatch(WorkspaceActions.promptAutocomplete(location, row, col, callback)),
      setActiveEditorTabIndex: (editorTabIndex: number | null) =>
        dispatch(WorkspaceActions.updateActiveEditorTabIndex(location, editorTabIndex)),
      removeEditorTabByIndex: (editorTabIndex: number) =>
        dispatch(WorkspaceActions.removeEditorTab(location, editorTabIndex)),
    }),
    [dispatch, location],
  );

  return {
    ...handlers,
    editorVariant: 'normal',
    isFolderModeEnabled,
    activeEditorTabIndex,
    editorTabs: editorTabs.map(convertEditorTabStateToProps),
    editorSessionId: '',
    sessionDetails: null,
  } satisfies NormalEditorContainerProps;
}
