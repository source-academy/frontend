/**
 * The Playground page and the editors of the textbook's snippets, which are made of the same
 * component, used as a user does, with real stores and sagas and only the worker faked.
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { compressToEncodedURIComponent } from 'lz-string';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { serveEvaluators, setUp } from 'src/commons/sagas/__fixtures__/executionApp';
import { sendToWebview } from 'src/features/vscode/messages';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('src/features/conductor/createConductor', () => ({ createConductor: vi.fn() }));
vi.mock('src/features/vscode/messages', async importOriginal => ({
  ...(await importOriginal<typeof import('src/features/vscode/messages')>()),
  sendToWebview: vi.fn(),
}));
vi.mock('@blueprintjs/core', async importOriginal => ({
  ...(await importOriginal()),
  // Its first state gives CSS that the test environment rejects.
  Slider: () => null,
}));

vi.setConfig({ testTimeout: 30_000 });

beforeEach(async () => {
  await serveEvaluators();
  vi.mocked(sendToWebview).mockClear();
});
afterEach(cleanup);

/** The first lines are what the textbook prepends to the program that it shows. */
const prepended = 'one\ntwo\nthree\nsecond program';

const hashOf = (code: string) => `prgrm=${compressToEncodedURIComponent(code)}`;

/** Renders what `content` gives on the page at `path`. */
async function open(path: string, content: () => Promise<React.ReactNode>) {
  const app = await setUp();
  const { WorkspaceSettingsContext, EditorBinding } =
    await import('src/commons/WorkspaceSettingsContext');
  const element = await content();
  const router = createMemoryRouter(
    [
      {
        path: '*',
        element: (
          <Provider store={app.store}>
            <WorkspaceSettingsContext.Provider
              value={[{ editorBinding: EditorBinding.NONE }, () => {}]}
            >
              {element}
            </WorkspaceSettingsContext.Provider>
          </Provider>
        ),
      },
    ],
    { initialEntries: [path] },
  );
  const view = render(<RouterProvider router={router} />);

  // A dialog is rendered outside the container.
  const find = (selector: string) => document.body.querySelector(selector) as any;
  const editor = () => find('[data-testid="Editor"] .ace_editor')?.env.editor;
  const code = () => editor()?.getValue() as string | undefined;
  const repl = () =>
    [...document.body.querySelectorAll('.repl-output-parent > :not(.row)')].map(
      card => card.textContent,
    );
  const text = (label: string) => view.queryByText(label);
  const click = (label: string) => act(async () => fireEvent.click(view.getByText(label)));
  const tabs = () =>
    [...document.body.querySelectorAll('[id^="bp6-tab-title_side-content-tabs_"]')].map(tab =>
      tab.id.replace('bp6-tab-title_side-content-tabs_', ''),
    );

  /** Runs the code in the editor, having the worker print `line`. */
  const run = async (line: string) => {
    const before = app.workers.filter(worker => worker.program !== undefined);
    await click('Run');
    const worker = await app.started(before);
    worker.print(line);
    worker.done();
    await vi.waitFor(() => expect(repl()).toEqual([line]));
    return worker;
  };

  return { ...app, view, editor, code, repl, text, click, tabs, run };
}

const playgroundPage = () =>
  open('/playground', async () => {
    const { default: Playground } = await import('src/features/playground/Playground');
    return <Playground />;
  });

/** Two snippets of a section of the textbook, as the reader of it has them. */
const textbookSection = () =>
  open('/sicpjs/3.2', async () => {
    const [{ default: CodeSnippet }, { CodeSnippetProvider }] = await Promise.all([
      import('src/features/sicp/CodeSnippet'),
      import('src/features/sicp/CodeSnippetProvider'),
    ]);
    return (
      <CodeSnippetProvider>
        <CodeSnippet
          id="1"
          body="first shown"
          output="first output"
          initialEditorValueHash={hashOf('first program')}
          prependLength={undefined}
        />
        <CodeSnippet
          id="2"
          body="second shown"
          output=""
          initialEditorValueHash={hashOf(prepended)}
          prependLength={3}
        />
      </CodeSnippetProvider>
    );
  });

/** A snippet in an answer of the chatbot. */
const chatbotAnswer = () =>
  open('/sicpjs/3.2', async () => {
    const [{ default: ChatbotCodeSnippet }, { useState }] = await Promise.all([
      import('src/features/sicp/chatbot/ChatbotCodeSnippet'),
      import('react'),
    ]);
    function Answer() {
      const [active, setActive] = useState('');
      return (
        <ChatbotCodeSnippet
          id="1"
          code="the program"
          activeSnippetId={active}
          setActiveSnippet={setActive}
        />
      );
    }
    return <Answer />;
  });

describe('the Playground page', () => {
  test('has sessions, sharing and saving elsewhere, and its documentation', async () => {
    const app = await playgroundPage();

    for (const label of ['Run', 'Share', 'Session', 'Google Drive', 'GitHub']) {
      await vi.waitFor(() => expect(app.text(label)).toBeTruthy());
    }
    expect(app.tabs()).toEqual(['introduction', 'documentation', 'remote_execution']);
    const buttons = [...document.body.querySelectorAll('button')].map(button => button.textContent);
    expect(buttons.filter(label => label!.includes('§'))).toHaveLength(1);
  });

  test('offers its editor to VS Code, once', async () => {
    await playgroundPage();

    await vi.waitFor(() => expect(sendToWebview).toHaveBeenCalledTimes(1));
  });
});

describe('the editor of a snippet of the textbook', () => {
  test('has no session, no language to choose and only the introduction', async () => {
    const app = await textbookSection();

    await app.click('first shown');

    for (const label of ['Run', 'Share', 'Google Drive', 'GitHub']) {
      expect(app.text(label)).toBeTruthy();
    }
    expect(app.text('Session')).toBeNull();
    const buttons = [...document.body.querySelectorAll('button')].map(button => button.textContent);
    expect(buttons.filter(label => label!.includes('§'))).toEqual([]);
    expect(app.tabs()).toEqual(['introduction']);
    expect(sendToWebview).not.toHaveBeenCalled();
  });

  test('runs the program of the snippet, apart from the Playground', async () => {
    const app = await textbookSection();
    await app.click('first shown');
    await vi.waitFor(() => expect(app.code()).toBe('first program'));

    const worker = await app.run('printed');

    expect(worker.program).toBe('first program');
    expect(app.workspace('playground').editorTabs[0].value).not.toContain('first program');
    expect(app.repl()).toEqual(['printed']);
  });

  test('is closed by "Close", leaving the code and its output', async () => {
    const app = await textbookSection();
    expect(app.text('first output')).toBeTruthy();
    expect(app.text('Run')).toBeNull();
    await app.click('first shown');

    await app.click('Close');

    expect(app.text('Run')).toBeNull();
    expect(app.text('first shown')).toBeTruthy();
    expect(app.text('first output')).toBeTruthy();
  });

  test('takes the place of the one that was open, with none of its output', async () => {
    const app = await textbookSection();
    await app.click('first shown');
    await app.run('printed');

    await app.click('second shown');

    await vi.waitFor(() => expect(app.code()).toBe(prepended));
    expect(app.repl()).toEqual([]);
    expect(app.text('first shown')).toBeTruthy();
    expect(document.body.querySelectorAll('[data-testid="Editor"]')).toHaveLength(1);
  });

  test('folds away what is prepended', async () => {
    const app = await textbookSection();

    await app.click('second shown');
    await vi.waitFor(() => expect(app.code()).toBe(prepended));
    // Nothing is drawn here, so the editor does not say by itself that it has been.
    act(() => void app.editor().renderer._emit('afterRender'));

    const folded = app
      .editor()
      .getSession()
      .getAllFolds()
      .map((fold: any) => [fold.range.start.row, fold.range.end.row]);
    expect(folded).toEqual([[1, 3]]);
  });
});

describe('a snippet of the chatbot', () => {
  test('opens in an editor that runs it', async () => {
    const app = await chatbotAnswer();
    expect(app.text('Run')).toBeNull();

    await app.click('the program');
    await vi.waitFor(() => expect(app.code()).toBe('the program'));

    expect((await app.run('printed')).program).toBe('the program');
  });

  test('forgets what was typed and printed once it is closed and opened again', async () => {
    const app = await chatbotAnswer();
    await app.click('the program');
    await vi.waitFor(() => expect(app.code()).toBe('the program'));
    await app.run('printed');
    act(() => void app.editor().setValue('typed', 1));

    await app.click('Close');
    await vi.waitFor(() => expect(app.editor()).toBeUndefined());
    await app.click('the program');

    await vi.waitFor(() => expect(app.code()).toBe('the program'));
    expect(app.repl()).toEqual([]);
  });
});
