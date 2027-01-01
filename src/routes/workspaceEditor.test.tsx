/**
 * The editor of each page that has a workspace, used as a user does, with real stores and sagas and
 * only the worker faked.
 */
import { WEB_PLUGIN_ID } from '@sourceacademy/common-autocomplete';
import { act, cleanup, fireEvent } from '@testing-library/react';
import { eventChannel } from 'redux-saga';
import { serveEvaluators, setUp } from 'src/commons/sagas/__fixtures__/executionApp';
import { log } from 'src/features/eventLogging';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { type PageName, pageNames, renderPage } from './__fixtures__/workspacePages';

vi.mock('src/features/conductor/createConductor', () => ({ createConductor: vi.fn() }));
vi.mock('src/features/eventLogging', () => ({ initSession: () => 1, log: vi.fn() }));
vi.mock('@blueprintjs/core', async importOriginal => ({
  ...(await importOriginal()),
  // Its first state gives CSS that the test environment rejects.
  Slider: () => null,
}));

vi.setConfig({ testTimeout: 30_000 });

beforeEach(async () => {
  await serveEvaluators();
  vi.mocked(log).mockClear();
});
afterEach(cleanup);

const locations = {
  Playground: 'playground',
  assessment: 'assessment',
  grading: 'grading',
  editing: 'assessment',
} as const;

async function open(page: PageName) {
  const app = await setUp();
  const view = await renderPage(app, page);
  await view.findByText('Run');

  const workspace = () => app.store.getState().workspaces[locations[page]];
  const editor = () =>
    (view.container.querySelector('[data-testid="Editor"] .ace_editor') as any).env.editor;
  const typed = () => editor().getValue() as string;
  const type = (value: string) => act(() => void editor().setValue(value, 1));
  const press = (command: 'evaluate') => act(() => void editor().execCommand(command));
  /** Clicks beside the first line, where a breakpoint goes. */
  const clickGutter = () =>
    act(() => {
      const cell = document.createElement('div');
      cell.className = 'ace_gutter-cell';
      editor().isFocused = () => true;
      editor()._emit('gutterclick', {
        editor: editor(),
        domEvent: { target: cell },
        clientX: 0,
        getDocumentPosition: () => ({ row: 0, column: 0 }),
        stop: () => {},
      });
    });

  return { ...app, view, workspace, editor, typed, type, press, clickGutter };
}

describe.each(pageNames)('the editor of the %s page', page => {
  test('has its code run by "Run", as it was typed', async () => {
    const app = await open(page);
    app.type('typed code');

    fireEvent.click(app.view.getByText('Run'));

    expect((await app.started()).program).toBe('typed code');
    expect(app.typed()).toBe('typed code');
  });

  test('has its code run on Shift-Enter', async () => {
    const app = await open(page);
    app.type('typed code');

    app.press('evaluate');

    expect((await app.started()).program).toBe('typed code');
  });

  test('sets and clears a breakpoint from the gutter', async () => {
    const app = await open(page);
    app.type('line');

    app.clickGutter();
    expect(app.workspace().editorTabs[0].breakpoints[0]).toBeDefined();
    app.clickGutter();
    expect(app.workspace().editorTabs[0].breakpoints[0]).toBeUndefined();
  });

  test('offers what the evaluator completes', async () => {
    const app = await open(page);
    const names = [{ name: 'name', meta: 'const' }];
    for (const worker of app.workers) {
      await worker.requestPlugin(WEB_PLUGIN_ID);
      worker.plugins.get(WEB_PLUGIN_ID).complete.mockImplementation(() =>
        eventChannel(emit => {
          setTimeout(() => emit(names));
          return () => {};
        }),
      );
    }
    app.type('na');
    const offered = vi.fn();

    const completer = app.editor().completers[0];
    const position = { row: 0, column: 2 };
    act(() =>
      completer.getCompletions(app.editor(), app.editor().session, position, 'na', offered),
    );

    await vi.waitFor(() =>
      expect(offered).toHaveBeenCalledWith(null, [expect.objectContaining({ caption: 'name' })]),
    );
  });

  test('switches and closes tabs, where there are several', async () => {
    const app = await open(page);
    const { default: WorkspaceActions } = await import('src/commons/workspace/WorkspaceActions');
    const tab = (filePath: string) => ({
      filePath,
      value: `code of ${filePath}`,
      highlightedLines: [],
      breakpoints: [],
    });
    act(() => {
      // The Playground turns folder mode off in a language that does not have folders.
      const { languages } = app.directory();
      app.store.dispatch(
        app.LanguageDirectoryActions.setLanguages(
          languages.map(language => ({ ...language, foldersEnabled: true })),
        ),
      );
      app.store.dispatch(
        WorkspaceActions.updateWorkspace(locations[page], {
          isFolderModeEnabled: true,
          activeEditorTabIndex: 0,
          editorTabs: [tab('/one.js'), tab('/two.js')],
        }),
      );
    });

    fireEvent.click(app.view.getByText(/two\.js$/));
    expect(app.workspace().activeEditorTabIndex).toBe(1);
    expect(app.typed()).toBe('code of /two.js');

    const closes = app.view.container.querySelectorAll('[data-icon="small-cross"]');
    fireEvent.click(closes[1]);
    expect(app.workspace().editorTabs.map(t => t.filePath)).toEqual(['/one.js']);
  });
});

describe.each(['assessment', 'editing'] as const)('the %s page', page => {
  test('knows of unsaved changes once the code is typed in', async () => {
    const app = await open(page);
    expect(app.store.getState().workspaces.assessment.hasUnsavedChanges).toBe(false);

    app.type('typed code');

    await vi.waitFor(() =>
      expect(app.store.getState().workspaces.assessment.hasUnsavedChanges).toBe(true),
    );
  });
});

describe.each(['assessment', 'grading'] as const)('Shift-Enter on the %s page', page => {
  test('runs the test cases while their tab is open', async () => {
    const app = await open(page);
    const { default: WorkspaceActions } = await import('src/commons/workspace/WorkspaceActions');
    act(() => {
      app.store.dispatch(
        WorkspaceActions.updateWorkspace(locations[page], {
          editorTestcases: [{ program: 'the test', answer: '1', score: 1, type: 'public' }],
        } as any),
      );
    });
    fireEvent.click(app.view.container.querySelector('[data-icon="airplane"]')!);

    app.press('evaluate');

    (await app.started()).done();
    await vi.waitFor(() =>
      expect(app.workers.flatMap(worker => [worker.program, ...worker.chunks])).toContainEqual(
        expect.stringContaining('the test'),
      ),
    );
  });
});

describe.each(['Playground', 'assessment'] as const)('the %s page', page => {
  test('logs what is typed', async () => {
    const app = await open(page);
    vi.mocked(log).mockClear();

    app.type('typed code');

    expect(vi.mocked(log).mock.calls.map(([, input]) => input.type)).toContain('codeDelta');
  });
});
