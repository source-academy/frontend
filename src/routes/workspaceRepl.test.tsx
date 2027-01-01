/**
 * The REPL of each page that has one, used as a user does, with real stores and sagas and only the
 * worker faked.
 */
import { act, cleanup, fireEvent } from '@testing-library/react';
import { serveEvaluators, setUp } from 'src/commons/sagas/__fixtures__/executionApp';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { type PageName, pageNames, renderPage } from './__fixtures__/workspacePages';

vi.mock('src/features/conductor/createConductor', () => ({ createConductor: vi.fn() }));
vi.mock('@blueprintjs/core', async importOriginal => ({
  ...(await importOriginal()),
  // Its first state gives CSS that the test environment rejects.
  Slider: () => null,
}));

vi.setConfig({ testTimeout: 30_000 });

beforeEach(serveEvaluators);
afterEach(cleanup);

/** Opens the page, runs the program of its editor, and lets the run finish. */
async function open(page: PageName) {
  const app = await setUp();
  const view = await renderPage(app, page);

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

describe.each(pageNames)('the REPL of the %s page', page => {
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
