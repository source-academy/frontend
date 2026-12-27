import { render } from '@testing-library/react';
import type { Ace } from 'ace-builds';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { mockInitialStore } from 'src/commons/mocks/StoreMocks';
import { renderTree } from 'src/commons/utils/TestUtils';
import { expect, test, vi } from 'vitest';

import Editor, { type EditorProps } from './Editor';

test('Editor renders correctly', async () => {
  const props: EditorProps = {
    editorTabIndex: 0,
    breakpoints: [],
    editorSessionId: '',
    sessionDetails: null,
    editorValue: '',
    highlightedLines: [],
    handleEditorEval: () => {},
    handleEditorValueChange: (editorTabIndex: number, newEditorValue: string) => {},
    handleEditorUpdateBreakpoints: (editorTabIndex: number, newBreakpoints: string[]) => {},
    handleSetSharedbConnected: () => {},
    handleUpdateHasUnsavedChanges: hasUnsavedChanges => {},
    handlePromptAutocomplete: (row: number, col: number, callback: () => void) => {},
  };
  function Element() {
    return (
      <Provider store={mockInitialStore()}>
        <MemoryRouter>
          <Editor {...props} />
        </MemoryRouter>
      </Provider>
    );
  }
  const tree = await renderTree(<Element />);
  expect(tree).toMatchSnapshot();
});

const editorProps: EditorProps = {
  editorTabIndex: 0,
  breakpoints: [],
  editorSessionId: '',
  sessionDetails: null,
  editorValue: '',
  highlightedLines: [],
  handleEditorEval: () => {},
  handleEditorValueChange: () => {},
  handleEditorUpdateBreakpoints: () => {},
  handleSetSharedbConnected: () => {},
  handleUpdateHasUnsavedChanges: () => {},
  handlePromptAutocomplete: () => {},
};

function aceEditorOf(props: EditorProps): Ace.Editor {
  const { container } = render(
    <Provider store={mockInitialStore()}>
      <MemoryRouter>
        <Editor {...props} />
      </MemoryRouter>
    </Provider>,
  );
  return (container.querySelector('.ace_editor') as unknown as { env: { editor: Ace.Editor } }).env
    .editor;
}

test('the share hotkey runs handleEditorShare', () => {
  const handleEditorShare = vi.fn();
  const editor = aceEditorOf({ ...editorProps, handleEditorShare });

  editor.commands.exec('share', editor, undefined);

  expect(handleEditorShare).toHaveBeenCalledOnce();
});

test('the share hotkey is not bound without handleEditorShare', () => {
  const editor = aceEditorOf(editorProps);

  expect(editor.commands.byName.share).toBeUndefined();
});
