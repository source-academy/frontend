import { act, render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import SessionActions from 'src/commons/application/actions/SessionActions';
import { Role } from 'src/commons/application/ApplicationTypes';
import { createStore } from 'src/commons/application/store';
import {
  setEditorSessionId,
  setSessionDetails,
} from 'src/commons/collabEditing/CollabEditingActions';
import WorkspaceActions from 'src/commons/workspace/WorkspaceActions';
import { Component as RootLayout } from 'src/routes/_layout';
import { expect, test, vi } from 'vitest';

import Playground from './Playground';

vi.mock('disable-devtool', () => ({ default: vi.fn() }));
vi.mock(
  'src/commons/navigationBar/NavigationBar',
  () => import('src/commons/utils/__fixtures__/EmptyComponent'),
);
const { open, close, unlisten, lookup } = vi.hoisted(() => ({
  open: vi.fn(),
  close: vi.fn(),
  unlisten: vi.fn(),
  lookup: vi.fn(),
}));
vi.mock('src/commons/collabEditing/CollabEditingHelper', () => ({
  getSessionUrl: () => 'ws://localhost/session',
  getDocInfoFromSessionId: lookup,
}));
vi.mock('@sourceacademy/sharedb-ace', () => ({
  default: class {
    constructor() {
      open();
    }
    WS = { close, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    connections = { editor: { unlisten } };
    on = vi.fn();
    off = vi.fn();
  },
}));

test('activating exam mode disconnects the editor and discards session links without losing code', async () => {
  const store = createStore();
  store.dispatch(SessionActions.setCourseRegistration({ role: Role.Student }));
  store.dispatch(WorkspaceActions.updateEditorValue('playground', 0, 'local draft'));
  store.dispatch(setEditorSessionId('playground', 'abc'));
  store.dispatch(setSessionDetails('playground', { docId: 'doc', readOnly: false, owner: true }));
  const router = createMemoryRouter(
    [
      {
        Component: RootLayout,
        children: [{ path: '/playground/:playgroundCode?', element: <Playground /> }],
      },
    ],
    { initialEntries: ['/playground'] },
  );
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  expect(open).toHaveBeenCalledTimes(1);
  act(() => {
    store.dispatch(SessionActions.setCourseConfiguration({ enableExamMode: true }));
  });
  expect(close).toHaveBeenCalledOnce();
  expect(unlisten).toHaveBeenCalledOnce();
  expect(store.getState().workspaces.playground).toMatchObject({
    editorSessionId: '',
    sessionDetails: null,
    sharedbConnected: false,
  });
  await act(() => router.navigate('/playground/abc'));
  expect(router.state.location.pathname).toBe('/playground');
  act(() => {
    store.dispatch(SessionActions.setCourseConfiguration({ enableExamMode: false }));
  });
  expect(lookup).not.toHaveBeenCalled();
  expect(open).toHaveBeenCalledTimes(1);
  expect(store.getState().workspaces.playground.editorTabs[0].value).toBe('local draft');

  // A new join is allowed after the exam, but its reply may arrive during the next exam.
  let complete!: (doc: { docId: string; defaultReadOnly: boolean }) => void;
  lookup.mockReturnValue(
    new Promise(resolve => {
      complete = resolve;
    }),
  );
  await act(() => router.navigate('/playground/new'));
  expect(lookup).toHaveBeenCalledWith('new');
  await act(async () => {
    store.dispatch(SessionActions.setCourseConfiguration({ enableExamMode: true }));
  });
  await act(async () => {
    complete({ docId: 'doc', defaultReadOnly: false });
  });
  expect(open).toHaveBeenCalledTimes(1);
  expect(store.getState().workspaces.playground.editorTabs[0].value).toBe('local draft');
});
