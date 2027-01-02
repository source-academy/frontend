import { coursePath } from '../../commons/api/apiClient';
import { ApiError } from '../../commons/api/errors';
import { type RequestMethod, send } from '../../commons/api/send';
import { store } from '../../commons/application/store';

/**
 * Resolves with the reply whatever its status, as the callers show what the backend says to a
 * refusal.
 */
const sendRequest =
  (route: string) => async (requestPath: string, method: RequestMethod, body?: object) => {
    const { accessToken, refreshToken } = store.getState().session;
    return send(coursePath(`${route}/${requestPath}`), method, {
      accessToken,
      refreshToken,
      body,
      // A file goes as multipart data, which sets its own content type
      noContentType: body instanceof FormData,
    }).catch(error => {
      if (error instanceof ApiError) {
        return error.response;
      }
      throw error;
    });
  };

export const sendAssetRequest = sendRequest(`admin/assets`);
export const sendStoryRequest = sendRequest(`stories`);
export const sendAdminStoryRequest = sendRequest(`admin/stories`);
