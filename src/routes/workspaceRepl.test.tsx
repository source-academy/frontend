/**
 * The REPL of each page that has one, used as a user does, with real stores and sagas and only the
 * worker faked.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { mockAssessmentQuestions, mockLibrary } from 'src/commons/mocks/AssessmentMocks';
import { serveEvaluators, setUp } from 'src/commons/sagas/__fixtures__/executionApp';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('src/features/conductor/createConductor', () => ({ createConductor: vi.fn() }));
vi.mock('@blueprintjs/core', async importOriginal => ({
  ...(await importOriginal()),
  // Its first state gives CSS that the test environment rejects.
  Slider: () => null,
}));

vi.setConfig({ testTimeout: 30_000 });

beforeEach(serveEvaluators);
afterEach(cleanup);

type App = Awaited<ReturnType<typeof setUp>>;

const programming = (app: App) => ({
  ...mockAssessmentQuestions.find(question => question.type === 'programming')!,
  library: { ...mockLibrary, language: app.languageId, evaluator: app.evaluatorId },
  graderLibrary: { ...mockLibrary, chapter: -1 },
  prepend: '',
  postpend: '',
  testcases: [],
  testcasesPrivate: [],
  autogradingResults: [],
  editorValue: 'program',
  answer: 'program',
});

const pages: Record<string, (app: App) => Promise<React.ReactElement>> = {
  Playground: async () => {
    const { default: Playground } = await import('src/features/playground/Playground');
    return <Playground />;
  },
  assessment: async app => {
    const [{ default: AssessmentWorkspace }, { default: SessionActions }] = await Promise.all([
      import('src/features/assessments/workspace/AssessmentWorkspace'),
      import('src/commons/application/actions/SessionActions'),
    ]);
    app.store.dispatch(
      SessionActions.updateAssessment({
        id: 3,
        type: 'Missions',
        title: 'Mission',
        longSummary: '',
        questions: [programming(app)],
      } as any),
    );
    return (
      <AssessmentWorkspace
        assessmentId={3}
        questionId={0}
        needsPassword={false}
        notAttempted={false}
        canSave
        fromContestLeaderboard={false}
        assessmentConfiguration={{ type: 'Missions' } as any}
      />
    );
  },
  grading: async app => {
    const [{ default: GradingWorkspace }, { default: SessionActions }] = await Promise.all([
      import('src/features/grading/workspace/GradingWorkspace'),
      import('src/commons/application/actions/SessionActions'),
    ]);
    app.store.dispatch(SessionActions.setTokens({ accessToken: 'a', refreshToken: 'r' }));
    app.store.dispatch(
      SessionActions.updateGrading(3, {
        assessment: {},
        answers: [
          {
            question: { ...programming(app), solution: null },
            student: { name: 'Bob', username: 'e1' },
            grade: { xp: 0, xpAdjustment: 0 },
          },
        ],
      } as any),
    );
    return <GradingWorkspace submissionId={3} questionId={0} />;
  },
  editing: async app => {
    const [{ default: EditingWorkspace }, { storeLocalAssessment }] = await Promise.all([
      import('src/features/assessments/editing/EditingWorkspace'),
      import('src/features/assessments/editing/XMLParserHelper'),
    ]);
    storeLocalAssessment({
      id: -1,
      type: 'Missions',
      title: 'Mission',
      longSummary: '',
      globalDeployment: mockLibrary,
      graderDeployment: mockLibrary,
      questions: [programming(app)],
    } as any);
    return (
      <EditingWorkspace
        assessmentId={-1}
        questionId={0}
        assessmentOverview={{ id: -1, maxXp: 0 } as any}
        updateAssessmentOverview={() => {}}
        notAttempted
        closeDate=""
      />
    );
  },
};

/** Opens the page, runs the program of its editor, and lets the run finish. */
async function open(page: string) {
  const app = await setUp();
  const { WorkspaceSettingsContext, EditorBinding } =
    await import('src/commons/WorkspaceSettingsContext');
  const element = await pages[page](app);
  const router = createMemoryRouter([
    {
      path: '*',
      element: (
        <Provider store={app.store}>
          <QueryClientProvider client={new QueryClient()}>
            <WorkspaceSettingsContext.Provider
              value={[{ editorBinding: EditorBinding.NONE }, () => {}]}
            >
              {element}
            </WorkspaceSettingsContext.Provider>
          </QueryClientProvider>
        </Provider>
      ),
    },
  ]);
  const view = render(<RouterProvider router={router} />);

  const input = () => (view.container.querySelector('.Repl .ace_editor') as any).env.editor;
  const typed = () => input().getValue() as string;
  const type = (value: string) => act(() => void input().setValue(value, 1));
  const press = (command: 'evaluate' | 'browseHistoryUp' | 'browseHistoryDown') =>
    act(() => void input().execCommand(command));
  const repl = () =>
    [...view.container.querySelectorAll('.repl-output-parent > :not(.row)')].map(
      card => card.textContent,
    );
  const button = (label: string) => view.queryByText(label);

  fireEvent.click(await view.findByText('Run'));
  const worker = await app.started();

  /** Ends the chunk that the worker is on, having printed `line`. */
  const finish = (line: string) => {
    worker.print(line);
    worker.done();
  };

  return { ...app, view, worker, finish, typed, type, press, repl, button };
}

describe.each(Object.keys(pages))('the REPL of the %s page', page => {
  test('evaluates a line on Shift-Enter, and empties its input', async () => {
    const app = await open(page);
    app.finish('out');
    await vi.waitFor(() => expect(app.repl()).toEqual(['out']));

    app.type('line');
    app.press('evaluate');

    await vi.waitFor(() => expect(app.worker.chunks).toEqual(['line']));
    app.finish('of line');
    await vi.waitFor(() => expect(app.repl()).toEqual(['out', 'line', 'of line']));
    expect(app.typed()).toBe('');
  });

  test('brings back earlier lines with the arrow keys', async () => {
    const app = await open(page);
    app.finish('out');
    for (const [index, line] of ['first', 'second'].entries()) {
      app.type(line);
      app.press('evaluate');
      await vi.waitFor(() => expect(app.worker.chunks).toHaveLength(index + 1));
      app.finish(`of ${line}`);
    }
    app.type('draft');

    app.press('browseHistoryUp');
    await vi.waitFor(() => expect(app.typed()).toBe('second'));
    app.press('browseHistoryUp');
    await vi.waitFor(() => expect(app.typed()).toBe('first'));
    app.press('browseHistoryDown');
    await vi.waitFor(() => expect(app.typed()).toBe('second'));
    app.press('browseHistoryDown');
    await vi.waitFor(() => expect(app.typed()).toBe('draft'));
  });

  test('is emptied by "Clear"', async () => {
    const app = await open(page);
    app.finish('out');
    await vi.waitFor(() => expect(app.repl()).toEqual(['out']));

    fireEvent.click(app.button('Clear')!);

    await vi.waitFor(() => expect(app.repl()).toEqual([]));
  });

  test('offers "Eval" only while a program runs', async () => {
    const app = await open(page);
    await vi.waitFor(() => expect(app.button('Eval')).not.toBeNull());

    app.finish('out');

    await vi.waitFor(() => expect(app.button('Eval')).toBeNull());
  });
});
