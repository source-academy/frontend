import { HTTP_STATUS } from 'src/commons/utils/httpStatus';

import { ApiError, NetworkError } from '../api/errors';
import { type RequestMethod, send, type SendOptions } from '../api/send';
import { reportApiError } from '../api/showApiError';

export type { RequestMethod };
export { generateApiCallHeadersAndFetchOptions } from '../api/send';
export {
  autoLogoutMessage,
  promptReloginMessage,
  userSessionExpiredNotificationKey,
} from '../api/sessionExpiry';
export {
  getResponseErrorMessage,
  networkErrorMessage,
  networkErrorNotificationKey,
} from '../api/showApiError';

type RequestOptions = SendOptions & {
  /** Shown instead of the status when the backend refuses */
  errorMessage?: string;
};

/**
 * `send` for the requests that are not on `apiClient` yet: a failure is reported to the user, and
 * gives `null`. A 409 Conflict is returned, for the caller to read.
 */
export const request = async (
  path: string,
  method: RequestMethod,
  opts: RequestOptions,
  rawUrl?: string,
): Promise<Response | null> => {
  try {
    return await send(path, method, opts, rawUrl);
  } catch (error) {
    if (error instanceof ApiError && error.status === HTTP_STATUS.CONFLICT) {
      return error.response;
    }
    try {
      return reportApiError(error, opts.errorMessage);
    } catch {
      return reportApiError(new NetworkError(error));
    }
  }
};
