import type { SharedbAceUser } from '@sourceacademy/sharedb-ace/types';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from 'react-redux';
import { useLocation, useNavigate } from 'react-router';
import type { OverallState } from 'src/commons/application/ApplicationTypes';
import {
  setEditorSessionId,
  setSessionDetails,
} from 'src/commons/collabEditing/CollabEditingActions';
import ControlBarSessionButtons from 'src/commons/controlBar/ControlBarSessionButton';
import { useAppDispatch } from 'src/commons/hooks/useAppDispatch';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import { type SideContentTab, SideContentType } from 'src/commons/sideContent/SideContentTypes';
import Constants from 'src/commons/utils/Constants';
import Messages, { sendToWebview } from 'src/features/vscode/messages';

import PlaygroundCore from './PlaygroundCore';
import {
  makeDocumentationTabFrom,
  makeRemoteExecutionTabFrom,
  makeSessionManagementTabFrom,
} from './PlaygroundTabs';
import { selectLanguagePosition } from './selectLanguagePosition';

const workspaceLocation = 'playground';

/** The Playground page: sessions, devices and documentation around the core. */
function Playground() {
  const dispatch = useAppDispatch();
  const location = useLocation();
  const navigate = useNavigate();
  const store = useStore<OverallState>();

  const [deviceSecret, setDeviceSecret] = useState<string | undefined>();
  const shouldAddDevice = new URLSearchParams(location.search).get('add_device');
  // Hide search query from URL to maintain an illusion of security. The device secret
  // is still exposed via the 'Referer' header when requesting external content (e.g. Google API fonts)
  if (shouldAddDevice && !deviceSecret) {
    setDeviceSecret(shouldAddDevice);
    navigate(location.pathname, { replace: true });
  }

  const queryString = useAppSelector(state => state.playground.queryString);
  const usingRemoteExecution = useAppSelector(state => !!state.session.remoteExecutionSession);
  const { editorSessionId, sessionDetails, isFolderModeEnabled, sharedbConnected } = useAppSelector(
    state => state.workspaces[workspaceLocation],
  );
  const firstEditorTab = useAppSelector(state => state.workspaces[workspaceLocation].editorTabs[0]);
  const languagePosition = useAppSelector(selectLanguagePosition);

  // The directory loads asynchronously, so the language is not known on mount.
  const isLanguageDirectoryLoaded = useAppSelector(
    state => state.languageDirectory.languages.length > 0,
  );
  const hasSentNewEditor = useRef(false);

  useEffect(() => {
    // Only the playground is expected to work with VSC for now
    if (!isLanguageDirectoryLoaded || hasSentNewEditor.current) {
      return;
    }
    hasSentNewEditor.current = true;
    sendToWebview(
      Messages.NewEditor(
        workspaceLocation,
        'playground',
        1,
        languagePosition,
        '',
        firstEditorTab?.value ?? '',
        firstEditorTab?.breakpoints ?? [],
      ),
    );
    // We don't want to re-send this message even when the variables change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLanguageDirectoryLoaded]);

  const getEditorValue = useCallback(
    // TODO(#4763): Hardcoded to make use of the first editor tab. Rewrite after editor tabs are added.
    () => store.getState().workspaces[workspaceLocation].editorTabs[0].value,
    [store],
  );
  const handleSetEditorSessionId = useCallback(
    (id: string) => dispatch(setEditorSessionId(workspaceLocation, id)),
    [dispatch],
  );
  const handleSetSessionDetails = useCallback(
    (details: { docId: string; readOnly: boolean; owner: boolean } | null) =>
      dispatch(setSessionDetails(workspaceLocation, details)),
    [dispatch],
  );

  const sessionButton = useMemo(
    () => (
      <ControlBarSessionButtons
        isFolderModeEnabled={isFolderModeEnabled}
        editorSessionId={editorSessionId}
        getEditorValue={getEditorValue}
        handleSetEditorSessionId={handleSetEditorSessionId}
        handleSetSessionDetails={handleSetSessionDetails}
        sharedbConnected={sharedbConnected}
        key="session"
      />
    ),
    [
      isFolderModeEnabled,
      editorSessionId,
      getEditorValue,
      handleSetEditorSessionId,
      handleSetSessionDetails,
      sharedbConnected,
    ],
  );

  // A Conductor language without documentation links gets no Documentation tab; the legacy Source
  // languages always have one.
  const hasDocumentation = useAppSelector(state => {
    const { selectedLanguageId, languageMap } = state.languageDirectory;
    return !!(selectedLanguageId && languageMap[selectedLanguageId]?.documentation);
  });
  const extraTabs = useMemo(() => {
    const tabs: SideContentTab[] = [];
    if (hasDocumentation) {
      tabs.push(makeDocumentationTabFrom(workspaceLocation));
    }
    if (!Constants.playgroundOnly) {
      tabs.push(makeRemoteExecutionTabFrom(deviceSecret, setDeviceSecret));
    }
    return tabs;
  }, [hasDocumentation, deviceSecret]);

  const [users, setUsers] = useState<Record<string, SharedbAceUser>>({});
  const trailingTabs = useMemo(
    () =>
      !Constants.playgroundOnly && editorSessionId !== ''
        ? [makeSessionManagementTabFrom(users, editorSessionId, sessionDetails?.readOnly || false)]
        : [],
    [users, editorSessionId, sessionDetails?.readOnly],
  );

  return (
    <PlaygroundCore
      workspaceLocation={workspaceLocation}
      hash={location.hash}
      shareQueryString={queryString}
      initialTab={shouldAddDevice ? SideContentType.remoteExecution : undefined}
      usingRemoteExecution={usingRemoteExecution}
      sessionButton={sessionButton}
      extraTabs={extraTabs}
      trailingTabs={trailingTabs}
      setUsers={setUsers}
    />
  );
}

export default Playground;
