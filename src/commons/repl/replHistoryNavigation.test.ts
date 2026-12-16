import ace from 'ace-builds';
import { describe, expect, test, vi } from 'vitest';

import { browseHistoryOrMove } from './replHistoryNavigation';

function editorWith(text: string, row: number) {
  const editor = ace.edit(document.createElement('div'));
  editor.setValue(text, -1);
  editor.moveCursorTo(row, 0);
  return editor;
}

describe('browseHistoryOrMove', () => {
  test('Up on the first line browses the history', () => {
    const browse = vi.fn();
    const editor = editorWith('a\nb\nc', 0);
    browseHistoryOrMove(editor, 'up', browse);
    expect(browse).toHaveBeenCalledTimes(1);
  });

  test('Up on a later line moves up a line and leaves the history alone', () => {
    const browse = vi.fn();
    const editor = editorWith('a\nb\nc', 2);
    browseHistoryOrMove(editor, 'up', browse);
    expect(browse).not.toHaveBeenCalled();
    expect(editor.getCursorPosition().row).toBe(1);
  });

  test('Down on the last line browses the history', () => {
    const browse = vi.fn();
    const editor = editorWith('a\nb\nc', 2);
    browseHistoryOrMove(editor, 'down', browse);
    expect(browse).toHaveBeenCalledTimes(1);
  });

  test('Down on an earlier line moves down a line and leaves the history alone', () => {
    const browse = vi.fn();
    const editor = editorWith('a\nb\nc', 0);
    browseHistoryOrMove(editor, 'down', browse);
    expect(browse).not.toHaveBeenCalled();
    expect(editor.getCursorPosition().row).toBe(1);
  });

  test('a one-line input always browses the history', () => {
    const browse = vi.fn();
    const editor = editorWith('x', 0);
    browseHistoryOrMove(editor, 'up', browse);
    browseHistoryOrMove(editor, 'down', browse);
    expect(browse).toHaveBeenCalledTimes(2);
  });

  describe('a long line that wraps', () => {
    function wrappedEditor(row: number) {
      const editor = ace.edit(document.createElement('div'));
      editor.setValue('aaaa bbbb cccc dddd', -1);
      editor.session.setUseWrapMode(true);
      editor.session.setWrapLimitRange(6, 6);
      editor.session.adjustWrapLimit(6);
      editor.moveCursorTo(0, 0);
      editor.moveCursorToPosition(editor.session.screenToDocumentPosition(row, 0));
      return editor;
    }

    test('it spans several screen rows, so that the checks below mean something', () => {
      expect(wrappedEditor(0).session.getScreenLength()).toBeGreaterThan(2);
    });

    test('Up moves between its screen rows and browses the history only from the first', () => {
      const browse = vi.fn();
      const editor = wrappedEditor(2);
      browseHistoryOrMove(editor, 'up', browse);
      expect(browse).not.toHaveBeenCalled();
      expect(editor.getCursorPositionScreen().row).toBe(1);

      browseHistoryOrMove(editor, 'up', browse);
      expect(browse).not.toHaveBeenCalled();
      expect(editor.getCursorPositionScreen().row).toBe(0);

      browseHistoryOrMove(editor, 'up', browse);
      expect(browse).toHaveBeenCalledTimes(1);
    });

    test('Down moves between its screen rows and browses the history only from the last', () => {
      const browse = vi.fn();
      const editor = wrappedEditor(0);
      const lastRow = editor.session.getScreenLength() - 1;
      for (let row = 1; row <= lastRow; row++) {
        browseHistoryOrMove(editor, 'down', browse);
        expect(browse).not.toHaveBeenCalled();
        expect(editor.getCursorPositionScreen().row).toBe(row);
      }
      browseHistoryOrMove(editor, 'down', browse);
      expect(browse).toHaveBeenCalledTimes(1);
    });
  });
});
