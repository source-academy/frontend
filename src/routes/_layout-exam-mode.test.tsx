import { configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, render, screen } from '@testing-library/react';
import disableDevtool from 'disable-devtool';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router';
import SessionActions from 'src/commons/application/actions/SessionActions';
import { Role } from 'src/commons/application/ApplicationTypes';
import rootReducer from 'src/commons/application/reducers/RootReducer';
import { mockInitialStore } from 'src/commons/mocks/StoreMocks';
import { actions } from 'src/commons/utils/ActionsHelper';
import Constants from 'src/commons/utils/Constants';
import WorkspaceActions from 'src/commons/workspace/WorkspaceActions';
import { beforeEach, expect, test, vi } from 'vitest';

import { Component as RootLayout } from './_layout';
import { Component as CourseLayout } from './courses/[course-id]/_layout';

vi.mock('disable-devtool', () => ({ default: vi.fn() }));
vi.mock(
  '../commons/navigationBar/NavigationBar',
  () => import('src/commons/utils/__fixtures__/EmptyComponent'),
);

let detectorOptions: Parameters<typeof disableDevtool>[0];

beforeEach(() => {
  vi.restoreAllMocks();
  vi.mocked(disableDevtool).mockClear();
  detectorOptions = undefined;
  vi.mocked(disableDevtool).mockImplementation(options => {
    detectorOptions ??= options;
    return { success: true, reason: '' };
  });
  window.localStorage.clear();
  window.sessionStorage.clear();
});

function renderExam(isPaused = false, enableExamMode = true, role = Role.Student) {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: mockInitialStore({
      session: { userId: 1, courseId: 10, isPaused, enableExamMode, role },
    }).getState(),
    middleware: () => [],
  });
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
      detectorOptions!.ondevtoolopen!(1, vi.fn());
    });

  return { ...view, store, dispatch, pauseRequests, detect };
}

test('restores a persisted pause after refresh without reporting a new detection', () => {
  const { pauseRequests } = renderExam(true);

  expect(screen.getByText('Source Academy Paused')).toBeInTheDocument();
  expect(pauseRequests()).toHaveLength(0);
});

test('pausing removes the work UI without clearing drafts or stopping execution', () => {
  const { detect, dispatch, store } = renderExam();
  act(() => {
    store.dispatch(WorkspaceActions.updateEditorValue('assessment', 0, 'unsaved draft'));
    store.dispatch(WorkspaceActions.updateHasUnsavedChanges('assessment', true));
  });
  detect();
  expect(screen.queryByLabelText('Student work')).not.toBeInTheDocument();
  act(() => {
    store.dispatch(SessionActions.setExamPaused(true));
  });
  fireEvent.change(screen.getByLabelText('Course Resume Code'), { target: { value: 'code' } });
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  expect(dispatch).toHaveBeenCalledWith(SessionActions.validateResumeCode('code'));
  act(() => {
    store.dispatch(SessionActions.setExamPaused(false));
  });
  expect(screen.getByLabelText('Student work')).toBeInTheDocument();
  expect(store.getState().workspaces.assessment.editorTabs[0].value).toBe('unsaved draft');
  expect(store.getState().workspaces.assessment.hasUnsavedChanges).toBe(true);
  expect(dispatch).not.toHaveBeenCalledWith(actions.beginInterruptExecution('assessment'));
});

test('pause state changes do not invent focus events or reinstall browser checks', () => {
  const { store, dispatch } = renderExam();
  dispatch.mockClear();
  const initializations = vi.mocked(disableDevtool).mock.calls.length;
  for (const isPaused of [true, false]) {
    act(() => {
      store.dispatch(
        SessionActions.setUser({
          userId: 1,
          name: 'Student',
          username: 'student',
          courses: [],
          isPaused,
        }),
      );
    });
  }
  expect(dispatch).not.toHaveBeenCalledWith(SessionActions.reportFocusRegain());
  expect(dispatch).not.toHaveBeenCalledWith(SessionActions.reportFocusLost());
  expect(disableDevtool).toHaveBeenCalledTimes(initializations);
});

test('records an initially hidden tab and ignores repeated visibility notifications', () => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  const { dispatch } = renderExam();
  expect(dispatch).toHaveBeenCalledWith(SessionActions.reportFocusLost());
  expect(dispatch).not.toHaveBeenCalledWith(SessionActions.reportFocusRegain());
  dispatch.mockClear();
  fireEvent(document, new Event('visibilitychange'));
  expect(dispatch).not.toHaveBeenCalledWith(SessionActions.reportFocusLost());
});

test('ending an exam releases an existing local pause', () => {
  const { store, detect } = renderExam();
  detect();
  act(() => {
    store.dispatch(SessionActions.setCourseConfiguration({ enableExamMode: false }));
  });
  expect(screen.queryByText('Source Academy Paused')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Student work')).toBeInTheDocument();
});

test('the first detector callback uses real student reporting after preview ends', () => {
  window.localStorage.setItem(Constants.isPreviewExamModeLocalStorageKey, 'true');
  const preview = renderExam(false, false, Role.Admin);
  const firstCallback = detectorOptions!.ondevtoolopen;
  preview.unmount();
  const student = renderExam();
  expect(detectorOptions!.ondevtoolopen).toBe(firstCallback);
  student.detect();
  expect(student.pauseRequests()).toHaveLength(1);
});

test('a retained pause flag does not block normal use after exam mode ends', () => {
  renderExam(true, false);
  expect(screen.queryByText('Source Academy Paused')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Student work')).toBeVisible();
});

test('coalesces detector callbacks before a pause request is acknowledged', () => {
  const { detect, pauseRequests } = renderExam();

  act(() => {
    detect();
    detect();
  });
  expect(screen.getByText('Source Academy Paused')).toBeInTheDocument();
  detect();
  expect(pauseRequests()).toHaveLength(1);
});

test('does not send detector requests while already paused', () => {
  const { detect, pauseRequests } = renderExam(true);

  detect();
  detect();
  expect(pauseRequests()).toHaveLength(0);
});

test('suppresses reports after confirmation and allows a new report after resume', () => {
  const { store, detect, pauseRequests } = renderExam();
  detect();
  const request = pauseRequests()[0][0] as ReturnType<typeof SessionActions.pauseUser>;
  act(() => {
    request.payload.onComplete();
    store.dispatch(SessionActions.setExamPaused(true));
  });
  detect();
  detect();
  expect(pauseRequests()).toHaveLength(1);
  act(() => store.dispatch(SessionActions.setExamPaused(false)));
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

test('retries unconfirmed pauses three seconds after completion without overlapping requests', () => {
  vi.useFakeTimers();
  const view = renderExam();
  try {
    view.detect();
    expect(screen.getByLabelText('Course Resume Code')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled();
    act(() => vi.advanceTimersByTime(6_000));
    expect(view.pauseRequests()).toHaveLength(1);
    for (const count of [1, 2]) {
      const request = view.pauseRequests()[count - 1][0] as ReturnType<
        typeof SessionActions.pauseUser
      >;
      act(() => request.payload.onComplete());
      view.detect();
      act(() => vi.advanceTimersByTime(2_999));
      expect(view.pauseRequests()).toHaveLength(count);
      act(() => vi.advanceTimersByTime(1));
      expect(view.pauseRequests()).toHaveLength(count + 1);
    }
    act(() => view.store.dispatch(SessionActions.setExamPaused(true)));
    expect(screen.getByLabelText('Course Resume Code')).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Submit' })).toBeEnabled();
    act(() => vi.advanceTimersByTime(6_000));
    expect(view.pauseRequests()).toHaveLength(3);
  } finally {
    view.unmount();
    vi.useRealTimers();
  }
});

test('an unconfirmed local pause does not survive reload', () => {
  const first = renderExam();
  first.detect();
  first.unmount();
  const restored = renderExam();
  expect(screen.getByLabelText('Student work')).toBeVisible();
  expect(restored.pauseRequests()).toHaveLength(0);
});

test.each(['exam end', 'course change', 'user change', 'unmount'])(
  'cancels a scheduled pause retry on %s',
  change => {
    vi.useFakeTimers();
    const view = renderExam();
    try {
      view.detect();
      const request = view.pauseRequests()[0][0] as ReturnType<typeof SessionActions.pauseUser>;
      act(() => request.payload.onComplete());
      act(() => {
        if (change === 'exam end') {
          view.store.dispatch(SessionActions.setCourseConfiguration({ enableExamMode: false }));
        } else if (change === 'course change') {
          view.store.dispatch(SessionActions.setCourseRegistration({ courseId: 20 }));
        } else if (change === 'user change') {
          view.store.dispatch(
            SessionActions.setUser({
              userId: 2,
              username: 'other',
              name: 'Other',
              courses: [],
              isPaused: false,
            }),
          );
        } else {
          view.unmount();
        }
      });
      act(() => vi.advanceTimersByTime(6_000));
      expect(view.pauseRequests()).toHaveLength(1);
    } finally {
      view.unmount();
      vi.useRealTimers();
    }
  },
);

test('a restored login cannot switch courses before the exam lock is known', () => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: mockInitialStore({
      session: { name: 'Student', role: Role.Student, courseId: 1 },
    }).getState(),
    middleware: () => [],
  });
  const dispatch = vi.spyOn(store, 'dispatch');
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/courses/2']}>
        <Routes>
          <Route element={<RootLayout />}>
            <Route path="/courses/:courseId" element={<CourseLayout />}>
              <Route index element={<div>Course home</div>} />
            </Route>
          </Route>
        </Routes>
      </MemoryRouter>
    </Provider>,
  );
  expect(screen.getByText('Checking course access...')).toBeInTheDocument();
  act(() => {
    store.dispatch(SessionActions.setCourseConfiguration({ enableExamMode: true }));
    store.dispatch(
      SessionActions.setUser({
        userId: 1,
        username: 'student',
        name: 'Student',
        courses: [],
        isPaused: false,
      }),
    );
  });
  expect(screen.getByText('Course home')).toBeInTheDocument();
  expect(dispatch).not.toHaveBeenCalledWith(SessionActions.updateLatestViewedCourse(2));
});
