import { configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider, useParams } from 'react-router';
import createSagaMiddleware from 'redux-saga';
import { defaultSession, defaultState, Role } from 'src/commons/application/ApplicationTypes';
import rootReducer from 'src/commons/application/reducers/RootReducer';
import { QuestionTypes } from 'src/commons/assessment/AssessmentTypes';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import BackendSaga from 'src/commons/sagas/BackendSaga';
import type { GradingQuery } from 'src/features/grading/GradingTypes';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import GradingEditor from './GradingEditor';

const mocks = vi.hoisted(() => ({
  getGrading: vi.fn(),
  postGenerateComments: vi.fn(),
  postGrading: vi.fn(),
  showSimpleConfirmDialog: vi.fn(),
  showWarningMessage: vi.fn(),
}));

vi.mock('src/commons/navigation/NavigationPrompt', () => ({
  default: ({ when }: { when: boolean }) => (
    <div data-testid="navigation-prompt" data-when={String(when)} />
  ),
}));
vi.mock('src/commons/sagas/RequestsSaga', async importOriginal => ({
  ...(await importOriginal<typeof import('src/commons/sagas/RequestsSaga')>()),
  getGrading: mocks.getGrading,
  postGenerateComments: mocks.postGenerateComments,
  postGrading: mocks.postGrading,
}));
vi.mock('src/commons/utils/DialogHelper', async importOriginal => ({
  ...(await importOriginal<typeof import('src/commons/utils/DialogHelper')>()),
  showSimpleConfirmDialog: mocks.showSimpleConfirmDialog,
}));
vi.mock('src/commons/utils/notifications/NotificationsHelper', async importOriginal => ({
  ...(await importOriginal<typeof import('src/commons/utils/notifications/NotificationsHelper')>()),
  showSuccessMessage: vi.fn(),
  showWarningMessage: mocks.showWarningMessage,
}));

const SUBMISSION_ID = 100;
const QUESTION_1_ID = 1;
const QUESTION_2_ID = 2;
const ANSWER_1_ID = 10;
const ANSWER_2_ID = 20;

function makeGradingQuery(): GradingQuery {
  return {
    enable_llm_grading: true,
    assessment: {
      id: 1,
      number: 'M1',
      title: 'Mission 1',
      coverPicture: '',
      reading: '',
      story: '',
      summaryLong: '',
      summaryShort: '',
    },
    answers: [
      {
        id: ANSWER_1_ID,
        prompts: [{ role: 'Course', content: 'prompt' }],
        autogradingResults: [],
        autoGradingStatus: 'none',
        student: { id: 1, name: 'Student', username: 'student' },
        question: {
          id: QUESTION_1_ID,
          type: QuestionTypes.programming,
          answer: 'const x = 1;',
          autogradingResults: [],
          content: 'Q1',
          lastModifiedAt: '2026-01-01T00:00:00Z',
          library: { chapter: 1, external: { name: 'NONE' as any, symbols: [] }, globals: [] },
          maxXp: 100,
          xp: 0,
          prepend: '',
          postpend: '',
          solution: null,
          solutionTemplate: '',
          testcases: [],
        },
        grade: { xp: 0, xpAdjustment: 0, comments: '', gradedAt: '2026-01-01T00:00:00Z' },
        ai_comments: {
          comments: ['Comment A', 'Comment B', 'Comment C'],
          selectedIndices: [0],
          selectedEdits: {},
        },
      },
      {
        id: ANSWER_2_ID,
        prompts: [{ role: 'Course', content: 'prompt' }],
        autogradingResults: [],
        autoGradingStatus: 'none',
        student: { id: 1, name: 'Student', username: 'student' },
        question: {
          id: QUESTION_2_ID,
          type: QuestionTypes.programming,
          answer: 'const y = 2;',
          autogradingResults: [],
          content: 'Q2',
          lastModifiedAt: '2026-01-01T00:00:00Z',
          library: { chapter: 1, external: { name: 'NONE' as any, symbols: [] }, globals: [] },
          maxXp: 100,
          xp: 0,
          prepend: '',
          postpend: '',
          solution: null,
          solutionTemplate: '',
          testcases: [],
        },
        grade: { xp: 0, xpAdjustment: 0, comments: '', gradedAt: '2026-01-01T00:00:00Z' },
        ai_comments: {
          comments: ['Q2 Comment A', 'Q2 Comment B', 'Q2 Comment C'],
          selectedIndices: [],
          selectedEdits: {},
        },
      },
    ],
  };
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/**
 * Mounts a keyed GradingEditor connected to a real Redux store, real BackendSaga,
 * and real react-router memory router, mirroring GradingWorkspace.
 */
function renderWorkspaceHarness(grading: GradingQuery = makeGradingQuery()) {
  const sagaMiddleware = createSagaMiddleware();

  function KeyedRouteEditor() {
    const { questionId: questionIndexParam } = useParams();
    const questionIndex = Number(questionIndexParam ?? '0');
    const liveGrading = useAppSelector(state => state.session.gradings[SUBMISSION_ID]);
    const answer = liveGrading.answers[questionIndex];

    return (
      <GradingEditor
        key={`${SUBMISSION_ID}-${questionIndex}`}
        prompts={answer.prompts}
        answer_id={answer.id}
        solution={null}
        assessmentId={liveGrading.assessment.id}
        questionId={answer.question.id}
        submissionId={SUBMISSION_ID}
        initialXp={answer.grade.xp}
        xpAdjustment={answer.grade.xpAdjustment}
        maxXp={answer.question.maxXp}
        studentNames={[answer.student.name]}
        studentUsernames={[answer.student.username]}
        is_llm={Boolean(liveGrading.enable_llm_grading)}
        comments={answer.grade.comments ?? ''}
        autoGradingStatus={answer.autoGradingStatus || 'none'}
        autoGradingResults={answer.autogradingResults}
        studentAnswer="answer"
        gradedAt={answer.grade.gradedAt}
        ai_comments={answer.ai_comments}
      />
    );
  }

  const router = createMemoryRouter(
    [{ path: '/courses/1/grading/:submissionId/:questionId', element: <KeyedRouteEditor /> }],
    { initialEntries: [`/courses/1/grading/${SUBMISSION_ID}/0`] },
  );

  const store = configureStore({
    reducer: rootReducer,
    middleware: getDefaultMiddleware =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }).concat(
        sagaMiddleware,
      ),
    preloadedState: {
      ...defaultState,
      router,
      session: {
        ...defaultSession,
        accessToken: 'access',
        refreshToken: 'refresh',
        courseId: 1,
        role: Role.Staff,
        gradings: { [SUBMISSION_ID]: grading },
      },
      workspaces: {
        ...defaultState.workspaces,
        grading: {
          ...defaultState.workspaces.grading,
          currentSubmission: SUBMISSION_ID,
          currentQuestion: 0,
        },
      },
    },
  });

  const sagaTask = sagaMiddleware.run(BackendSaga);
  const view = render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );

  return {
    store,
    router,
    ...view,
    cleanup: () => {
      view.unmount();
      sagaTask.cancel();
    },
  };
}

describe('GradingEditor atomic single-request save and question switching', () => {
  beforeEach(() => {
    mocks.getGrading.mockReset();
    mocks.postGenerateComments.mockReset();
    mocks.postGrading.mockReset().mockResolvedValue({ ok: true });
    mocks.showSimpleConfirmDialog.mockReset().mockResolvedValue(true);
    mocks.showWarningMessage.mockReset();
  });

  test('saves grade and changed AI comments in one request, turns clean, and omits aiComments on repeat unchanged save', async () => {
    const harness = renderWorkspaceHarness();
    try {
      fireEvent.click(screen.getAllByRole('checkbox')[1]);
      expect(screen.getByTestId('navigation-prompt')).toHaveAttribute('data-when', 'true');

      fireEvent.click(screen.getByText('Save Changes'));

      await vi.waitFor(() => {
        expect(screen.getByTestId('navigation-prompt')).toHaveAttribute('data-when', 'false');
      });

      expect(mocks.postGrading).toHaveBeenCalledTimes(1);
      expect(mocks.postGrading).toHaveBeenCalledWith(
        SUBMISSION_ID,
        QUESTION_1_ID,
        0,
        { accessToken: 'access', refreshToken: 'refresh' },
        '',
        { selectedIndices: [0, 1], edits: {} },
      );

      // Repeat save with no AI selection changes omits aiComments from postGrading
      fireEvent.click(screen.getByText('Save Changes'));
      await vi.waitFor(() => expect(mocks.postGrading).toHaveBeenCalledTimes(2));
      expect(mocks.postGrading).toHaveBeenLastCalledWith(
        SUBMISSION_ID,
        QUESTION_1_ID,
        0,
        { accessToken: 'access', refreshToken: 'refresh' },
        '',
      );
    } finally {
      harness.cleanup();
    }
  });

  test('Save and Continue navigates to clean Q2 and lets Q2 save identical comment indices as Q1', async () => {
    const harness = renderWorkspaceHarness();
    try {
      fireEvent.click(screen.getAllByRole('checkbox')[1]);
      fireEvent.click(screen.getByText('Save and Continue'));

      await vi.waitFor(() => {
        expect(harness.router.state.location.pathname).toBe(
          `/courses/1/grading/${SUBMISSION_ID}/1`,
        );
      });
      await screen.findByText('Q2 Comment A');

      expect(screen.getByTestId('navigation-prompt')).toHaveAttribute('data-when', 'false');
      expect(mocks.postGrading).toHaveBeenCalledTimes(1);
      expect(mocks.postGrading).toHaveBeenCalledWith(
        SUBMISSION_ID,
        QUESTION_1_ID,
        0,
        expect.anything(),
        '',
        { selectedIndices: [0, 1], edits: {} },
      );

      // Select [0, 1] on Q2 (same indices as Q1) -> must still include aiComments for Q2
      const q2Checkboxes = screen.getAllByRole('checkbox');
      fireEvent.click(q2Checkboxes[0]);
      fireEvent.click(q2Checkboxes[1]);
      fireEvent.click(screen.getByText('Save Changes'));

      await vi.waitFor(() => expect(mocks.postGrading).toHaveBeenCalledTimes(2));
      expect(mocks.postGrading).toHaveBeenLastCalledWith(
        SUBMISSION_ID,
        QUESTION_2_ID,
        0,
        expect.anything(),
        '',
        { selectedIndices: [0, 1], edits: {} },
      );
      await vi.waitFor(() => {
        expect(screen.getByTestId('navigation-prompt')).toHaveAttribute('data-when', 'false');
      });
    } finally {
      harness.cleanup();
    }
  });

  test('disables controls while saving, keeps draft dirty on failure, and does not navigate', async () => {
    const deferred = createDeferred<{ ok: boolean; status: number; text: () => Promise<string> }>();
    mocks.postGrading.mockReturnValueOnce(deferred.promise);

    const harness = renderWorkspaceHarness();
    try {
      fireEvent.click(screen.getAllByRole('checkbox')[1]);
      fireEvent.click(screen.getByText('Save and Continue'));

      await vi.waitFor(() => {
        expect(screen.getByText('Save Changes').closest('[aria-disabled="true"]')).not.toBeNull();
        expect(
          screen.getByText('Discard Changes').closest('[aria-disabled="true"]'),
        ).not.toBeNull();
        expect(
          screen.getByText('Save and Continue').closest('[aria-disabled="true"]'),
        ).not.toBeNull();
      });

      await act(async () => {
        deferred.resolve({ ok: false, status: 500, text: async () => 'Server error' });
      });

      await vi.waitFor(() => {
        expect(screen.getByText('Save Changes').closest('[aria-disabled="true"]')).toBeNull();
      });

      expect(harness.router.state.location.pathname).toBe(`/courses/1/grading/${SUBMISSION_ID}/0`);
      expect(screen.getAllByRole('checkbox')[1]).toBeChecked();
      expect(screen.getByTestId('navigation-prompt')).toHaveAttribute('data-when', 'true');
      expect(
        harness.store.getState().session.gradings[SUBMISSION_ID].answers[0].ai_comments
          ?.selectedIndices,
      ).toEqual([0]);
    } finally {
      harness.cleanup();
    }
  });

  test('leaving Q1 mid-save keeps Q2 interactive and still commits Q1 on success', async () => {
    const q1SaveDeferred = createDeferred<{ ok: boolean }>();
    mocks.postGrading.mockReturnValueOnce(q1SaveDeferred.promise);

    const harness = renderWorkspaceHarness();
    try {
      fireEvent.click(screen.getAllByRole('checkbox')[1]);
      fireEvent.click(screen.getByText('Save Changes'));

      await vi.waitFor(() => expect(mocks.postGrading).toHaveBeenCalledTimes(1));

      // Navigate to Q2 while Q1's save is still in flight
      await act(async () => {
        await harness.router.navigate(`/courses/1/grading/${SUBMISSION_ID}/1`);
      });
      await screen.findByText('Q2 Comment A');

      // Q2 controls must NOT be disabled by Q1's in-flight save
      expect(screen.getByText('Save Changes').closest('[aria-disabled="true"]')).toBeNull();

      // Q1 finishes in the background -> updates Q1 in Redux with no rollback or errors
      await act(async () => {
        q1SaveDeferred.resolve({ ok: true });
      });

      await vi.waitFor(() => {
        expect(
          harness.store.getState().session.gradings[SUBMISSION_ID].answers[0].ai_comments
            ?.selectedIndices,
        ).toEqual([0, 1]);
      });
      expect(mocks.showWarningMessage).not.toHaveBeenCalled();
    } finally {
      harness.cleanup();
    }
  });

  test('syncs generated and re-generated comments to Redux across question switches', async () => {
    const grading = makeGradingQuery();
    grading.answers[0].ai_comments = { comments: [], selectedIndices: [], selectedEdits: {} };

    mocks.postGenerateComments
      .mockResolvedValueOnce({ comments: ['Gen 1', 'Gen 2'] })
      .mockResolvedValueOnce({ comments: ['Regen 1', 'Regen 2'] });

    const harness = renderWorkspaceHarness(grading);
    try {
      fireEvent.click(screen.getByText('Generate Comments'));
      await screen.findByText('Gen 1');

      // Switch to Q2 and back to Q1 -> generated comments remain in Redux
      await act(async () => {
        await harness.router.navigate(`/courses/1/grading/${SUBMISSION_ID}/1`);
      });
      await screen.findByText('Q2 Comment A');
      await act(async () => {
        await harness.router.navigate(`/courses/1/grading/${SUBMISSION_ID}/0`);
      });
      await screen.findByText('Gen 1');

      // Save [0], then re-generate, then select [0] again -> must still send aiComments
      fireEvent.click(screen.getAllByRole('checkbox')[0]);
      fireEvent.click(screen.getByText('Save Changes'));
      await vi.waitFor(() => expect(mocks.postGrading).toHaveBeenCalledTimes(1));

      fireEvent.click(screen.getByText('Re-generate Comments'));
      await screen.findByText('Regen 1');

      fireEvent.click(screen.getAllByRole('checkbox')[0]);
      fireEvent.click(screen.getByText('Save Changes'));
      await vi.waitFor(() => expect(mocks.postGrading).toHaveBeenCalledTimes(2));
      expect(mocks.postGrading).toHaveBeenLastCalledWith(
        SUBMISSION_ID,
        QUESTION_1_ID,
        0,
        expect.anything(),
        '',
        { selectedIndices: [0], edits: {} },
      );
    } finally {
      harness.cleanup();
    }
  });

  test('sends the revision of the response that the selection was made on', async () => {
    const grading = makeGradingQuery();
    grading.answers[0].ai_comments!.responseRevision = 'rev-1';
    mocks.postGenerateComments.mockResolvedValueOnce({
      comments: ['Regen 1', 'Regen 2'],
      responseRevision: 'rev-2',
    });

    const harness = renderWorkspaceHarness(grading);
    try {
      for (const expected of [
        { selectedIndices: [0, 1], edits: {}, responseRevision: 'rev-1' },
        { selectedIndices: [0], edits: {}, responseRevision: 'rev-1' },
      ]) {
        mocks.postGrading.mockClear();
        fireEvent.click(screen.getAllByRole('checkbox')[1]);
        fireEvent.click(screen.getByText('Save Changes'));
        await vi.waitFor(() => {
          expect(screen.getByTestId('navigation-prompt')).toHaveAttribute('data-when', 'false');
        });
        expect(mocks.postGrading.mock.lastCall?.[5]).toEqual(expected);
      }

      fireEvent.click(screen.getByText('Re-generate Comments'));
      await screen.findByText('Regen 1');
      fireEvent.click(screen.getAllByRole('checkbox')[1]);
      fireEvent.click(screen.getByText('Save Changes'));
      await vi.waitFor(() => expect(mocks.postGrading).toHaveBeenCalledTimes(2));
      expect(mocks.postGrading.mock.lastCall?.[5]).toEqual({
        selectedIndices: [1],
        edits: {},
        responseRevision: 'rev-2',
      });
    } finally {
      harness.cleanup();
    }
  });

  test('shows the current comments and keeps the draft when the save is rejected as stale', async () => {
    const grading = makeGradingQuery();
    grading.answers[0].ai_comments!.responseRevision = 'rev-1';
    const current = makeGradingQuery();
    current.answers[0].ai_comments = {
      comments: ['Newer A', 'Newer B'],
      selectedIndices: [],
      selectedEdits: {},
      responseRevision: 'rev-2',
    };
    mocks.getGrading.mockResolvedValue(current);
    mocks.postGrading.mockResolvedValueOnce({
      ok: false,
      status: 409,
      text: async () => 'AI comments have been regenerated.',
    });

    const harness = renderWorkspaceHarness(grading);
    try {
      const xpInput = screen.getByRole('spinbutton');
      fireEvent.change(xpInput, { target: { value: '25' } });
      fireEvent.click(screen.getAllByRole('checkbox')[1]);
      fireEvent.click(screen.getByText('Save Changes'));

      await screen.findByText('Newer A');
      expect(mocks.showWarningMessage).toHaveBeenCalledWith('AI comments have been regenerated.');
      expect(screen.queryByText('Comment A')).toBeNull();
      screen.getAllByRole('checkbox').forEach(box => expect(box).not.toBeChecked());
      expect(xpInput).toHaveValue('25');

      fireEvent.click(screen.getAllByRole('checkbox')[1]);
      fireEvent.click(screen.getByText('Save Changes'));
      await vi.waitFor(() => expect(mocks.postGrading).toHaveBeenCalledTimes(2));
      expect(mocks.postGrading.mock.lastCall?.[2]).toBe(25);
      expect(mocks.postGrading.mock.lastCall?.[5]).toEqual({
        selectedIndices: [1],
        edits: {},
        responseRevision: 'rev-2',
      });
    } finally {
      harness.cleanup();
    }
  });

  test('disables save and discard controls while comments are re-generating', async () => {
    const generateDeferred = createDeferred<{ comments: string[] }>();
    mocks.postGenerateComments.mockReturnValueOnce(generateDeferred.promise);

    const harness = renderWorkspaceHarness();
    try {
      fireEvent.click(screen.getByText('Re-generate Comments'));

      await vi.waitFor(() => expect(mocks.postGenerateComments).toHaveBeenCalledTimes(1));

      expect(screen.getByText('Save Changes').closest('[aria-disabled="true"]')).not.toBeNull();
      expect(screen.getByText('Discard Changes').closest('[aria-disabled="true"]')).not.toBeNull();
      expect(
        screen.getByText('Save and Continue').closest('[aria-disabled="true"]'),
      ).not.toBeNull();

      fireEvent.click(screen.getByText('Save Changes'));
      expect(mocks.postGrading).not.toHaveBeenCalled();

      await act(async () => {
        generateDeferred.resolve({ comments: ['Fresh 1', 'Fresh 2'] });
      });

      await screen.findByText('Fresh 1');
      expect(screen.getByText('Save Changes').closest('[aria-disabled="true"]')).toBeNull();
    } finally {
      harness.cleanup();
    }
  });

  test('does not mark suggestions with leading newlines as edited when selected untouched', async () => {
    const grading = makeGradingQuery();
    grading.answers[0].ai_comments = {
      comments: ['\n\nGood use of recursion', 'Consider edge cases'],
      selectedIndices: [],
      selectedEdits: {},
    };

    const harness = renderWorkspaceHarness(grading);
    try {
      fireEvent.click(screen.getAllByRole('checkbox')[0]);
      fireEvent.click(screen.getByText('Save Changes'));

      await vi.waitFor(() => expect(mocks.postGrading).toHaveBeenCalledTimes(1));
      expect(mocks.postGrading).toHaveBeenLastCalledWith(
        SUBMISSION_ID,
        QUESTION_1_ID,
        0,
        expect.anything(),
        '',
        { selectedIndices: [0], edits: {} },
      );
    } finally {
      harness.cleanup();
    }
  });

  test('associates AI comment checkboxes with their suggestion text and keeps focusable labeled textareas', () => {
    const harness = renderWorkspaceHarness();
    try {
      const commentACheckbox = screen.getByRole('checkbox', { name: 'Comment A' });
      const commentBCheckbox = screen.getByRole('checkbox', { name: 'Comment B' });
      expect(commentACheckbox).toBeChecked();
      expect(commentBCheckbox).not.toBeChecked();

      fireEvent.click(screen.getByText('Comment B'));
      expect(commentBCheckbox).toBeChecked();

      const firstTextarea = screen.getByLabelText('AI comment 1');
      const secondTextarea = screen.getByLabelText('AI comment 2');
      expect(firstTextarea.style.outline).not.toBe('none');
      expect(secondTextarea.style.outline).not.toBe('none');
    } finally {
      harness.cleanup();
    }
  });

  test('warns and blocks saving when a selected AI comment is edited to blank text', () => {
    const harness = renderWorkspaceHarness();
    try {
      const firstTextarea = screen.getByLabelText('AI comment 1');
      fireEvent.change(firstTextarea, { target: { value: '   ' } });
      fireEvent.click(screen.getByText('Save Changes'));

      expect(mocks.showWarningMessage).toHaveBeenCalledWith(
        'Selected AI comments cannot be empty.',
      );
      expect(mocks.postGrading).not.toHaveBeenCalled();
    } finally {
      harness.cleanup();
    }
  });
});
