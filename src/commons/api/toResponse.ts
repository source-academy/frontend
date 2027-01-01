import { HTTP_STATUS } from '../utils/httpStatus';
import { ApiError } from './errors';
import { showApiError } from './showApiError';

/**
 * For a caller that reads what the backend says to a conflict: it is returned like a success, with
 * any other failure reported and given as `null`. The text of a success is kept, if the request
 * resolves with it.
 */
export const toResponse = (request: Promise<unknown>) =>
  request.then(
    value => new Response(typeof value === 'string' ? value : undefined),
    error =>
      error instanceof ApiError && error.status === HTTP_STATUS.CONFLICT
        ? error.response
        : showApiError(error),
  );
