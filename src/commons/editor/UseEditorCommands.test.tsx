import type {
  EditorCommandDescriptor,
  EditorCommandEffect,
  EditorRange,
} from '@sourceacademy/common-editor-commands';
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import type { EditorCommandsProvider } from '../../features/conductor/editorCommandsStore';
import useEditorCommands from './UseEditorCommands';

let declared: EditorCommandsProvider | undefined;
vi.mock('./useActiveAceMode', () => ({ useActiveEvaluatorPath: () => 'evaluator' }));
vi.mock('../../features/conductor/editorCommandsStore', () => ({
  useEditorCommandsProvider: () => declared,
}));
vi.mock('../../features/directory/useLanguageDocumentation', () => ({
  useLanguageDocumentation: () => ({ languageDocsUrl: 'https://docs.example/' }),
}));

const range = (line: number, from: number, to: number): EditorRange => ({
  start: { line, character: from },
  end: { line, character: to },
});

/** A promise that the test settles when it chooses: when the evaluator's answer comes. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => (resolve = r));
  return { promise, resolve };
}

type Command = { name: string; bindKey: { win: string; mac: string }; exec: () => void };

/** The parts of Ace's editor that the hook uses. */
function fakeAce(
  value = 'const x = 1;\nx;',
  cursor = { row: 1, column: 0 },
  token: unknown = null,
) {
  const state = { value, cursor, selected: null as null | [number, number, number, number] };
  let markerId = 0;
  const commands = new Map<string, Command>();
  const listeners = new Map<string, Set<() => void>>();
  const session = {
    getValue: () => state.value,
    getTokenAt: vi.fn(() => token),
    addMarker: vi.fn((_range: unknown, _className: string, _type: string) => ++markerId),
    removeMarker: vi.fn(),
  };
  const selection = { clearSelection: vi.fn(), addRange: vi.fn() };
  const editor = {
    getValue: () => state.value,
    getCursorPosition: () => state.cursor,
    getSelectionRange: () => ({
      isEmpty: () => state.selected === null,
      start: { row: state.selected?.[0], column: state.selected?.[1] },
      end: { row: state.selected?.[2], column: state.selected?.[3] },
    }),
    session,
    selection,
    getSelection: () => selection,
    moveCursorToPosition: vi.fn(),
    renderer: { showCursor: vi.fn(), scrollCursorIntoView: vi.fn() },
    commands: {
      addCommand: vi.fn((command: Command) => commands.set(command.name, command)),
      removeCommand: vi.fn((name: string) => commands.delete(name)),
    },
    on: vi.fn((event: string, listener: () => void) => {
      listeners.set(event, (listeners.get(event) ?? new Set()).add(listener));
    }),
    off: vi.fn((event: string, listener: () => void) => listeners.get(event)?.delete(listener)),
  };
  return {
    state,
    editor,
    session,
    selection,
    commands,
    ref: { current: { editor } },
    /** Ace tells the editor's listeners that something happened. */
    fire: (event: string) => listeners.get(event)?.forEach(listener => listener()),
  };
}

function setup(ace: ReturnType<typeof fakeAce>) {
  const hook = renderHook(() =>
    useEditorCommands(Object.freeze({}) as never, {}, ace.ref as never),
  );
  /** Presses the key of a command (Ace calls its `exec`). */
  const press = (name: string) => ace.commands.get(name)!.exec();
  return { ...hook, press };
}

beforeEach(() => {
  declared = undefined;
});

const shout: EditorCommandDescriptor = {
  id: 'shout',
  title: 'Shout',
  description: 'Select the first line.',
  keys: ['Mod-Shift-U'],
};

describe('the commands that an evaluator declares', () => {
  const declare = (
    commands: EditorCommandDescriptor[],
    overrides: Partial<EditorCommandsProvider> = {},
  ): EditorCommandsProvider => ({
    commands,
    run: vi.fn(async () => []),
    ...overrides,
  });

  test('are bound with the keys converted for the editor', () => {
    declared = declare([{ ...shout, keys: ['Mod-Shift-U', 'Mod-Alt-U'] }]);
    const ace = fakeAce();
    setup(ace);
    expect([...ace.commands.values()].map(({ name, bindKey }) => [name, bindKey])).toEqual([
      ['language:shout', { win: 'Ctrl-Shift-U|Ctrl-Alt-U', mac: 'Command-Shift-U|Command-Alt-U' }],
    ]);
  });

  test('are removed when another evaluator is selected, and its own are bound', () => {
    declared = declare([shout]);
    const ace = fakeAce();
    const { rerender } = setup(ace);
    expect([...ace.commands.keys()]).toEqual(['language:shout']);

    declared = declare([{ ...shout, id: 'whisper' }]);
    rerender();
    expect([...ace.commands.keys()]).toEqual(['language:whisper']);

    declared = undefined;
    rerender();
    expect(ace.commands.size).toBe(0);
  });

  test('are removed when the editor goes', () => {
    declared = declare([shout]);
    const ace = fakeAce();
    const { unmount } = setup(ace);
    unmount();
    expect(ace.commands.size).toBe(0);
  });

  test('a key that a command of the editor uses is not given away', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    declared = declare([
      { ...shout, id: 'run', keys: ['Mod-Shift-S'] },
      { ...shout, id: 'both', keys: ['Mod-Shift-S', 'Mod-Shift-U'] },
    ]);
    const ace = fakeAce();
    setup(ace);
    expect([...ace.commands.values()].map(({ name, bindKey }) => [name, bindKey.win])).toEqual([
      ['language:both', 'Ctrl-Shift-U'],
    ]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"run" asks for Mod-Shift-S'));
    warn.mockRestore();
  });

  test('run with the code, the cursor and the selection, and the effects are applied in order', async () => {
    const run = vi.fn(async () => [
      { type: 'moveCursor' as const, position: { line: 0, character: 4 } },
      { type: 'select' as const, ranges: [range(0, 0, 5), range(1, 0, 1)] },
      { type: 'highlight' as const, ranges: [range(0, 6, 7)] },
    ]);
    declared = declare([shout], { run });
    const ace = fakeAce('const x = 1;\nx;', { row: 1, column: 0 });
    ace.state.selected = [1, 0, 1, 1];

    await setup(ace).press('language:shout');

    expect(run).toHaveBeenCalledWith(
      'shout',
      'const x = 1;\nx;',
      { line: 1, character: 0 },
      { start: { line: 1, character: 0 }, end: { line: 1, character: 1 } },
    );
    expect(ace.editor.moveCursorToPosition).toHaveBeenCalledWith({ row: 0, column: 4 });
    expect(ace.selection.addRange).toHaveBeenCalledTimes(2);
    expect(ace.session.addMarker).toHaveBeenCalledTimes(1);
  });

  test('nothing is selected is passed as no selection', async () => {
    const run = vi.fn(async () => []);
    declared = declare([shout], { run });
    await setup(fakeAce()).press('language:shout');
    expect(run).toHaveBeenCalledWith('shout', expect.any(String), expect.any(Object), null);
  });

  describe('that open a page', () => {
    let open: ReturnType<typeof vi.spyOn>;
    let tab: { location: { href: string }; close: ReturnType<typeof vi.fn> };
    beforeEach(() => {
      tab = { location: { href: '' }, close: vi.fn() };
      open = vi.spyOn(window, 'open').mockImplementation(() => tab as unknown as Window);
    });
    afterEach(() => open.mockRestore());

    const pager = { ...shout, opensPage: true };

    test('open the tab at once, and give it the address when the evaluator answers', async () => {
      const answer = deferred<{ type: 'openUrl'; url: string }[]>();
      declared = declare([pager], { run: vi.fn(() => answer.promise) });
      const pressing = setup(fakeAce()).press('language:shout');
      expect(open).toHaveBeenCalledWith('', '_blank');
      answer.resolve([{ type: 'openUrl', url: 'https://example.org/' }]);
      await pressing;
      expect(tab.location.href).toBe('https://example.org/');
      expect(tab.close).not.toHaveBeenCalled();
    });

    test('close the tab if the evaluator opens no page, or fails', async () => {
      declared = declare([pager], { run: vi.fn(async () => []) });
      await setup(fakeAce()).press('language:shout');
      expect(tab.close).toHaveBeenCalledTimes(1);

      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      declared = declare([pager], {
        run: vi.fn(() => Promise.reject(new Error('does not parse'))),
      });
      await setup(fakeAce()).press('language:shout');
      expect(tab.close).toHaveBeenCalledTimes(2);
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('"shout" failed'),
        expect.any(Error),
      );
      warn.mockRestore();
    });

    test('a command that does not open pages does not open a tab', async () => {
      declared = declare([shout]);
      await setup(fakeAce()).press('language:shout');
      expect(open).not.toHaveBeenCalled();
    });
  });

  describe('that open the documentation', () => {
    let open: ReturnType<typeof vi.spyOn>;
    let tab: { location: { href: string }; close: ReturnType<typeof vi.fn> };
    beforeEach(() => {
      tab = { location: { href: '' }, close: vi.fn() };
      open = vi.spyOn(window, 'open').mockImplementation(() => tab as unknown as Window);
    });
    afterEach(() => open.mockRestore());

    const bring = { ...shout, opensDocumentation: true };
    const library = { type: 'support.function', value: 'display' };

    test('open the tab at once for a name that has a page, and give it the page of the name', async () => {
      const answer = deferred<{ type: 'openDocumentation'; name: string }[]>();
      declared = declare([bring], { run: vi.fn(() => answer.promise) });
      const pressing = setup(fakeAce('display(1);', { row: 0, column: 2 }, library)).press(
        'language:shout',
      );
      expect(open).toHaveBeenCalledWith('', '_blank');
      answer.resolve([{ type: 'openDocumentation', name: 'display' }]);
      await pressing;
      expect(tab.location.href).toBe('https://docs.example/global.html#display');
      expect(tab.close).not.toHaveBeenCalled();
    });

    test('open the start of the documentation if no name is given', async () => {
      declared = declare([bring], {
        run: vi.fn(async (): Promise<EditorCommandEffect[]> => [{ type: 'openDocumentation' }]),
      });
      await setup(
        fakeAce('const x = 1;', { row: 0, column: 1 }, { type: 'storage.type', value: 'const' }),
      ).press('language:shout');
      expect(tab.location.href).toBe('https://docs.example/');
    });

    test('open no tab for a name that has no page, and move the cursor as the evaluator says', async () => {
      declared = declare([bring], {
        run: vi.fn(async (): Promise<EditorCommandEffect[]> => [
          { type: 'moveCursor', position: { line: 0, character: 6 } },
        ]),
      });
      const ace = fakeAce();
      await setup(ace).press('language:shout');
      expect(open).not.toHaveBeenCalled();
      expect(ace.editor.moveCursorToPosition).toHaveBeenCalled();
    });

    test('close the tab if the evaluator opens nothing', async () => {
      declared = declare([bring], { run: vi.fn(async () => []) });
      await setup(fakeAce('display(1);', { row: 0, column: 2 }, library)).press('language:shout');
      expect(tab.close).toHaveBeenCalledTimes(1);
    });

    test('open the page as before if no tab could be opened ahead', async () => {
      open.mockImplementationOnce(() => null);
      declared = declare([bring], {
        run: vi.fn(async (): Promise<EditorCommandEffect[]> => [
          { type: 'openDocumentation', name: 'display' },
        ]),
      });
      await setup(fakeAce('display(1);', { row: 0, column: 2 }, library)).press('language:shout');
      expect(open).toHaveBeenLastCalledWith('https://docs.example/global.html#display');
    });
  });

  describe('that highlight', () => {
    const highlighter = { ...shout, id: 'scope' };
    const answer = async (): Promise<EditorCommandEffect[]> => [
      { type: 'highlight', ranges: [range(0, 0, 5)] },
    ];

    test('mark the ranges', async () => {
      declared = declare([highlighter], { run: vi.fn(answer) });
      const ace = fakeAce();
      await setup(ace).press('language:scope');
      expect(ace.session.addMarker).toHaveBeenCalledTimes(1);
      expect(ace.session.addMarker.mock.calls[0][1]).toBe('ace_selection');
    });

    test('the marks go when the code changes, the cursor moves, or the tab is switched', async () => {
      declared = declare([highlighter], { run: vi.fn(answer) });
      for (const event of ['change', 'changeSelection', 'changeSession']) {
        const ace = fakeAce();
        await setup(ace).press('language:scope');
        expect(ace.session.removeMarker).not.toHaveBeenCalled();
        ace.fire(event);
        expect(ace.session.removeMarker).toHaveBeenCalledWith(1);
      }
    });
  });

  describe('an answer that comes too late', () => {
    const jump = { ...shout, id: 'jump' };
    const toStart: EditorCommandEffect[] = [
      { type: 'moveCursor', position: { line: 0, character: 6 } },
    ];
    const selectAll: EditorCommandEffect[] = [{ type: 'select', ranges: [range(0, 6, 7)] }];

    test('is not acted on if the code or the cursor has changed while the evaluator answered', async () => {
      const answer = deferred<EditorCommandEffect[]>();
      const run = vi.fn(() => answer.promise);
      declared = declare([jump], { run });
      const ace = fakeAce('const x = 1;\nx;', { row: 1, column: 0 });
      const { press } = setup(ace);

      const first = press('language:jump');
      ace.state.value = 'const x = 1;\nxy;';
      answer.resolve(toStart);
      await first;
      expect(ace.editor.moveCursorToPosition).not.toHaveBeenCalled();

      ace.state.value = 'const x = 1;\nx;';
      const second = deferred<EditorCommandEffect[]>();
      run.mockImplementation(() => second.promise);
      const again = press('language:jump');
      expect(run).toHaveBeenCalledTimes(2);
      ace.state.cursor = { row: 0, column: 0 };
      second.resolve(toStart);
      await again;
      expect(ace.editor.moveCursorToPosition).not.toHaveBeenCalled();
    });

    test('is not acted on if another editor session is shown when the evaluator answers (a tab was switched)', async () => {
      const answer = deferred<EditorCommandEffect[]>();
      declared = declare([jump], { run: vi.fn(() => answer.promise) });
      const ace = fakeAce();
      const pressing = setup(ace).press('language:jump');
      // Ace keeps its editor and replaces the session; the new tab has the same text and cursor.
      ace.editor.session = { ...ace.session } as typeof ace.session;
      answer.resolve(selectAll);
      await pressing;
      expect(ace.selection.addRange).not.toHaveBeenCalled();
    });

    test('is not acted on if the editor has gone when the evaluator answers, and the tab is closed', async () => {
      const open = vi.spyOn(window, 'open');
      const tab = { location: { href: '' }, close: vi.fn() };
      open.mockImplementation(() => tab as unknown as Window);
      const answer = deferred<EditorCommandEffect[]>();
      declared = declare([{ ...jump, opensPage: true }], { run: vi.fn(() => answer.promise) });
      const ace = fakeAce();
      const { press, unmount } = setup(ace);

      const pressing = press('language:jump');
      unmount();
      answer.resolve(toStart);
      await pressing;

      expect(ace.editor.moveCursorToPosition).not.toHaveBeenCalled();
      expect(tab.close).toHaveBeenCalled();
      open.mockRestore();
    });

    test('is not acted on if the editor is another Ace editor by the time the evaluator answers', async () => {
      const answer = deferred<EditorCommandEffect[]>();
      declared = declare([jump], { run: vi.fn(() => answer.promise) });
      const ace = fakeAce();
      const pressing = setup(ace).press('language:jump');
      ace.ref.current = { editor: fakeAce().editor } as typeof ace.ref.current;
      answer.resolve(selectAll);
      await pressing;
      expect(ace.selection.addRange).not.toHaveBeenCalled();
    });

    test('is not acted on if another evaluator is selected when the evaluator answers', async () => {
      const answer = deferred<EditorCommandEffect[]>();
      declared = declare([jump], { run: vi.fn(() => answer.promise) });
      const ace = fakeAce();
      const { press, rerender } = setup(ace);
      const pressing = press('language:jump');
      declared = undefined;
      rerender();
      answer.resolve(selectAll);
      await pressing;
      expect(ace.selection.addRange).not.toHaveBeenCalled();
    });
  });

  test('a failing command changes nothing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    declared = declare([shout], { run: vi.fn(() => Promise.reject(new Error('no'))) });
    const ace = fakeAce();
    await setup(ace).press('language:shout');
    expect(ace.editor.moveCursorToPosition).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});
