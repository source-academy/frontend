import { act, render } from '@testing-library/react';
import type { Ace } from 'ace-builds';
import { Provider } from 'react-redux';
import { mockInitialStore } from 'src/commons/mocks/StoreMocks';
import { describe, expect, test } from 'vitest';

import ReplInputHarness from './ReplInputHarness';

const history = ['first\nsecond line', 'older'];

const editorOf = (container: HTMLElement): Ace.Editor =>
  (container.querySelector('.ace_editor') as unknown as { env: { editor: Ace.Editor } }).env.editor;

describe('ReplInput', () => {
  test('after browsing to an entry the cursor is at the end of its last line', () => {
    const { container } = render(
      <Provider store={mockInitialStore()}>
        <ReplInputHarness history={history} initial="x = 1" />
      </Provider>,
    );
    const editor = editorOf(container);
    editor.moveCursorTo(0, 0);

    act(() => {
      editor.commands.exec('browseHistoryUp', editor, undefined);
    });

    expect(editor.getValue()).toBe(history[0]);
    expect(editor.getCursorPosition()).toEqual({ row: 1, column: 'second line'.length });
  });

  test('typing after a browse that changed nothing does not move the cursor to the end', async () => {
    const { container } = render(
      <Provider store={mockInitialStore()}>
        <ReplInputHarness history={history} initial="abc" />
      </Provider>,
    );
    const editor = editorOf(container);
    // Down with no history to browse: the value stays the same.
    editor.moveCursorTo(0, 1);
    act(() => {
      editor.commands.exec('browseHistoryDown', editor, undefined);
    });
    await new Promise(resolve => setTimeout(resolve, 10));
    editor.moveCursorTo(0, 1);
    await act(async () => {
      editor.insert('Z');
    });
    expect(editor.getValue()).toBe('aZbc');
    expect(editor.getCursorPosition().column).toBe(2);
  });

  test('a repeated history entry still puts the cursor at the end of the entry', () => {
    const { container } = render(
      <Provider store={mockInitialStore()}>
        <ReplInputHarness history={['two\nlines', 'two\nlines']} initial="" />
      </Provider>,
    );
    const editor = editorOf(container);

    act(() => {
      editor.commands.exec('browseHistoryUp', editor, undefined);
    });
    expect(editor.getCursorPosition()).toEqual({ row: 1, column: 'lines'.length });

    // The second Up recalls the same text, so only the history position changes.
    editor.moveCursorTo(0, 0);
    act(() => {
      editor.commands.exec('browseHistoryUp', editor, undefined);
    });
    expect(editor.getValue()).toBe('two\nlines');
    expect(editor.getCursorPosition()).toEqual({ row: 1, column: 'lines'.length });
  });
});
