import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen } from '@testing-library/react';
import type { Ace } from 'ace-builds';
import disableDevtool from 'disable-devtool';
import { act } from 'react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import SessionActions from 'src/commons/application/actions/SessionActions';
import { Role } from 'src/commons/application/ApplicationTypes';
import rootReducer from 'src/commons/application/reducers/RootReducer';
import { mockInitialStore } from 'src/commons/mocks/StoreMocks';
import { actions } from 'src/commons/utils/ActionsHelper';
import { assertType } from 'src/commons/utils/TypeHelper';
import WorkspaceActions from 'src/commons/workspace/WorkspaceActions';
import { EditorBinding, WorkspaceSettingsContext } from 'src/commons/WorkspaceSettingsContext';
import * as eventLogging from 'src/features/eventLogging';
import { Component as RootLayout } from 'src/routes/_layout';
import { describe, expect, test, vi } from 'vitest';

import { mockAssessments } from '../mocks/AssessmentMocks';
import AssessmentEntry from './AssessmentEntry';
import AssessmentWorkspace, { type AssessmentWorkspaceProps } from './AssessmentWorkspace';

vi.mock('disable-devtool', () => ({ default: vi.fn() }));
vi.mock('../navigationBar/NavigationBar', () => import('../utils/__fixtures__/EmptyComponent'));

const defaultProps = assertType<AssessmentWorkspaceProps>()({
  assessmentId: 0,
  notAttempted: true,
  canSave: true,
  assessmentConfiguration: {
    assessmentConfigId: 1,
    type: 'Missions',
    isManuallyGraded: true,
    isGradingAutoPublished: false,
    displayInDashboard: true,
    isMinigame: false,
    hasTokenCounter: false,
    hasVotingFeatures: false,
    hoursBeforeEarlyXpDecay: 48,
    earlySubmissionXp: 200,
    isAutosaveEnabled: true,
  },
  fromContestLeaderboard: false,
  questionId: 0,
});

const mockUndefinedAssessmentWorkspaceProps: AssessmentWorkspaceProps = {
  ...defaultProps,
};

const mockProgrammingAssessmentWorkspaceProps: AssessmentWorkspaceProps = {
  ...defaultProps,
  assessmentId: 1,
  questionId: 0,
};

const mockClosedProgrammingAssessmentWorkspaceProps: AssessmentWorkspaceProps = {
  ...mockProgrammingAssessmentWorkspaceProps,
  canSave: false,
};

const mockGradedProgrammingAssessmentWorkspaceProps: AssessmentWorkspaceProps = {
  ...defaultProps,
  assessmentId: 4,
  questionId: 0,
};

const mockMcqAssessmentWorkspaceProps: AssessmentWorkspaceProps = {
  ...defaultProps,
  assessmentId: 1,
  questionId: 2,
};

// set questionId to index 0 since contest voting only has 1 question
const mockContestVotingAssessmentWorkspaceProps: AssessmentWorkspaceProps = {
  ...defaultProps,
  assessmentId: 7,
  questionId: 0,
};

const mockStore = mockInitialStore({
  session: {
    assessments: Object.fromEntries(mockAssessments.map(assessment => [assessment.id, assessment])),
  },
});

const createMemoryRouterWithRoutes = (props: AssessmentWorkspaceProps) => {
  const routes = [
    {
      path: '/courses/1/missions/1/0',
      element: (
        <Provider store={mockStore}>
          <WorkspaceSettingsContext.Provider
            value={[{ editorBinding: EditorBinding.NONE }, vi.fn()]}
          >
            <AssessmentWorkspace {...props} />
          </WorkspaceSettingsContext.Provider>
        </Provider>
      ),
    },
  ];
  return (
    <RouterProvider
      router={createMemoryRouter(routes, {
        initialEntries: ['/courses/1/missions/1/0'],
        initialIndex: 0,
      })}
    />
  );
};

const renderElement = async (props: AssessmentWorkspaceProps) => {
  const app = render(createMemoryRouterWithRoutes(props));
  await act(() => app);
  return app;
};

const getEditor = () => screen.queryByTestId('Editor');
const getMCQChooser = () => screen.queryByTestId('MCQChooser');
const getQuestionNumberText = (curr: number, end: number) =>
  screen.queryByText(`Question ${curr} of ${end}`);
const getGradingResultTab = (tree: HTMLElement) => tree.querySelector('.GradingResult');
const getContestVotingTab = (tree: HTMLElement) => tree.querySelector('.ContestEntryVoting');

describe('AssessmentWorkspace', () => {
  test('AssessmentWorkspace page "loading" content renders correctly', async () => {
    const app = createMemoryRouterWithRoutes(mockUndefinedAssessmentWorkspaceProps);
    const { asFragment } = render(app);
    expect(asFragment()).toMatchSnapshot();

    screen.getByText('Getting mission ready...');
  });

  test('AssessmentWorkspace page with programming question renders correctly', async () => {
    const { container } = await renderElement(mockProgrammingAssessmentWorkspaceProps);

    expect(container).toMatchSnapshot();
    expect(getEditor()).toBeTruthy();
    expect(getMCQChooser()).toBeNull();
    expect(getQuestionNumberText(1, 5)).toBeTruthy();
    expect(getGradingResultTab(container)).toBeNull();
    expect(getContestVotingTab(container)).toBeNull();
  });

  test('AssessmentWorkspace page with overdue assessment renders correctly', async () => {
    const { container } = await renderElement(mockClosedProgrammingAssessmentWorkspaceProps);

    expect(container).toMatchSnapshot();
    expect(getEditor()).toBeTruthy();
    expect(getMCQChooser()).toBeNull();
    expect(getQuestionNumberText(1, 5)).toBeTruthy();
    expect(getGradingResultTab(container)).toBeNull();
    expect(getContestVotingTab(container)).toBeNull();
  });

  test('AssessmentWorkspace page with MCQ question renders correctly', async () => {
    const { container } = await renderElement(mockMcqAssessmentWorkspaceProps);

    expect(container).toMatchSnapshot();
    expect(getEditor()).toBeNull();
    expect(getMCQChooser()).toBeTruthy();
    expect(getQuestionNumberText(3, 5)).toBeTruthy();
    expect(getGradingResultTab(container)).toBeNull();
    expect(getContestVotingTab(container)).toBeNull();
  });

  test('AssessmentWorkspace page with ContestVoting question renders correctly', async () => {
    const { container } = await renderElement(mockContestVotingAssessmentWorkspaceProps);

    expect(container).toMatchSnapshot();
    expect(getEditor()).toBeTruthy();
    expect(getMCQChooser()).toBeNull();
    expect(getQuestionNumberText(1, 1)).toBeTruthy();
    expect(getGradingResultTab(container)).toBeNull();
    expect(getContestVotingTab(container)).toBeTruthy();
  });

  test('AssessmentWorkspace renders Grading tab correctly if the question has been graded', async () => {
    const { container } = await renderElement(mockGradedProgrammingAssessmentWorkspaceProps);

    expect(container).toMatchSnapshot();
    expect(getEditor()).toBeTruthy();
    expect(getMCQChooser()).toBeNull();
    expect(getQuestionNumberText(1, 2)).toBeTruthy();
    expect(getGradingResultTab(container)).toBeTruthy();
    expect(getContestVotingTab(container)).toBeNull();
  });
  test('an unlocked assessment waits for current exam status and retries a failed check', () => {
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: mockInitialStore({
        session: { role: Role.Student, enableExamMode: false, refreshStatus: 'ready' },
      }).getState(),
      middleware: () => [],
    });
    const dispatch = vi.spyOn(store, 'dispatch');
    const fetch = SessionActions.fetchAssessment(1);
    const router = createMemoryRouter([
      {
        Component: RootLayout,
        children: [
          {
            path: '/',
            element: (
              <AssessmentEntry {...mockProgrammingAssessmentWorkspaceProps} needsPassword={false} />
            ),
          },
        ],
      },
    ]);
    render(
      <Provider store={store}>
        <RouterProvider router={router} />
      </Provider>,
    );
    expect(store.getState().session.refreshStatus).toBe('loading');
    act(() => {
      store.dispatch(SessionActions.finishSessionRefresh('failed'));
    });
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(store.getState().session.refreshStatus).toBe('loading');
    expect(dispatch).not.toHaveBeenCalledWith(fetch);
    act(() => {
      store.dispatch(SessionActions.setCourseConfiguration({ enableExamMode: true }));
      store.dispatch(SessionActions.finishSessionRefresh('ready'));
    });
    expect(disableDevtool).toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith(fetch);
  });

  test('a password-protected assessment keeps its actual editor draft across pause and resume', async () => {
    const initSession = vi.spyOn(eventLogging, 'initSession');
    const prompt = vi.spyOn(window, 'prompt').mockReturnValue('assessment password');
    const store = configureStore({
      reducer: rootReducer,
      preloadedState: mockInitialStore({
        session: {
          role: Role.Student,
          enableExamMode: true,
          assessments: Object.fromEntries(
            mockAssessments.map(assessment => [assessment.id, { ...assessment, number: 'M1' }]),
          ),
        },
      }).getState(),
      middleware: () => [],
    });
    const dispatch = vi.spyOn(store, 'dispatch');
    const router = createMemoryRouter([
      {
        Component: RootLayout,
        children: [
          { path: '/other', element: <div>Other page</div> },
          {
            path: '/',
            element: <AssessmentEntry {...mockProgrammingAssessmentWorkspaceProps} needsPassword />,
          },
        ],
      },
    ]);
    render(
      <Provider store={store}>
        <RouterProvider router={router} />
      </Provider>,
    );
    expect(dispatch).toHaveBeenCalledWith(SessionActions.fetchUserAndCourse());
    expect(screen.queryByTestId('Editor')).not.toBeInTheDocument();
    act(() => {
      store.dispatch(SessionActions.finishSessionRefresh('ready'));
    });
    expect(dispatch).toHaveBeenCalledWith(SessionActions.fetchAssessment(1, 'assessment password'));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    const getAce = () =>
      (
        screen.getByTestId('Editor').querySelector('.ace_editor') as HTMLElement & {
          env: { editor: Ace.Editor };
        }
      ).env.editor;
    act(() => {
      getAce().setValue('const unsaved_draft = 42;', -1);
    });
    expect(store.getState().workspaces.assessment.hasUnsavedChanges).toBe(true);
    const fetches = () =>
      dispatch.mock.calls.filter(([action]) => action.type === SessionActions.fetchAssessment.type)
        .length;
    expect(fetches()).toBe(1);
    expect(initSession).toHaveBeenCalledTimes(1);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      expect(dispatch).toHaveBeenCalledWith(
        expect.objectContaining({ type: SessionActions.submitAnswer.type }),
      );
      act(() => {
        vi.mocked(disableDevtool).mock.calls[0][0]!.ondevtoolopen!(1, vi.fn());
      });
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(fetches()).toBe(1);
    } finally {
      vi.useRealTimers();
    }
    expect(screen.queryByTestId('Editor')).not.toBeInTheDocument();
    act(() => {
      store.dispatch(SessionActions.setExamPaused(true));
    });
    fireEvent.change(screen.getByLabelText('Course Resume Code'), { target: { value: 'resume' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(dispatch).toHaveBeenCalledWith(SessionActions.validateResumeCode('resume'));
    act(() => {
      store.dispatch(SessionActions.setExamPaused(false));
    });
    expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument();
    expect(getAce().getValue()).toBe('const unsaved_draft = 42;');
    expect(store.getState().workspaces.assessment.hasUnsavedChanges).toBe(true);
    expect(store.getState().workspaces.assessment.currentAssessment).toBe(1);
    expect(store.getState().workspaces.assessment.currentQuestion).toBe(0);
    expect(fetches()).toBe(1);
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(initSession).toHaveBeenCalledTimes(2);
    expect(initSession).toHaveBeenLastCalledWith(
      'M1/0',
      expect.objectContaining({
        editorValue: 'const unsaved_draft = 42;',
      }),
    );
    initSession.mockRestore();
    expect(dispatch).not.toHaveBeenCalledWith(actions.beginInterruptExecution('assessment'));
    act(() => {
      store.dispatch(WorkspaceActions.updateHasUnsavedChanges('assessment', false));
    });
    await act(() => router.navigate('/other'));
    expect(await screen.findByText('Other page')).toBeInTheDocument();
    await act(() => router.navigate(-1));
    act(() => {
      store.dispatch(SessionActions.finishSessionRefresh('ready'));
    });
    expect(await screen.findByTestId('Editor')).toBeInTheDocument();
    expect(fetches()).toBe(2);
    expect(prompt).toHaveBeenCalledTimes(2);
    prompt.mockRestore();
  });
});
