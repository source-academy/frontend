/**
 * The backend, for a feature's `api.ts`: it takes the tokens from the session, and its requests
 * reject with the errors of `errors.ts` when they fail.
 */
import { store } from 'src/commons/application/store';
import type { z } from 'zod';

import { BRIEF_NOTIFICATION_TIMEOUT_MS } from '../utils/notifications/notificationConstants';
import { showWarningMessage } from '../utils/notifications/NotificationsHelper';
import { InvalidResponseError } from './errors';
import { type RequestMethod, send } from './send';

function request(method: RequestMethod, path: string, body?: object) {
  const { accessToken, refreshToken } = store.getState().session;
  const isMultipart = body instanceof FormData;
  return send(path, method, {
    accessToken,
    refreshToken,
    body,
    noContentType: isMultipart,
    // A deletion is answered with no content
    noHeaderAccept: method === 'DELETE',
  });
}

const json = <T>(response: Response) => response.json() as Promise<T>;

async function validated<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  try {
    return schema.parse(await response.json());
  } catch (error) {
    throw new InvalidResponseError(error);
  }
}

export const apiClient = {
  /** `get`, rejecting with an `InvalidResponseError` if the answer does not match the schema. */
  getValidated: <T>(path: string, schema: z.ZodType<T>) =>
    request('GET', path).then(response => validated(response, schema)),
  get: <T>(path: string) => request('GET', path).then(json<T>),
  post: <T>(path: string, body?: object) => request('POST', path, body).then(json<T>),
  put: <T>(path: string, body?: object) => request('PUT', path, body).then(json<T>),
  /** For an action whose reply is not read, and need not be JSON. Resolves with `true`. */
  putForStatus: (path: string, body?: object) => request('PUT', path, body).then(() => true),
  /** `putForStatus` with a POST. */
  postForStatus: (path: string, body?: object) => request('POST', path, body).then(() => true),
  postForText: (path: string, body?: object) =>
    request('POST', path, body).then(response => response.text()),
  /** Resolves with `true`, so that `.catch(showApiError)` leaves something to test. */
  delete: (path: string, body?: object) => request('DELETE', path, body).then(() => true),
};

/**
 * The path of a request about a course: the one that the user has selected, unless it is named, as
 * it must be when the user can select another before the request is sent.
 */
export function coursePath(path: string, courseId = store.getState().session.courseId) {
  if (!courseId) {
    showWarningMessage('No course selected!', BRIEF_NOTIFICATION_TIMEOUT_MS);
    throw new Error('No course selected');
  }
  return `courses/${courseId}/${path}`;
}
