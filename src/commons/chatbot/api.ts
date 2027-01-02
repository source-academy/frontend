import { apiClient } from '../api/apiClient';
import { ApiError } from '../api/errors';
import { reportApiError } from '../api/showApiError';
import { HTTP_STATUS } from '../utils/httpStatus';

/** A POST to one of the chatbots. A failure is reported, except a conflict, and thrown on. */
export const postToChatbot = async <T>(path: string, body: object) =>
  apiClient.post<T>(path, body).catch(error => {
    if (!(error instanceof ApiError && error.status === HTTP_STATUS.CONFLICT)) {
      reportApiError(error);
    }
    throw error;
  });
