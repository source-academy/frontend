import type { EditorCommandDescriptor } from '@sourceacademy/common-editor-commands';
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { EditorCommandsProvider } from '../../features/conductor/editorCommandsStore';
import { bindableKeys, useLanguageEditorCommands, useShortcutRows } from './languageEditorCommands';

let declared: EditorCommandsProvider | undefined;
vi.mock('./useActiveAceMode', () => ({ useActiveEvaluatorPath: () => 'evaluator' }));
vi.mock('../../features/conductor/editorCommandsStore', () => ({
  useEditorCommandsProvider: () => declared,
}));

const shout: EditorCommandDescriptor = {
  id: 'shout',
  title: 'Shout',
  description: 'Shout the first line.',
  keys: ['Mod-Shift-U'],
};

beforeEach(() => {
  declared = undefined;
});

describe('bindableKeys', () => {
  test('converts the keys for both platforms, in order', () => {
    expect(bindableKeys({ ...shout, keys: ['Mod-Shift-U', 'Mod-Alt-U'] })).toEqual({
      win: ['Ctrl-Shift-U', 'Ctrl-Alt-U'],
      mac: ['Command-Shift-U', 'Command-Alt-U'],
    });
  });

  test('refuses a key that a command of the editor uses, and says which', () => {
    const onConflict = vi.fn();
    expect(bindableKeys({ ...shout, keys: ['Mod-Shift-S', 'Mod-Shift-U'] }, onConflict)).toEqual({
      win: ['Ctrl-Shift-U'],
      mac: ['Command-Shift-U'],
    });
    expect(onConflict).toHaveBeenCalledWith('Mod-Shift-S');
  });
});

describe('useLanguageEditorCommands', () => {
  test('offers nothing for an evaluator that declares nothing', () => {
    const { result } = renderHook(() => useLanguageEditorCommands());
    expect(result.current.provider).toBeUndefined();
    expect(result.current.commands).toEqual([]);
  });

  test('offers the commands that the evaluator declares', () => {
    declared = { commands: [shout], run: async () => [] };
    const { result } = renderHook(() => useLanguageEditorCommands());
    expect(result.current.provider).toBe(declared);
    expect(result.current.commands).toEqual([shout]);
  });
});

describe('useShortcutRows', () => {
  test('the core shortcuts are there for every language, and share only where it is bound', () => {
    const { result: withShare } = renderHook(() => useShortcutRows(true));
    expect(withShare.current.core.map(row => [row.id, row.keys.win, row.keys.mac])).toEqual([
      ['evaluate', ['Shift-Enter'], ['Shift-Enter']],
      ['share', ['Ctrl-Shift-S'], ['Command-Shift-S']],
    ]);
    expect(withShare.current.language).toEqual([]);

    const { result: without } = renderHook(() => useShortcutRows(false));
    expect(without.current.core.map(row => row.id)).toEqual(['evaluate']);
  });

  test('the language rows are the commands of the selected evaluator, as they are bound', () => {
    declared = {
      commands: [
        shout,
        { ...shout, id: 'takes-share', keys: ['Mod-Shift-S'] },
        { ...shout, id: 'both', title: 'Both', keys: ['Mod-Shift-S', 'Mod-Alt-U'] },
      ],
      run: async () => [],
    };
    const { result } = renderHook(() => useShortcutRows(true));
    expect(result.current.language.map(row => [row.id, row.keys.win])).toEqual([
      ['shout', ['Ctrl-Shift-U']],
      ['both', ['Ctrl-Alt-U']],
    ]);
    expect(result.current.language[0]).toMatchObject({
      title: 'Shout',
      description: 'Shout the first line.',
    });
  });

  test('another evaluator has other rows', () => {
    declared = { commands: [shout], run: async () => [] };
    const { result, rerender } = renderHook(() => useShortcutRows(true));
    expect(result.current.language.map(row => row.id)).toEqual(['shout']);
    declared = undefined;
    rerender();
    expect(result.current.language).toEqual([]);
  });
});
