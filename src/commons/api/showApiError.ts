import { HTTP_STATUS } from '../utils/httpStatus';
import { showWarningMessage } from '../utils/notifications/NotificationsHelper';
import { reportUnexpectedError } from '../utils/reportUnexpectedError';
import {
  ApiError,
  InvalidResponseError,
  isBackendError,
  NetworkError,
  SessionExpiredError,
} from './errors';

export const networkErrorNotificationKey = 'networkError';
export const networkErrorMessage = 'Error while communicating with backend; check your network?';
export const invalidResponseMessage = 'The backend gave an unexpected answer.';
export const failedChangeMessage = 'Something went wrong, and nothing was changed.';
export const getResponseErrorMessage = (resp: Pick<Response, 'status' | 'statusText'>) =>
  `Error while communicating with backend: ${resp.status} ${resp.statusText}`;

/**
 * Tells the user that a request failed, and returns `null`, so that it can end a request:
 * `await getThings().catch(showApiError)`. Anything else that was thrown is thrown on.
 *
 * @param errorMessage shown instead of the status when the backend refuses
 */
export function reportApiError(error: unknown, errorMessage?: string): null {
  if (error instanceof ApiError) {
    // A 401 that gets here was sent without a refresh token, by someone who is not logged in
    if (error.status !== HTTP_STATUS.UNAUTHORIZED) {
      showWarningMessage(errorMessage ?? getResponseErrorMessage(error.response));
    }
  } else if (error instanceof NetworkError) {
    showWarningMessage(networkErrorMessage, undefined, networkErrorNotificationKey);
  } else if (error instanceof InvalidResponseError) {
    // What did not match is for a developer, not for the user
    console.error(error.message, error.cause);
    showWarningMessage(errorMessage ?? invalidResponseMessage);
  } else if (!(error instanceof SessionExpiredError)) {
    throw error;
  }
  return null;
}

/** `reportApiError` for `catch`, which passes nothing but the error. */
export const showApiError = (error: unknown) => reportApiError(error);

/**
 * Tells the user that a change failed. A conflict is explained by the backend, in words for the user.
 * Nothing is thrown on, because a mutation drops what its `onError` throws.
 */
export async function showChangeError(error: unknown) {
  if (error instanceof ApiError && error.status === HTTP_STATUS.CONFLICT) {
    showWarningMessage(await error.response.text());
  } else if (isBackendError(error)) {
    reportApiError(error);
  } else {
    reportUnexpectedError(error);
    showWarningMessage(failedChangeMessage);
  }
}
