import { describe, expect, test } from 'vitest';

import { defaultWorkspaceManager } from '../../application/ApplicationTypes';
import WorkspaceActions from '../WorkspaceActions';
import { WorkspaceReducer } from '../WorkspaceReducer';

describe('setEditorBreakpoint', () => {
  test("leaves the editor's own array changeable", () => {
    // What Ace's getBreakpoints returns: the array that it goes on writing into
    const breakpoints: string[] = [];
    breakpoints[1] = 'ace_breakpoint';

    const state = WorkspaceReducer(
      defaultWorkspaceManager,
      WorkspaceActions.setEditorBreakpoint('playground', 0, breakpoints),
    );

    expect(Object.isFrozen(breakpoints)).toBe(false);
    expect(state.playground.editorTabs[0].breakpoints).toEqual(breakpoints);
  });
});
