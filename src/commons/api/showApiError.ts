import { HTTP_STATUS } from '../utils/httpStatus';
import { showWarningMessage } from '../utils/notifications/NotificationsHelper';
import { ApiError, NetworkError, SessionExpiredError } from './errors';

export const networkErrorNotificationKey = 'networkError';
export const networkErrorMessage = 'Error while communicating with backend; check your network?';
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
  } else if (!(error instanceof SessionExpiredError)) {
    throw error;
  }
  return null;
}

/** `reportApiError` for `catch`, which passes nothing but the error. */
export const showApiError = (error: unknown) => reportApiError(error);
