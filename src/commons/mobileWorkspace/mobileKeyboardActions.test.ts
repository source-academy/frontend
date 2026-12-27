import { Ace } from 'ace-builds';
import { describe, expect, test, vi } from 'vitest';

import {
  executeMobileKeyboardAction,
  MOBILE_KEYBOARD_ACTION_BUTTONS,
  MOBILE_KEYBOARD_DISPLAY,
  MOBILE_KEYBOARD_LAYOUT,
} from './mobileKeyboardActions';

const EXPECTED_ACTION_TOKENS = ['{undo}', '{redo}', '{comment}', '{outdent}', '{indent}'] as const;

function createMockEditor(readOnly = false) {
  return {
    getReadOnly: vi.fn(() => readOnly),
    navigateLeft: vi.fn(),
    navigateRight: vi.fn(),
    remove: vi.fn(),
    insert: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    toggleCommentLines: vi.fn(),
    indent: vi.fn(),
    blockOutdent: vi.fn(),
  };
}

describe('executeMobileKeyboardAction', () => {
  test.each([
    ['{undo}', 'undo'],
    ['{redo}', 'redo'],
    ['{comment}', 'toggleCommentLines'],
    ['{indent}', 'indent'],
    ['{outdent}', 'blockOutdent'],
  ] as const)('%s calls editor.%s without inserting text', (key, method) => {
    const editor = createMockEditor();

    executeMobileKeyboardAction(editor as unknown as Ace.Editor, key);

    expect(editor[method]).toHaveBeenCalledTimes(1);
    expect(editor.insert).not.toHaveBeenCalled();
  });

  test.each([
    ['{undo}', 'undo'],
    ['{redo}', 'redo'],
    ['{comment}', 'toggleCommentLines'],
    ['{indent}', 'indent'],
    ['{outdent}', 'blockOutdent'],
  ] as const)('%s is ignored in read-only editors', (key, method) => {
    const editor = createMockEditor(true);

    executeMobileKeyboardAction(editor as unknown as Ace.Editor, key);

    expect(editor.getReadOnly).toHaveBeenCalledTimes(1);
    expect(editor[method]).not.toHaveBeenCalled();
    expect(editor.insert).not.toHaveBeenCalled();
  });

  test('keeps navigation available in read-only editors', () => {
    const editor = createMockEditor(true);
    const aceEditor = editor as unknown as Ace.Editor;

    executeMobileKeyboardAction(aceEditor, '{arrowleft}');
    executeMobileKeyboardAction(aceEditor, '{arrowright}');

    expect(editor.navigateLeft).toHaveBeenCalledTimes(1);
    expect(editor.navigateRight).toHaveBeenCalledTimes(1);
  });

  test('preserves navigation, backspace, tab, spaced operators, and literal keys', () => {
    const editor = createMockEditor();
    const aceEditor = editor as unknown as Ace.Editor;

    executeMobileKeyboardAction(aceEditor, '{arrowleft}');
    executeMobileKeyboardAction(aceEditor, '{arrowright}');
    executeMobileKeyboardAction(aceEditor, '{bksp}');
    executeMobileKeyboardAction(aceEditor, '{tab}');
    executeMobileKeyboardAction(aceEditor, '=>');
    executeMobileKeyboardAction(aceEditor, '//');
    executeMobileKeyboardAction(aceEditor, '{');

    expect(editor.navigateLeft).toHaveBeenCalledTimes(1);
    expect(editor.navigateRight).toHaveBeenCalledTimes(1);
    expect(editor.remove).toHaveBeenCalledWith('left');
    expect(editor.insert).toHaveBeenNthCalledWith(1, '\t');
    expect(editor.insert).toHaveBeenNthCalledWith(2, ' => ');
    expect(editor.insert).toHaveBeenNthCalledWith(3, '//');
    expect(editor.insert).toHaveBeenNthCalledWith(4, '{');
  });

  test('exposes all five actions on the single scrollable row with distinct labels', () => {
    expect(MOBILE_KEYBOARD_LAYOUT).toHaveLength(1);
    const tokens = MOBILE_KEYBOARD_LAYOUT[0].split(' ');
    const displayEntries = Object.entries(MOBILE_KEYBOARD_DISPLAY);
    const labels = displayEntries.map(([, label]) => label);

    expect(Object.keys(MOBILE_KEYBOARD_DISPLAY).sort()).toEqual([...EXPECTED_ACTION_TOKENS].sort());
    expect(MOBILE_KEYBOARD_ACTION_BUTTONS.split(' ').sort()).toEqual(
      [...EXPECTED_ACTION_TOKENS].sort(),
    );

    for (const token of EXPECTED_ACTION_TOKENS) {
      expect(tokens).toContain(token);
      const label = MOBILE_KEYBOARD_DISPLAY[token];
      expect(label.trim()).not.toBe('');
      expect(label).not.toBe('//');
    }

    expect(new Set(labels).size).toBe(labels.length);
    expect(tokens).toContain('//');
  });
});
