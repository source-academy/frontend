import type { Ace } from 'ace-builds';

// Compared by screen row, so that a long line that wraps counts as several lines.
export const isOnFirstLine = (editor: Ace.Editor): boolean =>
  editor.getCursorPositionScreen().row === 0;

export const isOnLastLine = (editor: Ace.Editor): boolean =>
  editor.getCursorPositionScreen().row >= editor.session.getScreenLength() - 1;

/**
 * Up and Down move through the lines of a multi-line input first, and browse the history only
 * from its first and last line.
 */
export const browseHistoryOrMove = (
  editor: Ace.Editor,
  direction: 'up' | 'down',
  browseHistory: () => void,
): void => {
  if (direction === 'up' ? isOnFirstLine(editor) : isOnLastLine(editor)) {
    browseHistory();
    return;
  }
  if (direction === 'up') {
    editor.navigateUp(1);
  } else {
    editor.navigateDown(1);
  }
};
