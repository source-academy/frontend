import { act, fireEvent, render, screen } from '@testing-library/react';
import disableDevtool from 'disable-devtool';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router';
import SessionActions from 'src/commons/application/actions/SessionActions';
import { Role } from 'src/commons/application/ApplicationTypes';
import { mockInitialStore } from 'src/commons/mocks/StoreMocks';
import Constants from 'src/commons/utils/Constants';
import { beforeEach, expect, test, vi } from 'vitest';

import { Component as RootLayout } from './_layout';

vi.mock('disable-devtool', () => ({ default: vi.fn() }));
vi.mock(
  '../commons/navigationBar/NavigationBar',
  () => import('src/commons/utils/__fixtures__/EmptyComponent'),
);

beforeEach(() => {
  vi.mocked(disableDevtool).mockClear();
  window.localStorage.clear();
});

function renderExam(isPaused = false, enableExamMode = true, role = Role.Student) {
  const store = mockInitialStore({ session: { isPaused, enableExamMode, role } });
  const dispatch = vi.spyOn(store, 'dispatch');
  const view = render(
    <Provider store={store}>
      <MemoryRouter>
        <Routes>
          <Route element={<RootLayout />}>
            <Route index element={<input aria-label="Student work" />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </Provider>,
  );
  const pauseRequests = () =>
    dispatch.mock.calls.filter(([action]) => action.type === SessionActions.pauseUser.type);
  const detect = () =>
    act(() => {
      const options = vi.mocked(disableDevtool).mock.calls.at(-1)?.[0];
      options!.ondevtoolopen!(1, vi.fn());
    });

  return { ...view, dispatch, pauseRequests, detect };
}

test('restores a persisted pause after refresh without reporting a new detection', () => {
  const { pauseRequests } = renderExam(true);

  expect(screen.getByText('Source Academy Paused')).toBeInTheDocument();
  expect(pauseRequests()).toHaveLength(0);
});

test('pausing preserves unsaved editor state when the student resumes', () => {
  const { detect, dispatch } = renderExam();
  fireEvent.change(screen.getByLabelText('Student work'), { target: { value: 'unsaved draft' } });
  detect();
  fireEvent.change(screen.getByLabelText('Course Resume Code'), { target: { value: 'code' } });
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  const action = dispatch.mock.calls.find(
    ([request]) => request.type === SessionActions.validateResumeCode.type,
  )![0] as ReturnType<typeof SessionActions.validateResumeCode>;
  act(() => action.payload.callback(true));
  expect(screen.getByLabelText('Student work')).toHaveValue('unsaved draft');
});

test('a retained pause flag does not block normal use after exam mode ends', () => {
  renderExam(true, false);
  expect(screen.queryByText('Source Academy Paused')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Student work')).toBeVisible();
});

test('reports every detector callback even before a pause request is acknowledged', () => {
  const { detect, pauseRequests } = renderExam();

  detect();
  expect(screen.getByText('Source Academy Paused')).toBeInTheDocument();
  detect();
  expect(pauseRequests()).toHaveLength(2);
});

test('reports actual detections while already paused', () => {
  const { detect, pauseRequests } = renderExam(true);

  detect();
  detect();
  expect(pauseRequests()).toHaveLength(2);
});

test('stale detector callbacks cannot report after exam monitoring stops', () => {
  const { detect, unmount, pauseRequests } = renderExam();
  unmount();
  detect();
  expect(pauseRequests()).toHaveLength(0);
});

test('reports tab visibility changes without pausing', () => {
  const { dispatch, pauseRequests } = renderExam();
  const visibility = vi.spyOn(document, 'visibilityState', 'get');

  visibility.mockReturnValue('hidden');
  fireEvent(document, new Event('visibilitychange'));
  expect(dispatch).toHaveBeenCalledWith(SessionActions.reportFocusLost());

  dispatch.mockClear();
  visibility.mockReturnValue('visible');
  fireEvent(document, new Event('visibilitychange'));
  expect(dispatch).toHaveBeenCalledWith(SessionActions.reportFocusRegain());
  expect(pauseRequests()).toHaveLength(0);
  visibility.mockRestore();
});

test.each([
  [false, Role.Student],
  [true, Role.Staff],
])('does not monitor outside a student exam (%s, %s)', (enabled, role) => {
  const { pauseRequests } = renderExam(false, enabled, role);

  expect(disableDevtool).not.toHaveBeenCalled();
  expect(pauseRequests()).toHaveLength(0);
});

test('admin preview pauses and resumes locally without sending audit requests', () => {
  window.localStorage.setItem(Constants.isPreviewExamModeLocalStorageKey, 'true');
  const { detect, dispatch } = renderExam(false, false, Role.Admin);

  detect();
  expect(screen.getByText('Source Academy Paused')).toBeInTheDocument();
  fireEvent(document, new Event('visibilitychange'));
  for (const action of [
    SessionActions.pauseUser,
    SessionActions.reportFocusLost,
    SessionActions.reportFocusRegain,
    SessionActions.validateResumeCode,
  ]) {
    expect(dispatch.mock.calls.some(([request]) => request.type === action.type)).toBe(false);
  }

  fireEvent.click(screen.getByRole('button', { name: 'Resume preview' }));
  expect(screen.queryByText('Source Academy Paused')).not.toBeInTheDocument();
  expect(dispatch).not.toHaveBeenCalledWith(
    expect.objectContaining({ type: SessionActions.validateResumeCode.type }),
  );
});

test('a local preview flag does not suppress real student exam reports', () => {
  window.localStorage.setItem(Constants.isPreviewExamModeLocalStorageKey, 'true');
  const { detect, dispatch, pauseRequests } = renderExam();

  detect();
  expect(pauseRequests()).toHaveLength(1);
  expect(dispatch).toHaveBeenCalledWith(SessionActions.reportFocusRegain());
  expect(screen.queryByRole('button', { name: 'Resume preview' })).not.toBeInTheDocument();
});
