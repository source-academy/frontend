import { useMemo } from 'react';

import ControlBarVersionHistoryButton from '../controlBar/ControlBarVersionHistoryButton';
import VersionHistoryPanel from '../controlBar/VersionHistoryPanel';
import { useAppDispatch } from '../hooks/useAppDispatch';
import { useAppSelector } from '../hooks/useAppSelector';
import WorkspaceActions from './WorkspaceActions';
import type { CodeVersion, CodeVersionMetadata, WorkspaceLocation } from './WorkspaceTypes';

export function useVersionHistory(location: WorkspaceLocation) {
  const dispatch = useAppDispatch();
  const versionHistory = useAppSelector(state => state.workspaces[location].versionHistory);
  const currentCode = useAppSelector(state => {
    const { editorTabs, activeEditorTabIndex } = state.workspaces[location];
    return editorTabs[activeEditorTabIndex ?? 0]?.value ?? '';
  });

  // Must stay the same between renders: the panel selects a version again when its handler changes.
  const handlers = useMemo(
    () => ({
      fetchVersions: () => dispatch(WorkspaceActions.fetchVersionHistory(location)),
      togglePanel: () => dispatch(WorkspaceActions.toggleHistoryPanel(location)),
      selectVersion: (version: CodeVersionMetadata) =>
        dispatch(WorkspaceActions.selectVersion(location, version)),
      restoreVersion: ({ id, name, timestamp, code }: CodeVersion) =>
        dispatch(WorkspaceActions.restoreVersion(location, id, name, timestamp, code)),
      nameVersion: (versionId: string, name: string) =>
        dispatch(WorkspaceActions.nameVersion(location, versionId, name)),
    }),
    [dispatch, location],
  );

  const button = (
    <ControlBarVersionHistoryButton
      onClick={() => {
        handlers.fetchVersions();
        handlers.togglePanel();
      }}
      key="version_history"
    />
  );

  const panel = (
    <VersionHistoryPanel
      versions={versionHistory.versions}
      currentCode={currentCode}
      isOpen={versionHistory.isHistoryPanelOpen}
      isLoading={versionHistory.isLoading}
      selectedVersion={versionHistory.selectedVersion}
      selectedVersionCode={versionHistory.selectedVersionCode}
      isLoadingCode={versionHistory.isLoadingCode}
      onClose={handlers.togglePanel}
      onSelectVersion={handlers.selectVersion}
      onRestore={handlers.restoreVersion}
      onRename={handlers.nameVersion}
    />
  );

  return { button, panel, fetchVersions: handlers.fetchVersions };
}
