import { runSaga, stdChannel, type Task } from 'redux-saga';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { logOut } from '../application/actions/CommonsActions';
import SessionActions from '../application/actions/SessionActions';
import { defaultSession } from '../application/ApplicationTypes';
import { SessionsReducer } from '../application/reducers/SessionsReducer';
import type { SourceActionType } from '../utils/ActionsHelper';
import { watchUserAndCourse } from './BackendSaga';
import * as requests from './RequestsSaga';

type UserResponse = Awaited<ReturnType<typeof requests.getUser>>;

const user = { userId: 1, name: 'Student', username: 'student', courses: [], isPaused: false };
const response: UserResponse = {
  user,
  courseRegistration: null,
  courseConfiguration: null,
  assessmentConfigurations: null,
};
const tasks: Task[] = [];

function deferred() {
  let resolve!: (value: UserResponse) => void;
  const promise = new Promise<UserResponse>(complete => {
    resolve = complete;
  });
  return { promise, resolve };
}

function start() {
  const channel = stdChannel<SourceActionType>();
  let session = { ...defaultSession, userId: 1, accessToken: 'access', refreshToken: 'refresh' };
  const emitted: SourceActionType[] = [];
  const dispatch = (action: SourceActionType) => {
    session = SessionsReducer(session, action) as typeof session;
    emitted.push(action);
    channel.put(action);
  };
  tasks.push(runSaga({ channel, dispatch, getState: () => ({ session }) }, watchUserAndCourse));
  return { dispatch, emitted, refresh: () => dispatch(SessionActions.fetchUserAndCourse()) };
}

beforeEach(() => vi.restoreAllMocks());
afterEach(() => {
  tasks.splice(0).forEach(task => task.cancel());
});

test('overlapping refreshes share one active request and discard its stale result', async () => {
  const first = deferred();
  const next = deferred();
  const getUser = vi
    .spyOn(requests, 'getUser')
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(next.promise);
  const { refresh, emitted } = start();
  refresh();
  refresh();
  refresh();
  expect(getUser).toHaveBeenCalledTimes(1);
  first.resolve(response);
  await vi.waitFor(() => expect(getUser).toHaveBeenCalledTimes(2));
  expect(emitted.some(action => action.type === SessionActions.setUser.type)).toBe(false);
  const paused = { ...user, isPaused: true };
  next.resolve({ ...response, user: paused });
  await vi.waitFor(() => expect(emitted).toContainEqual(SessionActions.setUser(paused)));
  expect(getUser).toHaveBeenCalledTimes(2);
});

test('a further change during the follow-up gets a fresh result without concurrent requests', async () => {
  const first = deferred();
  const second = deferred();
  const third = deferred();
  const getUser = vi
    .spyOn(requests, 'getUser')
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise)
    .mockReturnValueOnce(third.promise);
  const { refresh, emitted } = start();
  refresh();
  refresh();
  first.resolve(response);
  await vi.waitFor(() => expect(getUser).toHaveBeenCalledTimes(2));
  refresh();
  refresh();
  expect(getUser).toHaveBeenCalledTimes(2);
  second.resolve(response);
  await vi.waitFor(() => expect(getUser).toHaveBeenCalledTimes(3));
  expect(emitted.some(action => action.type === SessionActions.setUser.type)).toBe(false);
  third.resolve(response);
  await vi.waitFor(() => expect(emitted).toContainEqual(SessionActions.setUser(user)));
});

test('a failed request does not prevent a later status refresh', async () => {
  const failed = deferred();
  const getUser = vi
    .spyOn(requests, 'getUser')
    .mockReturnValueOnce(failed.promise)
    .mockResolvedValueOnce(response);
  const { refresh, emitted } = start();
  refresh();
  failed.resolve({ ...response, user: null });
  await new Promise(resolve => setTimeout(resolve, 0));
  refresh();
  await vi.waitFor(() => expect(emitted).toContainEqual(SessionActions.setUser(user)));
  expect(getUser).toHaveBeenCalledTimes(2);
});

test('a response arriving after logout cannot restore the previous user', async () => {
  const pending = deferred();
  const getUser = vi.spyOn(requests, 'getUser').mockReturnValueOnce(pending.promise);
  const { refresh, dispatch, emitted } = start();
  refresh();
  dispatch(logOut());
  pending.resolve(response);
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(emitted.some(action => action.type === SessionActions.setUser.type)).toBe(false);
  expect(getUser).toHaveBeenCalledTimes(1);
});

test('credentials changing during a request require a fresh status response', async () => {
  const first = deferred();
  const second = deferred();
  const getUser = vi
    .spyOn(requests, 'getUser')
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise);
  const { refresh, dispatch, emitted } = start();
  refresh();
  dispatch(SessionActions.setTokens({ accessToken: 'new access', refreshToken: 'new refresh' }));
  first.resolve(response);
  await vi.waitFor(() => expect(getUser).toHaveBeenCalledTimes(2));
  expect(getUser).toHaveBeenLastCalledWith({
    accessToken: 'new access',
    refreshToken: 'new refresh',
  });
  expect(emitted.some(action => action.type === SessionActions.setUser.type)).toBe(false);
  second.resolve(response);
  await vi.waitFor(() => expect(emitted).toContainEqual(SessionActions.setUser(user)));
});
