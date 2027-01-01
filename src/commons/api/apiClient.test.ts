import { beforeEach, describe, expect, test, vi } from 'vitest';

import {
  answer,
  resetBackend,
  sentRequests,
  store,
  warnings,
} from '../sagas/__fixtures__/fakeBackend';
import { actions } from '../utils/ActionsHelper';
import { apiClient, coursePath } from './apiClient';
import { ApiError, NetworkError, SessionExpiredError } from './errors';
import { showApiError } from './showApiError';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

beforeEach(() => resetBackend());

const failure = (request: Promise<unknown>) =>
  request.then(
    () => expect.unreachable(),
    (error: unknown) => error,
  );

test('a request carries the session token, and gives the parsed answer', async () => {
  answer('PUT courses/1/things', { json: { id: 2 } });

  expect(await apiClient.put(coursePath('things'), { name: 'a' })).toEqual({ id: 2 });
  expect(sentRequests()).toEqual([
    { request: 'PUT courses/1/things', token: 'access', body: { name: 'a' } },
  ]);
});

describe('a request that fails', () => {
  test('rejects with the status and the answer of the backend, and tells nobody', async () => {
    answer('GET things', { status: 400, text: 'No such thing' });

    const error = (await failure(apiClient.get('things'))) as ApiError;

    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(400);
    expect(await error.response.text()).toBe('No such thing');
    expect(warnings()).toEqual([]);
  });

  test('rejects with a network error if the backend cannot be reached', async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('offline'));

    expect(await failure(apiClient.get('things'))).toBeInstanceOf(NetworkError);
  });

  test('renews an expired access token, and sends the request again', async () => {
    answer('GET things', { status: 401 }, { json: [] });
    answer('POST auth/refresh', { json: { access_token: 'new', refresh_token: 'next' } });

    expect(await apiClient.get('things')).toEqual([]);
    expect(sentRequests().map(r => [r.request, r.token])).toEqual([
      ['GET things', 'access'],
      ['POST auth/refresh', undefined],
      ['GET things', 'new'],
    ]);
  });

  test('logs the user out if the token cannot be renewed', async () => {
    answer('GET things', { status: 401 });
    answer('POST auth/refresh', { status: 401 });

    expect(await failure(apiClient.get('things'))).toBeInstanceOf(SessionExpiredError);
    expect(store.getState().session.accessToken).toBeUndefined();
    expect(warnings()).toEqual(['Please login again']);
  });
});

test('showApiError reports a refusal, and gives null', async () => {
  answer('GET things', { status: 500 });

  expect(await apiClient.get('things').catch(showApiError)).toBeNull();
  expect(warnings()).toHaveLength(1);
});

test('showApiError throws on what is not a failed request', () => {
  expect(() => showApiError(new TypeError('a mistake'))).toThrow('a mistake');
});

test('a request about a course needs one to be selected', () => {
  store.dispatch(actions.logOut());

  expect(() => coursePath('things')).toThrow('No course selected');
});
