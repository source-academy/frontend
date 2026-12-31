/**
 * The application of `executionApp` with the real Playground on screen, so that a test reads the
 * REPL as the user does, wherever the output is kept.
 */
import { act, render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { expect, vi } from 'vitest';

import { setUp } from './executionApp';

/** The REPL's entries, one string each, with the parts of an entry separated by `|`. */
function replEntries(container: HTMLElement): string[] {
  const cards = container.querySelectorAll('.repl-output-parent > :not(.row)');
  return [...cards].map(card =>
    [...card.querySelectorAll('pre')].map(part => part.textContent).join('|'),
  );
}

export async function setUpWithPlayground() {
  const app = await setUp();
  const [{ default: Playground }, { WorkspaceSettingsContext, EditorBinding }] = await Promise.all([
    import('../../../pages/playground/Playground'),
    import('../../WorkspaceSettingsContext'),
  ]);
  const router = createMemoryRouter(
    [
      {
        path: '/playground',
        element: (
          <Provider store={app.store}>
            <WorkspaceSettingsContext.Provider
              value={[{ editorBinding: EditorBinding.NONE }, () => {}]}
            >
              <Playground />
            </WorkspaceSettingsContext.Provider>
          </Provider>
        ),
      },
      { path: '*', element: null },
    ],
    { initialEntries: ['/playground'] },
  );
  const view = render(<RouterProvider router={router} />);

  const screen = () => replEntries(view.container);
  /** Output is added in batches, so it can arrive a moment after the run has ended. */
  const screenShows = (expected: string[]) => vi.waitFor(() => expect(screen()).toEqual(expected));
  /** Leaves the page, or comes back to it. */
  const goTo = (path: string) => act(() => router.navigate(path));

  return { ...app, view, screen, screenShows, goTo };
}
