/**
 * The page that edits an assessment in Mission Control, with real stores and sagas and only the
 * worker faked. What it keeps in its workspace is checked through the screen and the saved copy of
 * the assessment, so these tests do not depend on where the workspace is kept.
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { mockAssessmentQuestions, mockLibrary } from 'src/commons/mocks/AssessmentMocks';
import { idle, serveEvaluators, setUp } from 'src/commons/sagas/__fixtures__/executionApp';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { retrieveLocalAssessment, storeLocalAssessment } from './XMLParserHelper';

vi.mock('../../conductor/createConductor', () => ({ createConductor: vi.fn() }));
vi.mock('@blueprintjs/core', async importOriginal => ({
  ...(await importOriginal()),
  // Its first state gives CSS that the test environment rejects.
  Slider: () => null,
}));

vi.setConfig({ testTimeout: 30_000 });

beforeEach(serveEvaluators);
afterEach(cleanup);

/** `inStore` is whether the session still has the copy that the Mission Control listing puts there. */
async function open({ questionHasLanguage = true, inStore = true } = {}) {
  const app = await setUp();
  const [
    { default: EditingWorkspace },
    { WorkspaceSettingsContext, EditorBinding },
    { default: SessionActions },
  ] = await Promise.all([
    import('./EditingWorkspace'),
    import('src/commons/WorkspaceSettingsContext'),
    import('src/commons/application/actions/SessionActions'),
  ]);
  const programming = mockAssessmentQuestions.find(question => question.type === 'programming')!;
  const language = { language: app.languageId, evaluator: app.evaluatorId };
  const question = (solutionTemplate: string, extra = {}) => ({
    ...programming,
    library: questionHasLanguage ? language : { ...mockLibrary, chapter: -1 },
    graderLibrary: { ...mockLibrary, chapter: -1 },
    prepend: '',
    postpend: '',
    testcases: [],
    testcasesPrivate: [],
    editorValue: undefined,
    solutionTemplate,
    ...extra,
  });
  storeLocalAssessment({
    id: -1,
    type: 'Missions',
    globalDeployment: questionHasLanguage ? mockLibrary : { ...mockLibrary, ...language },
    graderDeployment: questionHasLanguage ? mockLibrary : { ...mockLibrary, chapter: -1 },
    longSummary: '',
    missionPDF: '',
    title: 'Mission',
    questions: [
      question('first template'),
      question('second template', { editorValue: 'second, as saved' }),
    ],
  } as any);
  if (inStore) {
    app.store.dispatch(SessionActions.updateAssessment(retrieveLocalAssessment()!));
  }

  const page = (questionId: number) => (
    <Provider store={app.store}>
      <WorkspaceSettingsContext.Provider value={[{ editorBinding: EditorBinding.NONE }, () => {}]}>
        <EditingWorkspace
          assessmentId={-1}
          questionId={questionId}
          assessmentOverview={{ id: 1, maxXp: 0 } as any}
          updateAssessmentOverview={() => {}}
          notAttempted
          closeDate=""
        />
      </WorkspaceSettingsContext.Provider>
    </Provider>
  );
  const router = createMemoryRouter([{ path: '/mission-control/:a/:q', element: page(0) }], {
    initialEntries: ['/mission-control/1/0'],
  });
  const view = render(<RouterProvider router={router} />);
  const goToQuestion = (questionId: number) =>
    view.rerender(
      <RouterProvider router={createMemoryRouter([{ path: '*', element: page(questionId) }])} />,
    );

  const editor = () => (view.container.querySelector('.ace_editor') as any).env.editor;
  const code = () => editor().getValue() as string;
  const type = (value: string) => act(() => void editor().setValue(value, 1));
  const repl = () =>
    [...view.container.querySelectorAll('.repl-output-parent > :not(.row)')].map(
      card => card.textContent,
    );
  const click = (label: string) => fireEvent.click(view.getByText(label));
  const saved = () =>
    retrieveLocalAssessment()!.questions.map((q: any) => q.editorValue as string | undefined);

  return { ...app, view, goToQuestion, code, type, repl, click, saved };
}

describe('the editing page', () => {
  test('puts the saved code of the question in the editor, or else its template', async () => {
    const app = await open();
    expect(app.code()).toBe('first template');

    app.goToQuestion(1);

    await vi.waitFor(() => expect(app.code()).toBe('second, as saved'));
  });

  test('runs the code in the editor, then lines typed in the REPL', async () => {
    const app = await open();
    app.type('program');

    app.click('Run');
    const worker = await app.started();
    worker.print('out');
    worker.done();

    expect(worker.program).toBe('program');
    await vi.waitFor(() => expect(app.repl()).toEqual(['out']));
    await idle(app, 'assessment');
  });

  test('empties the REPL on Clear', async () => {
    const app = await open();
    app.click('Run');
    const worker = await app.started();
    worker.print('out');
    worker.done();
    await vi.waitFor(() => expect(app.repl()).toEqual(['out']));

    app.click('Clear');

    await vi.waitFor(() => expect(app.repl()).toEqual([]));
  });

  test('forgets the code and the output of a question when another one is opened', async () => {
    const app = await open();
    app.type('unsaved');
    app.click('Run');
    const worker = await app.started();
    worker.print('out');
    worker.done();
    await vi.waitFor(() => expect(app.repl()).toEqual(['out']));

    app.goToQuestion(1);
    await vi.waitFor(() => expect(app.code()).toBe('second, as saved'));
    expect(app.repl()).toEqual([]);

    app.goToQuestion(0);
    await vi.waitFor(() => expect(app.code()).toBe('first template'));
  });

  test('saves the code in the editor with its question', async () => {
    const app = await open();
    app.type('edited');

    app.click('Save');

    expect(app.saved()).toEqual(['edited', 'second, as saved']);
    expect(app.code()).toBe('edited');
  });

  test('goes back to the last save on Reset, once the assessment has changed', async () => {
    const app = await open();
    app.type('kept');
    app.click('Save');
    app.type('dropped');
    fireEvent.click(app.view.container.querySelector('[data-icon="airplane"]')!);
    fireEvent.click(await app.view.findByText('New public testcase'));

    app.click('Reset');
    fireEvent.click(await app.view.findByText('Confirm'));

    await vi.waitFor(() => expect(app.code()).toBe('kept'));
  });

  test.each([
    ['as opened from the listing', {}],
    ['after a reload', { inStore: false }],
    ['with the language of the mission', { questionHasLanguage: false }],
  ])('runs a test case %s', async (_, options) => {
    const app = await open(options);
    fireEvent.click(app.view.container.querySelector('[data-icon="airplane"]')!);
    fireEvent.click(await app.view.findByText('New public testcase'));
    const before = app.workers.filter(worker => worker.program !== undefined);

    fireEvent.click(await app.view.findByText('Test'));

    const worker = await app.started(before);
    expect(worker.program).toContain('first template');
  });
});
