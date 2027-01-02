import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, test, vi } from 'vitest';

import { mockInitialStore } from '../mocks/StoreMocks';
import { SideContentType } from '../sideContent/SideContentTypes';
import MobileWorkspace, { type MobileWorkspaceProps } from './MobileWorkspace';

// The editor and the REPL are Ace, which has its own tests
vi.mock('src/commons/editor/EditorContainer', () => ({ default: () => <div>the editor</div> }));
vi.mock('src/commons/repl/Repl', () => ({
  default: ({ inputHidden }: { inputHidden?: boolean }) => (
    <div>the REPL{inputHidden && ' without input'}</div>
  ),
}));

const handleEditorEval = vi.fn();
const onChange = vi.fn();

const renderWorkspace = (
  workspaceLocation: 'assessment' | 'playground',
  input: Partial<MobileWorkspaceProps>,
) => {
  const element = (
    <Provider store={mockInitialStore()}>
      <MobileWorkspace
        replProps={{} as any}
        sideBarProps={{ tabs: [] }}
        mobileSideContentProps={{
          workspaceLocation,
          onChange,
          selectedTabId: SideContentType.mobileEditor,
          tabs: { beforeDynamicTabs: [], afterDynamicTabs: [] } as any,
          mobileControlBarProps: {
            editorButtons: [<button key="save">Save</button>],
          },
        }}
        {...input}
      />
    </Provider>
  );
  const router = createMemoryRouter([{ path: '/', element }]);
  return render(<RouterProvider router={router} />);
};

const editor = { editorContainerProps: { handleEditorEval } as any };
const openTab = (id: SideContentType) =>
  fireEvent.click(document.getElementById(`${id}-icon`)!.closest('[role="tab"]')!);

describe('the workspace of a narrow screen', () => {
  test('shows the editor, the REPL and the tabs to move between them', () => {
    renderWorkspace('playground', editor);

    expect(screen.getByText('the editor')).toBeInTheDocument();
    expect(screen.getByText(/the REPL/)).toBeInTheDocument();
    expect(document.getElementById(`${SideContentType.mobileEditor}-icon`)).toBeInTheDocument();
    expect(document.getElementById(`${SideContentType.mobileEditorRun}-icon`)).toBeInTheDocument();
  });

  test('runs the program when the run tab is opened', () => {
    renderWorkspace('playground', editor);
    openTab(SideContentType.mobileEditorRun);

    expect(onChange).toHaveBeenCalledWith(
      SideContentType.mobileEditorRun,
      SideContentType.mobileEditor,
      expect.anything(),
    );
    expect(handleEditorEval).toHaveBeenCalledTimes(1);
  });

  test('keeps the control bar behind a button in the Playground', async () => {
    renderWorkspace('playground', editor);
    expect(screen.queryByText('Save')).not.toBeInTheDocument();
    fireEvent.click(document.querySelector('[data-icon="cog"]')!.closest('button')!);

    expect(await screen.findByText('Save')).toBeInTheDocument();
  });

  test('shows the control bar on top in an assessment, and the question of an MCQ', () => {
    renderWorkspace('assessment', {
      mcqProps: {
        mcq: { content: 'Which?', choices: [{ content: 'This one', hint: null }] } as any,
        handleMCQSubmit: () => {},
      },
    });

    expect(screen.getByText('Save')).toBeInTheDocument();
    expect(screen.getByText('This one')).toBeInTheDocument();
    expect(screen.queryByText('the editor')).not.toBeInTheDocument();
  });
});
