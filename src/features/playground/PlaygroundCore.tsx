import { Classes } from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';
import { type HotkeyItem, useHotkeys } from '@mantine/hooks';
import type { IEvaluatorDefinition } from '@sourceacademy/language-directory/dist/types';
import classNames from 'classnames';
import { isEqual } from 'lodash-es';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import InterpreterActions from 'src/commons/application/actions/InterpreterActions';
import SessionActions from 'src/commons/application/actions/SessionActions';
import { setSharedbConnected } from 'src/commons/collabEditing/CollabEditingActions';
import { WORKSPACE_BASE_PATHS } from 'src/commons/fileSystem/workspacePaths';
import { useAppDispatch } from 'src/commons/hooks/useAppDispatch';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import { useResponsive } from 'src/commons/hooks/useResponsive';
import { changeSideContentHeight } from 'src/commons/sideContent/SideContentActions';
import { useSideContent } from 'src/commons/sideContent/SideContentHelper';
import sideContentManager, { useTabOwnerPath } from 'src/commons/sideContent/SideContentManager';
import WorkspaceActions from 'src/commons/workspace/WorkspaceActions';
import type { WorkspaceLocation } from 'src/commons/workspace/WorkspaceTypes';
import { isToolEvaluator } from 'src/features/conductor/toolEvaluators';
import {
  courseEvaluatorId,
  courseToolTab,
  offeredToolTabs,
} from 'src/features/directory/courseLanguages';
import LanguageDirectoryActions from 'src/features/directory/LanguageDirectoryActions';
import { tabBehaviour, toolTabsOf } from 'src/features/directory/toolTabs';
import { useReplProps } from 'src/features/execution/useReplProps';
import GithubActions from 'src/features/github/GitHubActions';
import PersistenceActions from 'src/features/persistence/PersistenceActions';
import {
  generateLzString,
  resetShareLink,
  shortenURL,
} from 'src/features/playground/PlaygroundActions';
import classes from 'src/styles/Playground.module.scss';

import ControlBarAutorunButtons from '../../commons/controlBar/ControlBarAutorunButtons';
import ControlBarChapterSelect from '../../commons/controlBar/ControlBarChapterSelect';
import ControlBarGoogleDriveButtons from '../../commons/controlBar/ControlBarGoogleDriveButtons';
import ControlBarShareButton from '../../commons/controlBar/ControlBarShareButton';
import ControlBarToggleFolderModeButton from '../../commons/controlBar/ControlBarToggleFolderModeButton';
import ControlBarGitHubButtons from '../../commons/controlBar/github/ControlBarGitHubButtons';
import { type NormalEditorContainerProps } from '../../commons/editor/EditorContainer';
import FileSystemView from '../../commons/fileSystemView/FileSystemView';
import MobileWorkspace, {
  type MobileWorkspaceProps,
} from '../../commons/mobileWorkspace/MobileWorkspace';
import { type SideContentTab, SideContentType } from '../../commons/sideContent/SideContentTypes';
import type { SideBarTab } from '../../commons/ui/sideBar/SideBar';
import { DEFAULT_WELCOME_TEXT } from '../../commons/utils/IntroductionHelper';
import { useEditorProps } from '../../commons/workspace/useEditorProps';
import Workspace, { type WorkspaceProps } from '../../commons/workspace/Workspace';
import { initSession, log } from '../eventLogging';
import type { CodeDelta, Input, SelectionRange } from '../eventLogging/EventLoggingTypes';
import { handleHash } from './playgroundHash';
import {
  desktopOnlyTabIds,
  makeConductorToolPlaceholderTab,
  makeIntroductionTabFrom,
  mobileOnlyTabIds,
} from './PlaygroundTabs';
import { selectLanguagePosition } from './selectLanguagePosition';

type Props = {
  workspaceLocation: Extract<WorkspaceLocation, 'playground' | 'sicp'>;
  /** The program and its settings, as in a share link. */
  hash: string | undefined;
  shareQueryString: string | undefined;
  isSicpShare?: boolean;
  initialTab?: SideContentType;
  /** A change of this starts a new event-log session. */
  sessionLanguage?: number;
  usingRemoteExecution?: boolean;
  sessionButton?: React.ReactElement;
  /** Tabs that follow the introduction. */
  extraTabs?: SideContentTab[];
  trailingTabs?: SideContentTab[];
  setUsers?: NormalEditorContainerProps['setUsers'];
  onEditorLoad?: NormalEditorContainerProps['onLoad'];
  disableReplScrolling?: boolean;
};

// Stable empty-array identity for the `conductorEvaluators` selector's not-a-conductor-language
// fallback - a fresh `[]` literal there would make useSelector see a "changed" value on every
// render (it compares by reference), forcing this component to re-render in a loop.
const EMPTY_EVALUATORS: readonly IEvaluatorDefinition[] = [];
const NO_TABS: SideContentTab[] = [];

/** The editor, the REPL and the running of programs, for the Playground and for snippets. */
function PlaygroundCore({
  workspaceLocation,
  hash,
  shareQueryString,
  isSicpShare,
  initialTab = SideContentType.introduction,
  sessionLanguage = 0,
  usingRemoteExecution = false,
  sessionButton,
  extraTabs = NO_TABS,
  trailingTabs = NO_TABS,
  setUsers,
  onEditorLoad,
  disableReplScrolling,
}: Props) {
  // sideContentManager only shows tabs registered for whichever workspace it currently thinks is
  // active (see its own getTabs()/setWorkspaceLocation() - it's a single app-wide value, not scoped
  // per Provider). Previously the only place that ever called setWorkspaceLocation() was Run's own
  // getPreparedConductorSaga, so a conductor tab (e.g. the Stepper's) that got registered by a mere
  // preload - selecting the Stepper tab before ever pressing Run - forwarded into sideContentManager
  // correctly, but stayed invisible: getTabs('sicp') still saw whatever location the last Run (on
  // any workspace) had left behind, most often the default 'playground'. The tab only appeared once
  // a Run finally called setWorkspaceLocation('sicp'). Setting it here as soon as this Playground
  // instance knows its own location closes that gap for every conductor tab, not just the Stepper's.
  useEffect(() => {
    sideContentManager.setWorkspaceLocation(workspaceLocation);
  }, [workspaceLocation]);
  const { isMobileBreakpoint } = useResponsive();
  const isVscode = useAppSelector(state => state.vscode.isVscode);

  // Selectors and handlers migrated over from deprecated withRouter implementation
  const {
    editorTabs,
    editorSessionId,
    sessionDetails,
    isRunning,
    isFolderModeEnabled,
    activeEditorTabIndex,
  } = useAppSelector(state => state.workspaces[workspaceLocation]);
  const languagePosition = useAppSelector(selectLanguagePosition);
  const fileSystem = useAppSelector(state => state.fileSystem.inBrowserFileSystem);
  const { shareLink, persistenceFile, githubSaveInfo } = useAppSelector(state => state.playground);
  const { googleUser: persistenceUser, githubOctokitObject } = useAppSelector(
    state => state.session,
  );

  const sharedReplProps = useReplProps(workspaceLocation);
  const dispatch = useAppDispatch();
  const editor = useEditorProps(workspaceLocation);
  const { handleEditorValueChange } = editor;

  const [lastEdit, setLastEdit] = useState(new Date());
  const { selectedTab, setSelectedTab } = useSideContent(workspaceLocation, initialTab);
  // The event-log session starts once a language is selected, so that its initial event does not
  // record "no language" while the language directory is still loading.
  const hasLanguage = languagePosition > 0;
  const sessionId = useRef<string | undefined>(undefined);

  // Playground hotkeys
  const [isGreen, setIsGreen] = useState(false);
  const playgroundHotkeyBindings: HotkeyItem[] = useMemo(
    () => [['ctrl+alt+h', () => setIsGreen(v => !v)]],
    [setIsGreen],
  );
  useHotkeys(playgroundHotkeyBindings);

  useEffect(() => {
    // When the editor session Id changes, or the first language is selected, then treat it as a
    // new session.
    if (!hasLanguage) {
      return;
    }
    sessionId.current = initSession('playground', {
      // TODO(#4763): Hardcoded to make use of the first editor tab. Rewrite after editor tabs are added.
      editorValue: editorTabs[0]?.value ?? '',
      chapter: languagePosition,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editorSessionId, hasLanguage, sessionLanguage]);

  useEffect(() => {
    if (!hash) {
      return;
    }
    handleHash(hash, workspaceLocation, dispatch, fileSystem);
  }, [dispatch, fileSystem, hash, workspaceLocation]);

  /**
   * Handles toggling of relevant SideContentTabs when mobile breakpoint it hit
   */
  useEffect(() => {
    if (!selectedTab) {
      return;
    }

    if (!isVscode && isMobileBreakpoint && desktopOnlyTabIds.includes(selectedTab)) {
      setSelectedTab(SideContentType.mobileEditor);
    } else if (!isMobileBreakpoint && mobileOnlyTabIds.includes(selectedTab)) {
      setSelectedTab(SideContentType.introduction);
    }
  }, [isMobileBreakpoint, isVscode, selectedTab, setSelectedTab]);

  const onEditorValueChange = useCallback(
    (editorTabIndex: number, newEditorValue: string) => {
      setLastEdit(new Date());
      handleEditorValueChange(editorTabIndex, newEditorValue);
    },
    [handleEditorValueChange],
  );

  const pushLog = useCallback((newInput: Input) => {
    if (sessionId.current) {
      log(sessionId.current, newInput);
    }
  }, []);

  const autorunButtonHandlers = useMemo(() => {
    return {
      handleEditorEval: () => {
        dispatch(WorkspaceActions.evalEditor(workspaceLocation));
      },
      handleInterruptEval: () =>
        dispatch(InterpreterActions.beginInterruptExecution(workspaceLocation)),
    };
  }, [dispatch, workspaceLocation]);

  const autorunButtons = useMemo(() => {
    return (
      <ControlBarAutorunButtons
        isEntrypointFileDefined={activeEditorTabIndex !== null}
        isRunning={isRunning}
        key="autorun"
        {...autorunButtonHandlers}
      />
    );
  }, [activeEditorTabIndex, isRunning, autorunButtonHandlers]);

  // Compute this here to avoid re-rendering the button every keystroke
  const persistenceIsDirty =
    persistenceFile && (!persistenceFile.lastSaved || persistenceFile.lastSaved < lastEdit);
  const persistenceButtons = useMemo(() => {
    return (
      <ControlBarGoogleDriveButtons
        isFolderModeEnabled={isFolderModeEnabled}
        currentFile={persistenceFile}
        loggedInAs={persistenceUser}
        isDirty={persistenceIsDirty}
        key="googledrive"
        onClickSaveAs={() => dispatch(PersistenceActions.persistenceSaveFileAs())}
        onClickOpen={() => dispatch(PersistenceActions.persistenceOpenPicker())}
        onClickSave={
          persistenceFile
            ? () => dispatch(PersistenceActions.persistenceSaveFile(persistenceFile))
            : undefined
        }
        onClickLogOut={() => dispatch(SessionActions.logoutGoogle())}
        onPopoverOpening={() => dispatch(PersistenceActions.persistenceInitialise())}
      />
    );
  }, [isFolderModeEnabled, persistenceFile, persistenceUser, persistenceIsDirty, dispatch]);

  const githubPersistenceIsDirty =
    githubSaveInfo && (!githubSaveInfo.lastSaved || githubSaveInfo.lastSaved < lastEdit);
  const githubButtons = useMemo(() => {
    return (
      <ControlBarGitHubButtons
        key="github"
        isFolderModeEnabled={isFolderModeEnabled}
        loggedInAs={githubOctokitObject.octokit}
        githubSaveInfo={githubSaveInfo}
        isDirty={githubPersistenceIsDirty}
        onClickOpen={() => dispatch(GithubActions.githubOpenFile())}
        onClickSaveAs={() => dispatch(GithubActions.githubSaveFileAs())}
        onClickSave={() => dispatch(GithubActions.githubSaveFile())}
        onClickLogIn={() => dispatch(SessionActions.loginGitHub())}
        onClickLogOut={() => dispatch(SessionActions.logoutGitHub())}
      />
    );
  }, [
    dispatch,
    githubOctokitObject.octokit,
    githubPersistenceIsDirty,
    githubSaveInfo,
    isFolderModeEnabled,
  ]);

  const selectedLanguageId = useAppSelector(state => state.languageDirectory.selectedLanguageId);
  const selectedEvaluatorId = useAppSelector(state => state.languageDirectory.selectedEvaluatorId);

  const [isShareOpen, setIsShareOpen] = useState(false);
  const handleEditorShare = useCallback(() => {
    dispatch(generateLzString());
    dispatch(resetShareLink());
    setIsShareOpen(true);
  }, [dispatch]);

  const shareButton = useMemo(
    () => (
      <ControlBarShareButton
        handleGenerateLz={() => dispatch(generateLzString())}
        handleShortenURL={s => dispatch(shortenURL(s))}
        handleResetShareLink={() => dispatch(resetShareLink())}
        queryString={shareQueryString}
        shareLink={shareLink}
        isSicp={isSicpShare}
        isOpen={isShareOpen}
        onOpenChange={setIsShareOpen}
        key="share"
      />
    ),
    [dispatch, isSicpShare, shareQueryString, shareLink, isShareOpen],
  );

  // Language Directory's foldersEnabled (defaults to true when the field is
  // absent — legacy/non-directory languages, and any directory language
  // predating this field, are unaffected). false for e.g. Python §1, which
  // has no pair/list library to build the exports-transfer structure
  // local-file imports rely on.
  const foldersEnabled = useAppSelector(state => {
    const { selectedLanguageId: langId, languageMap } = state.languageDirectory;
    const lang = langId ? languageMap[langId] : undefined;
    return lang?.foldersEnabled ?? true;
  });

  // Folder mode can already be active (restored from a share link's `isFolder`
  // param, or left on from a previous language) when the user switches to a
  // language that doesn't support it — the toggle button alone only stops
  // *new* enabling, since it becomes disabled once foldersEnabled is false,
  // which would otherwise leave the user stuck unable to turn it back off.
  useEffect(() => {
    if (!foldersEnabled && isFolderModeEnabled) {
      dispatch(WorkspaceActions.setFolderMode(workspaceLocation, false));
    }
  }, [dispatch, foldersEnabled, isFolderModeEnabled, workspaceLocation]);

  const toggleFolderModeButton = useMemo(() => {
    return (
      <ControlBarToggleFolderModeButton
        isFolderModeEnabled={isFolderModeEnabled}
        isSessionActive={editorSessionId !== ''}
        isPersistenceActive={persistenceFile !== undefined || githubSaveInfo.repoName !== ''}
        toggleFolderMode={() => dispatch(WorkspaceActions.toggleFolderMode(workspaceLocation))}
        foldersEnabled={foldersEnabled}
        key="folder"
      />
    );
  }, [
    dispatch,
    githubSaveInfo.repoName,
    isFolderModeEnabled,
    persistenceFile,
    editorSessionId,
    workspaceLocation,
    foldersEnabled,
  ]);

  // Tool tab wiring (conductor only). An evaluator that names a plugin brings that plugin's tab (the
  // plugin directory describes it). Opening a tab selects its (dropdown-hidden) evaluator so a Run
  // drives the tool, and leaving it restores the language's default evaluator. See the effect below.
  const defaultEvaluatorId = useAppSelector(state => {
    const { selectedLanguageId: langId, languageMap, languages } = state.languageDirectory;
    const lang = langId ? languageMap[langId] : undefined;
    const courseDefault = lang
      ? courseEvaluatorId(lang.id, languages, state.session.languageConfig)
      : undefined;
    return courseDefault ?? lang?.evaluators.find(e => !isToolEvaluator(e))?.id ?? null;
  });

  // Every evaluator the current sublanguage offers (conductor only) - the full list, including the
  // hidden tool evaluators, so lookups below can resolve any tab's owner by path or id.
  const conductorEvaluators = useAppSelector(state => {
    const { selectedLanguageId: langId, languageMap } = state.languageDirectory;
    return (langId ? languageMap[langId]?.evaluators : undefined) ?? EMPTY_EVALUATORS;
  });

  const pluginMap = useAppSelector(state => state.pluginDirectory.pluginMap);
  // The tabs that the language's evaluators bring, by way of the plugins they name.
  const selectedLanguage = useAppSelector(state => {
    const { selectedLanguageId: langId, languageMap } = state.languageDirectory;
    return langId ? languageMap[langId] : undefined;
  });
  const languageConfig = useAppSelector(state => state.session.languageConfig);
  const allToolTabs = useMemo(
    () => toolTabsOf(conductorEvaluators, pluginMap),
    [conductorEvaluators, pluginMap],
  );
  const toolTabs = useMemo(
    () => offeredToolTabs(allToolTabs, selectedLanguage, languageConfig),
    [allToolTabs, selectedLanguage, languageConfig],
  );
  // A tool's plugin registers its tab by itself, so the course's choice is applied to that too.
  const adaptServiceTab = useCallback(
    (tab: SideContentTab) => courseToolTab(tab, allToolTabs, toolTabs),
    [allToolTabs, toolTabs],
  );
  useEffect(() => {
    const isWithdrawn = (id: unknown) =>
      allToolTabs.some(({ tab }) => tab.id === id) && !toolTabs.some(({ tab }) => tab.id === id);
    if (isWithdrawn(selectedTab)) {
      setSelectedTab(SideContentType.introduction);
    }
  }, [allToolTabs, toolTabs, selectedTab, setSelectedTab]);
  const selectedTabBehaviour = tabBehaviour(pluginMap, selectedTab as string);

  const selectedTabOwnerPath = useTabOwnerPath(selectedTab);

  // The evaluator that owns the selected tab, or null for Home (which owns nothing - it's where the
  // dropdown is free) and for tabs no conductor produced. Every tab a conductor registers now records which evaluator put it there (see
  // DeferredConductorTabService/SideContentManager's TabOwner tracking).
  const selectedTabOwnerId = useMemo<string | null>(() => {
    if (!selectedTab || selectedTab === SideContentType.introduction) {
      return null;
    }
    const dynamicOwner =
      selectedTabOwnerPath && conductorEvaluators.find(e => e.path === selectedTabOwnerPath);
    if (dynamicOwner) {
      return dynamicOwner.id;
    }
    // Fallback for the placeholders shown before a tool's plugin has registered its own tab.
    const toolTab = toolTabs.find(({ tab }) => tab.id === selectedTab);
    if (toolTab) {
      return toolTab.evaluatorId;
    }
    return null;
  }, [selectedTab, selectedTabOwnerPath, conductorEvaluators, toolTabs]);

  const chapterSelectButton = useMemo(
    () => (
      <ControlBarChapterSelect
        key="chapter"
        // While a tab owned by a specific evaluator is selected (a tool's tab, such as
        // the Data Visualizer's), the evaluator is pinned to whichever evaluator
        // produced it, so disable the dropdown: changing evaluator here would fight the
        // tab-to-evaluator sync below.
        disabled={usingRemoteExecution || selectedTabOwnerId !== null}
      />
    ),
    [usingRemoteExecution, selectedTabOwnerId],
  );

  // Keep the selected evaluator in sync with whichever tab is selected. A tab with an owner (directly
  // tracked, or one of the placeholder fallbacks above) pins the
  // dropdown to that evaluator so a Run drives the right tool; leaving it for a tab with no owner
  // (Home, or an untracked tab) restores the default evaluator - but only if a *tool* evaluator
  // (unreachable except through its own tab) was selected. A normal selectable
  // evaluator (e.g. whichever produced Data Visualizer) is left selected instead of being yanked away.
  useEffect(() => {
    if (selectedTabOwnerId) {
      if (selectedEvaluatorId !== selectedTabOwnerId) {
        dispatch(LanguageDirectoryActions.setSelectedEvaluator(selectedTabOwnerId));
      }
      return;
    }
    if (!selectedEvaluatorId || !defaultEvaluatorId || selectedEvaluatorId === defaultEvaluatorId) {
      return;
    }
    const selected = conductorEvaluators.find(e => e.id === selectedEvaluatorId);
    if (selected && isToolEvaluator(selected)) {
      dispatch(LanguageDirectoryActions.setSelectedEvaluator(defaultEvaluatorId));
    }
  }, [selectedTabOwnerId, selectedEvaluatorId, defaultEvaluatorId, conductorEvaluators, dispatch]);

  // Reset to the Introduction tab whenever the Conductor directory's selected language changes (e.g.
  // Python §1 ⇌ §2). Not stepper-specific: any tab tied to the previous language — a plugin-provided
  // one, or one only some languages offer, like the Stepper — may not exist or apply to the new one,
  // so unconditionally falling back avoids stranding the user on a tab that no longer makes sense.
  const previousSelectedLanguageIdRef = useRef(selectedLanguageId);
  useEffect(() => {
    // The directory auto-selects the first language on startup (see `LanguageDirectorySaga`); that
    // transition away from "no language yet" is startup settling, not a user-initiated switch.
    const previousSelectedLanguageId = previousSelectedLanguageIdRef.current;
    previousSelectedLanguageIdRef.current = selectedLanguageId;
    if (previousSelectedLanguageId !== null && previousSelectedLanguageId !== selectedLanguageId) {
      setSelectedTab(SideContentType.introduction);
    }
  }, [selectedLanguageId, setSelectedTab]);

  const conductorWelcomeText = useAppSelector(state => {
    const { selectedLanguageId, selectedEvaluatorId, languageMap } = state.languageDirectory;
    if (!selectedLanguageId) {
      return null;
    }
    const lang = languageMap[selectedLanguageId];
    if (!lang?.welcome) {
      return null;
    }
    const evaluator = selectedEvaluatorId
      ? lang.evaluators.find(e => e.id === selectedEvaluatorId)
      : undefined;
    return evaluator?.welcome ? `${lang.welcome}\n\n${evaluator.welcome}` : lang.welcome;
  });

  const playgroundIntroductionTab: SideContentTab = useMemo(
    () => makeIntroductionTabFrom(conductorWelcomeText ?? DEFAULT_WELCOME_TEXT),
    [conductorWelcomeText],
  );
  const tabs = useMemo(() => {
    const tabs: SideContentTab[] = [playgroundIntroductionTab, ...extraTabs];

    if (!usingRemoteExecution) {
      // Don't show the following when using remote execution
      // Placeholders keep these tabs visible before their plugin loads; each plugin's live tab
      // replaces its placeholder in place.
      for (const { tab } of toolTabs) {
        tabs.push(makeConductorToolPlaceholderTab(tab));
      }
    }

    return tabs;
  }, [playgroundIntroductionTab, extraTabs, usingRemoteExecution, toolTabs]);

  // Remove Intro and Remote Execution tabs for mobile
  const mobileTabs = [...tabs].filter(({ id }) => !(id && desktopOnlyTabIds.includes(id)));

  const onChangeMethod = useCallback(
    (newCode: string, delta: CodeDelta) => {
      const input: Input = {
        time: Date.now(),
        type: 'codeDelta',
        data: delta,
      };

      pushLog(input);
      dispatch(WorkspaceActions.setEditorHighlightedLines(workspaceLocation, 0, []));
    },
    [pushLog, dispatch, workspaceLocation],
  );

  const onCursorChangeMethod = useCallback(
    (selection: any) => {
      const input: Input = {
        time: Date.now(),
        type: 'cursorPositionChange',
        data: selection.getCursor(),
      };

      pushLog(input);
    },
    [pushLog],
  );

  const onSelectionChangeMethod = useCallback(
    (selection: any) => {
      const range: SelectionRange = selection.getRange();
      const isBackwards: boolean = selection.isBackwards();
      if (!isEqual(range.start, range.end)) {
        const input: Input = {
          time: Date.now(),
          type: 'selectionRangeData',
          data: { range, isBackwards },
        };

        pushLog(input);
      }
    },
    [pushLog],
  );

  // Unlike the other remote-execution disables above (chapter/language switching, visualizer tabs -
  // things that genuinely don't apply mid-session), the REPL itself is fine to leave enabled while
  // connected to a device: WorkspaceSaga's evalRepl handler now ships a REPL line to the connected
  // device through the same Run pipeline as the editor's Run button (see its own remote-execution
  // branch) instead of evaluating it locally, so there's no conflicting/stale local-context issue
  // this needs to guard against.

  const editorContainerHandlers = useMemo(() => {
    return {
      handleSendReplInputToOutput: (code: string) =>
        dispatch(WorkspaceActions.sendReplInputToOutput(code, workspaceLocation)),
      handleSetSharedbConnected: (connected: boolean) =>
        dispatch(setSharedbConnected(workspaceLocation, connected)),
    };
  }, [dispatch, workspaceLocation]);
  const editorContainerProps: NormalEditorContainerProps = {
    ...editor,
    editorSessionId,
    sessionDetails,
    baseFilePath: WORKSPACE_BASE_PATHS[workspaceLocation],
    handleSendReplInputToOutput: editorContainerHandlers.handleSendReplInputToOutput,
    handleSetSharedbConnected: editorContainerHandlers.handleSetSharedbConnected,
    onChange: onChangeMethod,
    onCursorChange: onCursorChangeMethod,
    onSelectionChange: onSelectionChangeMethod,
    onLoad: onEditorLoad,
    handleEditorValueChange: onEditorValueChange,
    // On a mobile layout the Share button sits in the closed cog menu, so there is no popover to open
    handleEditorShare: !isVscode && isMobileBreakpoint ? undefined : handleEditorShare,
    setUsers,
  };

  const replProps = {
    ...sharedReplProps,
    // A plugin's tab can hide the REPL (its `hidesRepl` in the plugin directory).
    hidden: selectedTabBehaviour.hidesRepl,
    disableScrolling: disableReplScrolling,
  };

  const sideBarProps: { tabs: SideBarTab<SideContentType>[] } = useMemo(() => {
    // The sidebar is rendered if and only if there is at least one tab present.
    // Because whether the sidebar is rendered or not affects the sidebar resizing
    // logic, we cannot defer the decision on which sidebar tabs should be rendered
    // to the sidebar as it would be too late - the sidebar resizing logic in the
    // workspace would not be able to act on that information. Instead, we need to
    // determine which sidebar tabs should be rendered here.
    return {
      tabs: [
        ...(isFolderModeEnabled
          ? [
              {
                label: 'Folder',
                body: (
                  <FileSystemView
                    workspaceLocation="playground"
                    basePath={WORKSPACE_BASE_PATHS[workspaceLocation]}
                  />
                ),
                iconName: IconNames.FOLDER_CLOSE,
                id: SideContentType.folder,
              },
            ]
          : []),
      ],
    };
  }, [isFolderModeEnabled, workspaceLocation]);

  const workspaceProps: WorkspaceProps = {
    controlBarProps: {
      editorButtons: [
        autorunButtons,
        shareButton,
        chapterSelectButton,
        sessionButton ?? null,
        toggleFolderModeButton,
        persistenceButtons,
        githubButtons,
      ],
    },
    editorContainerProps: editorContainerProps,
    handleSideContentHeightChange: useCallback(
      change => dispatch(changeSideContentHeight(change, workspaceLocation)),
      [dispatch, workspaceLocation],
    ),
    replProps: replProps,
    sideBarProps: sideBarProps,
    sideContentProps: {
      selectedTabId: selectedTab,
      tabs: {
        leadingTabs: tabs,
        trailingTabs,
        adaptServiceTab,
      },
      workspaceLocation,
    },
    // A plugin's tab can fix the size of the side content (its `resizable` in the plugin directory).
    sideContentIsResizeable: selectedTabBehaviour.resizable,
  };

  const mobileWorkspaceProps: MobileWorkspaceProps = {
    editorContainerProps: editorContainerProps,
    replProps: replProps,
    sideBarProps: sideBarProps,
    mobileSideContentProps: {
      mobileControlBarProps: {
        editorButtons: [
          autorunButtons,
          chapterSelectButton,
          shareButton,
          sessionButton ?? null,
          toggleFolderModeButton,
          persistenceButtons,
          githubButtons,
        ],
      },
      selectedTabId: selectedTab,
      onChange: setSelectedTab,
      tabs: {
        leadingTabs: mobileTabs,
        trailingTabs,
        adaptServiceTab,
      },
      workspaceLocation: workspaceLocation,
    },
  };

  return !isVscode && isMobileBreakpoint ? (
    <div
      className={classNames(classes['Playground'], Classes.DARK, isGreen && classes['GreenScreen'])}
    >
      <MobileWorkspace {...mobileWorkspaceProps} />
    </div>
  ) : (
    <div
      className={classNames(classes['Playground'], Classes.DARK, isGreen && classes['GreenScreen'])}
    >
      <Workspace {...workspaceProps} />
    </div>
  );
}

export default PlaygroundCore;
