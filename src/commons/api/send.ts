import { cloneDeep } from 'lodash-es';
import { store } from 'src/commons/application/store';

import type { Tokens } from '../application/types/SessionTypes';
import { refreshTokens } from '../auth/refreshTokens';
import { actions } from '../utils/ActionsHelper';
import Constants from '../utils/Constants';
import { HTTP_STATUS } from '../utils/httpStatus';
import { ApiError, NetworkError, SessionExpiredError } from './errors';
import { expireSession } from './sessionExpiry';
import { showApiError } from './showApiError';

export type RequestMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

export type SendOptions = {
  accessToken?: string;
  body?: object;
  /** Set to true when sending multipart data */
  noContentType?: boolean;
  /** Set to true to leave out `Accept: application/json` */
  noHeaderAccept?: boolean;
  /** Without one, an expired access token cannot be renewed */
  refreshToken?: string;
  withCredentials?: boolean;
};

let refreshingTokensPromise: Promise<Tokens | null> | undefined;

/**
 * Sends a request to the backend, renewing an expired access token. Requests that find it expired
 * at the same time share one renewal, and are then sent again.
 *
 * Resolves only with a successful response, and otherwise throws an `ApiError`, a `NetworkError` or
 * a `SessionExpiredError`.
 */
export async function send(
  path: string,
  method: RequestMethod,
  opts: SendOptions,
  rawUrl?: string,
): Promise<Response> {
  if (Constants.forwardLoadBalancerCookies) {
    // Always attach cookies to every API call
    opts.withCredentials = true;
  }
  const fetchOptions = generateApiCallHeadersAndFetchOptions(method, opts);

  let resp: Response;
  try {
    resp = await fetch(rawUrl || `${Constants.backendUrl}/v2/${path}`, fetchOptions);
  } catch (err) {
    // `fetch` throws only when network error is encountered (https://developer.mozilla.org/en-US/docs/Web/API/fetch)
    throw new NetworkError(err);
  }
  if (resp.ok) {
    return resp;
  }
  // A 401 without a refresh token is the token exchange itself, or a failed renewal
  if (resp.status !== HTTP_STATUS.UNAUTHORIZED || !opts.refreshToken) {
    throw new ApiError(resp);
  }

  let retriedResp: Response;
  try {
    refreshingTokensPromise ??= refreshTokens(opts.refreshToken, sendForRefresh);

    // Blocks other API calls that failed due to expired access token, while performing a single refresh token flow
    const newTokens = await refreshingTokensPromise;
    if (!newTokens) {
      throw Error('Invalid refreshed token');
    }

    store.dispatch(actions.setTokens(newTokens));
    const updatedFetchOptions = cloneDeep(fetchOptions);
    updatedFetchOptions.headers.set('Authorization', `Bearer ${newTokens.accessToken}`);

    retriedResp = await fetch(`${Constants.backendUrl}/v2/${path}`, updatedFetchOptions);
    if (retriedResp.status === HTTP_STATUS.UNAUTHORIZED) {
      // Something went wrong with the refreshed access token (this should never happen)
      throw Error('Invalid refreshed access token');
    }
  } catch {
    expireSession();
    throw new SessionExpiredError();
  } finally {
    refreshingTokensPromise = undefined;
  }

  if (!retriedResp.ok) {
    throw new ApiError(retriedResp);
  }
  return retriedResp;
}

const sendForRefresh = (path: string, method: 'POST', opts: SendOptions) =>
  send(path, method, opts).catch(showApiError);

export const generateApiCallHeadersAndFetchOptions = (method: RequestMethod, opts: SendOptions) => {
  const headers = new Headers();
  if (!opts.noHeaderAccept) {
    headers.append('Accept', 'application/json');
  }
  if (opts.accessToken) {
    headers.append('Authorization', `Bearer ${opts.accessToken}`);
  }
  const fetchOpts: {
    method: RequestMethod;
    headers: Headers;
    body?: any;
    credentials?: RequestCredentials;
  } = { method, headers };
  if (opts.body) {
    if (opts.noContentType) {
      // Content Type is not needed for sending multipart data
      fetchOpts.body = opts.body as any;
    } else {
      headers.append('Content-Type', 'application/json');
      fetchOpts.body = JSON.stringify(opts.body);
    }
  }
  if (opts.withCredentials) {
    fetchOpts.credentials = 'include';
  }

  return fetchOpts;
};
