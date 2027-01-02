import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, useParams } from 'react-router';
import SessionActions from 'src/commons/application/actions/SessionActions';
import { Role } from 'src/commons/application/ApplicationTypes';
import {
  answer,
  resetBackend,
  sent,
  sentRequests,
  settle,
  store,
  successes,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { backendWrapper } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import { actions } from 'src/commons/utils/ActionsHelper';
import { showSimpleConfirmDialog } from 'src/commons/utils/DialogHelper';
import WorkspaceActions from 'src/commons/workspace/WorkspaceActions';
import { queryClient } from 'src/queryClient';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { answerGrading, GRADING } from '../__fixtures__/gradingBackend';
import GradingWorkspace from './GradingWorkspace';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});
vi.mock('src/commons/utils/DialogHelper', () => ({
  showSimpleConfirmDialog: vi.fn(async () => true),
  showSimpleErrorDialog: vi.fn(),
}));
vi.mock('src/commons/workspace/Workspace', () => ({
  default: ({ controlBarProps, sideContentProps }: any) => (
    <>
      {controlBarProps.flowButtons}
      {sideContentProps.tabs.leadingTabs[0].body}
    </>
  ),
}));

const GRADE = 'POST courses/1/admin/grading/3/2';
const AUTOGRADE = `${GRADE}/autograde`;

function GradingPage() {
  const { questionId } = useParams();
  return <GradingWorkspace submissionId={3} questionId={Number(questionId)} />;
}

async function open(questionId = 0) {
  const router = createMemoryRouter(
    [
      { path: '/courses/1/grading/3/:questionId', element: <GradingPage /> },
      { path: '/courses/1/grading', element: 'The list' },
    ],
    { initialEntries: [`/courses/1/grading/3/${questionId}`] },
  );
  store.dispatch(actions.updateReactRouter({ navigate: router.navigate } as any));
  const view = render(<RouterProvider router={router} />, { wrapper: backendWrapper() });
  await act(settle);
  return { ...view, pathname: () => router.state.location.pathname };
}

const editorValue = () => store.getState().workspaces.grading.editorTabs[0].value;
const adjustment = () => screen.getByPlaceholderText('-100 to 100');
const comment = () => screen.getByRole('textbox', { name: '' });
const click = async (name: RegExp) => {
  fireEvent.click(screen.getByRole('button', { name }));
  // Not in `act`, which holds back the update that lets the page be left without a prompt
  await waitFor(settle);
};
async function grade(xp: string, text: string, button = /Save Changes/) {
  fireEvent.change(adjustment(), { target: { value: xp } });
  fireEvent.change(comment(), { target: { value: text } });
  await click(button);
}

beforeEach(() => {
  resetBackend();
  vi.mocked(showSimpleConfirmDialog).mockClear();
  answerGrading([{ id: 2 }, { id: 4 }]);
});

describe('a submission', () => {
  test('is shown with its student, marking scheme, XP and answer', async () => {
    await open();

    expect(sentRequests()).toContainEqual({ request: GRADING, token: 'access' });
    expect(screen.getByText('Ada (e1)')).toBeInTheDocument();
    expect(screen.getByText('return 1;')).toBeInTheDocument();
    expect(screen.getByText('100 / 200', { selector: '.final-xp div' })).toBeInTheDocument();
    expect(editorValue()).toBe('answer 2;');
    expect(warnings()).toEqual([]);
  });

  test('that was graded before is shown with its grade and grader', async () => {
    const graded = {
      grader: { id: 1, name: 'Grace' },
      gradedAt: '2030-01-01T00:00:00Z',
      xpAdjustment: 50,
      comments: 'Good',
    };
    answerGrading([{ grade: graded }]);
    await open();

    expect(adjustment()).toHaveValue('50');
    expect(comment()).toHaveValue('Good');
    expect(screen.getByText('Grace')).toBeInTheDocument();
  });

  test('of a team is shown with its members', async () => {
    const team = [
      { id: 1, name: 'Ada', username: 'e1' },
      { id: 2, name: 'Alan', username: 'e2' },
    ];
    answerGrading([{ student: {}, team }]);
    await open();

    expect(screen.getByText(/\(e1\)/)).toBeInTheDocument();
    expect(screen.getByText(/\(e2\)/)).toBeInTheDocument();
  });

  test('without an answer starts from the template', async () => {
    answerGrading([{ question: { answer: null } }]);
    await open();

    expect(editorValue()).toContain('template;');
  });

  test('with a multiple choice question is shown', async () => {
    const choices = [{ id: 0, content: 'A', hint: null }];
    answerGrading([{ question: { type: 'mcq', answer: 0, choices, testcases: undefined } }]);
    await open();

    expect(screen.getByText('Ada (e1)')).toBeInTheDocument();
    expect(warnings()).toEqual([]);
  });

  test('that cannot be fetched is reported', async () => {
    answer(GRADING, { status: 500 });
    await open();

    expect(warnings()).toEqual(['Error while communicating with backend: 500 ']);
    expect(screen.queryByText('Ada (e1)')).not.toBeInTheDocument();
  });

  test('without the question of the URL leads back to the list', async () => {
    const { pathname } = await open(2);

    await vi.waitFor(() => expect(pathname()).toBe('/courses/1/grading'));
  });

  test('is fetched again each time that it is opened', async () => {
    const { unmount } = await open();
    unmount();
    answerGrading([{ grade: { comments: 'By someone else' } }]);
    await open();

    expect(sent().filter(request => request === GRADING)).toHaveLength(2);
    expect(store.getState().workspaces.grading.currentSubmission).toBe(3);
  });
});

describe('a submission that is opened again', () => {
  test.each([
    ['shortly after', false],
    ['once its copy is gone', true],
  ])('%s starts from the answer, not from what was edited to debug it', async (_, isEvicted) => {
    const { unmount } = await open();
    act(() => {
      store.dispatch(WorkspaceActions.updateEditorValue('grading', 0, 'debugging;'));
    });
    unmount();
    if (isEvicted) {
      queryClient.clear();
    }
    await open();

    expect(editorValue()).toBe('answer 2;');
  });
});

describe('a grade', () => {
  test('without an adjustment takes back the one from before', async () => {
    answerGrading([{ id: 2, grade: { xpAdjustment: 50, comments: 'Good' } }]);
    await open();
    await grade('0', 'Good');

    expect(sentRequests()).toContainEqual(
      expect.objectContaining({
        request: GRADE,
        body: { grading: { xpAdjustment: 0, comments: 'Good' } },
      }),
    );
  });

  test('is saved with its comment', async () => {
    await open();
    await grade('50', 'Great');

    expect(sentRequests()).toContainEqual({
      request: GRADE,
      token: 'access',
      body: { grading: { xpAdjustment: 50, comments: 'Great' } },
    });
    expect(successes()).toEqual(['Submitted!']);
    expect(adjustment()).toHaveValue('50');
    expect(comment()).toHaveValue('Great');
  });

  test('is still there after looking at the next question', async () => {
    await open();
    await grade('50', 'Great', /Save and Continue/);
    expect(comment()).toHaveValue('');
    await click(/Previous/);

    expect(adjustment()).toHaveValue('50');
    expect(comment()).toHaveValue('Great');
  });

  test.each([
    [400, '', 'Error while communicating with backend: 400 '],
    [409, 'Taken', 'Taken'],
  ])(
    'that is refused with %i is reported, and stays to be saved',
    async (status, text, message) => {
      answer(GRADE, { status, text });
      await open();
      await grade('50', 'Great');

      expect(warnings()).toContain(message);
      expect(successes()).toEqual([]);
      expect(comment()).toHaveValue('Great');
    },
  );

  test('is not open to a student', async () => {
    store.dispatch(SessionActions.setCourseRegistration({ role: Role.Student }));
    await open();
    await grade('50', 'Great');

    expect(sent()).not.toContain(GRADE);
    expect(warnings()).toEqual(['Only staff can submit answers.']);
  });
});

describe('saving and continuing', () => {
  test('leads to the next question', async () => {
    const { pathname } = await open();
    await grade('50', 'Great', /Save and Continue/);

    expect(sent()).toContain(GRADE);
    expect(pathname()).toBe('/courses/1/grading/3/1');
    await vi.waitFor(() => expect(editorValue()).toBe('answer 4;'));
  });

  test('leads from the last question back to the list', async () => {
    const { pathname } = await open(1);
    await grade('50', 'Great', /Save and Continue/);

    expect(sent()).toContain('POST courses/1/admin/grading/3/4');
    await vi.waitFor(() => expect(pathname()).toBe('/courses/1/grading'));
  });
});

describe('regrading an answer', () => {
  const regrade = async (container: HTMLElement) => {
    fireEvent.click(container.querySelector('[data-icon="refresh"]')!.closest('button')!);
    await act(settle);
  };

  test('is queued once it is confirmed', async () => {
    const { container } = await open();
    await regrade(container);

    expect(sent()).toContain(AUTOGRADE);
    expect(successes()).toEqual(['Autograde job queued successfully.']);
  });

  test('is not queued otherwise', async () => {
    vi.mocked(showSimpleConfirmDialog).mockResolvedValueOnce(false);
    const { container } = await open();
    await regrade(container);

    expect(sent()).not.toContain(AUTOGRADE);
  });

  test.each([400, 409, 500])('that is answered with %i is reported', async status => {
    answer(AUTOGRADE, { status });
    const { container } = await open();
    await regrade(container);

    expect(warnings()).toContain('Failed to queue autograde job.');
    expect(successes()).toEqual([]);
  });
});
