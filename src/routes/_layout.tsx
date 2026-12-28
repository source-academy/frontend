import { Button, NonIdealState, Spinner } from '@blueprintjs/core';
import disableDevtool from 'disable-devtool';
import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { setEditorSessionId } from 'src/commons/collabEditing/CollabEditingActions';
import { useAppDispatch } from 'src/commons/hooks/useAppDispatch';
import { useExamModePreview } from 'src/commons/hooks/useExamModePreview';
import { useExamPause } from 'src/commons/hooks/useExamPause';
import { useLocalStorageState } from 'src/commons/hooks/useLocalStorageState';
import { useOrientationChangeHandler } from 'src/commons/hooks/useOrientationChangeHandler';
import { useSession } from 'src/commons/hooks/useSession';
import PauseAcademyOverlay from 'src/commons/pauseAcademyOverlay/PauseAcademyOverlay';
import { ResumeAfterPauseContext } from 'src/commons/pauseAcademyOverlay/ResumeAfterPauseContext';
import Messages, {
  type MessageType,
  MessageTypeNames,
  sendToWebview,
} from 'src/features/vscode/messages';

import SessionActions from '../commons/application/actions/SessionActions';
import VscodeActions from '../commons/application/actions/VscodeActions';
import NavigationBar from '../commons/navigationBar/NavigationBar';
import Constants from '../commons/utils/Constants';
import {
  showDangerMessage,
  showWarningMessage,
} from '../commons/utils/notifications/NotificationsHelper';
import WorkspaceActions from '../commons/workspace/WorkspaceActions';
import {
  defaultWorkspaceSettings,
  WorkspaceSettingsContext,
} from '../commons/WorkspaceSettingsContext';

const VSCODE_WEBVIEW_ORIGIN_PREFIX = 'vscode-webview://';

// The detector initializes once and retains its callback across layout effects.
let reportDevtoolsDetection: (() => void) | undefined;

function RootLayout() {
  const dispatch = useAppDispatch();
  const [startupFailed, setStartupFailed] = useState(false);
  const { isPaused, isLoggedIn, isExamStudent, isExamPaused, courseId } = useSession();
  const { key: locationKey } = useLocation();

  const [workspaceSettings, setWorkspaceSettings] = useLocalStorageState(
    Constants.workspaceSettingsLocalStorageKey,
    defaultWorkspaceSettings,
  );

  const isExamModePreview = useExamModePreview();
  const [previewPaused, setPreviewPaused] = useState(false);
  const { awaitingPause, reportDetection } = useExamPause();
  const showPause = isExamPaused || awaitingPause || (isExamModePreview && previewPaused);
  const [pausedLocation, setPausedLocation] = useState<string>();
  if (showPause && pausedLocation === undefined) {
    setPausedLocation(locationKey);
  }

  if (!showPause && pausedLocation !== undefined && pausedLocation !== locationKey) {
    setPausedLocation(undefined);
  }

  if (!isExamModePreview && previewPaused) {
    setPreviewPaused(false);
  }

  const refreshSession = () => {
    dispatch(SessionActions.fetchUserAndCourse(() => setStartupFailed(true)));
  };

  // Effect to fetch the latest user info and course configurations from the backend on refresh,
  // if the user was previously logged in
  useEffect(() => {
    if (isLoggedIn) {
      refreshSession();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The session association survives leaving Playground, even when its editor is unmounted.
  useEffect(() => {
    if (isExamStudent || isExamModePreview) {
      dispatch(setEditorSessionId('playground', ''));
    }
  }, [dispatch, isExamStudent, isExamModePreview]);

  useOrientationChangeHandler();

  // Effect to handle messages from VS Code
  useEffect(() => {
    if (!window.confirm) {
      // Polyfill confirm() to instead show as VS Code notification
      // TODO: Pass text as a new Message to the webview
      window.confirm = text => {
        console.log(`Confirmation automatically accepted: ${text ?? 'No text provided'}`);
        return true;
      };
    }

    const message = Messages.ExtensionPing(window.origin);
    sendToWebview(message);

    const handleMessage = (event: MessageEvent) => {
      const message: MessageType = event.data;
      // Only accept messages from the vscode webview
      if (!event.origin.startsWith(VSCODE_WEBVIEW_ORIGIN_PREFIX)) {
        return;
      }
      // console.log(`FRONTEND: Message from ${event.origin}: ${JSON.stringify(message)}`);
      switch (message.type) {
        case MessageTypeNames.ExtensionPong:
          console.log('Received WebviewStarted message, will set vsc');
          dispatch(VscodeActions.setVscode());

          if (message.token) {
            const token = JSON.parse(message.token.trim());
            console.log(`FRONTEND: WebviewStarted: ${token}`);
            dispatch(
              SessionActions.setTokens({
                accessToken: token.accessToken,
                refreshToken: token.refreshToken,
              }),
            );
            dispatch(SessionActions.fetchUserAndCourse());
          }
          break;
        case MessageTypeNames.Text: {
          const { workspaceLocation, code } = message;
          console.log(`FRONTEND: TextMessage: ${code}`);
          dispatch(WorkspaceActions.updateEditorValue(workspaceLocation, 0, code));
          break;
        }
        case MessageTypeNames.EvalEditor:
          dispatch(WorkspaceActions.evalEditor(message.workspaceLocation));
          break;
        case MessageTypeNames.Navigate:
          window.location.pathname = message.route;
          // TODO: Figure out why this doesn't work, this is faster in theory
          // navigate(message.route);
          break;
        case MessageTypeNames.McqQuestion:
          dispatch(WorkspaceActions.showMcqPane(message.workspaceLocation, message.options));
          break;
        case MessageTypeNames.McqAnswer:
          console.log(`FRONTEND: MCQAnswerMessage: ${message}`);
          dispatch(SessionActions.submitAnswer(message.questionId, message.choice));
          break;
        case MessageTypeNames.AssessmentAnswer:
          dispatch(SessionActions.submitAnswer(message.questionId, message.answer));
          break;
        case MessageTypeNames.SetEditorBreakpoints:
          dispatch(
            WorkspaceActions.setEditorBreakpoint(
              message.workspaceLocation,
              0,
              message.newBreakpoints,
            ),
          );
          break;
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [dispatch]);

  useEffect(() => {
    if (!isExamStudent && !isExamModePreview) {
      return;
    }

    let visibility = document.visibilityState;
    const reportVisibility = () => {
      if (!isExamModePreview) {
        dispatch(
          visibility === 'hidden'
            ? SessionActions.reportFocusLost()
            : SessionActions.reportFocusRegain(),
        );
      }
    };
    reportVisibility();

    reportDevtoolsDetection = () => {
      if (isExamModePreview) {
        setPreviewPaused(true);
      } else {
        reportDetection();
      }
    };
    disableDevtool({
      disableMenu: false,
      ignore: () => !reportDevtoolsDetection,
      ondevtoolopen: () => reportDevtoolsDetection?.(),
    });

    const handleContextMenu = (event: MouseEvent) => event.preventDefault();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === 'F12' ||
        ((event.key === 'I' || event.key === 'J' || event.key === 'C') &&
          event.ctrlKey &&
          event.shiftKey)
      ) {
        event.preventDefault();
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === visibility) {
        return;
      }
      visibility = document.visibilityState;
      if (visibility === 'visible') {
        showDangerMessage('Source Academy was out of focus.', 5000);
      }
      reportVisibility();
    };

    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      reportDevtoolsDetection = undefined;
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [dispatch, isExamStudent, isExamModePreview, courseId, reportDetection]);

  const resumeCodeSubmitHandler = (resumeCode: string) => {
    if (isExamModePreview) {
      setPreviewPaused(false);
      return;
    }
    if (!resumeCode) {
      showWarningMessage('Resume code cannot be empty.');
      return;
    }
    dispatch(SessionActions.validateResumeCode(resumeCode));
  };

  // Restored sessions have a course and role, but no exam or pause status.
  if (isLoggedIn && isPaused === undefined) {
    return startupFailed ? (
      <NonIdealState
        title="Could not verify course access"
        action={
          <Button
            onClick={() => {
              setStartupFailed(false);
              refreshSession();
            }}
          >
            Retry
          </Button>
        }
      />
    ) : (
      <NonIdealState description="Checking course access..." icon={<Spinner />} />
    );
  }

  return (
    <WorkspaceSettingsContext.Provider value={[workspaceSettings, setWorkspaceSettings]}>
      {showPause ? (
        <PauseAcademyOverlay
          awaitingPause={awaitingPause}
          onSubmit={resumeCodeSubmitHandler}
          isPreview={isExamModePreview}
        />
      ) : (
        <div className="Application">
          <NavigationBar />
          <div className="Application__main">
            <ResumeAfterPauseContext.Provider
              value={
                pausedLocation === locationKey ? () => setPausedLocation(undefined) : undefined
              }
            >
              <Outlet />
            </ResumeAfterPauseContext.Provider>
          </div>
        </div>
      )}
    </WorkspaceSettingsContext.Provider>
  );
}

export const Component = RootLayout;
