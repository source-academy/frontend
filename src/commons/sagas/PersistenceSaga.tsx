/// <reference types="gapi" />
/// <reference types="google.accounts" />
/// <reference types="gapi.client.drive-v3" />
/// <reference types="google.picker" />
import { Intent } from '@blueprintjs/core';
import { call, put, select } from 'redux-saga/effects';
import { BRIEF_NOTIFICATION_TIMEOUT_MS } from 'src/commons/utils/notifications/notificationConstants';

import LanguageDirectoryActions from '../../features/directory/LanguageDirectoryActions';
import type { PersistenceFile } from '../../features/persistence/PersistenceTypes';
import type { OverallState } from '../application/ApplicationTypes';
import { combineSagaHandlers } from '../redux/utils';
import { actions } from '../utils/ActionsHelper';
import Constants from '../utils/Constants';
import { showSimpleConfirmDialog, showSimplePromptDialog } from '../utils/DialogHelper';
import { recordLegacyUsage } from '../utils/legacyUsage';
import {
  dismiss,
  showMessage,
  showSuccessMessage,
  showWarningMessage,
} from '../utils/notifications/NotificationsHelper';
import type { AsyncReturnType } from '../utils/TypeHelper';
import { selectWorkspace } from './SafeEffects';

const DISCOVERY_DOCS = ['https://www.googleapis.com/discovery/v1/apis/drive/v3/rest'];
const SCOPES =
  'profile https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email';
const UPLOAD_PATH = 'https://www.googleapis.com/upload/drive/v3/files';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const USER_INFO_PATH = 'https://www.googleapis.com/oauth2/v3/userinfo';
// A browser only opens a popup shortly after a click, so the check of a stored token must not take
// long before the popup that renews it
const TOKEN_CHECK_TIMEOUT_MS = 1500;

// Special ID value for the Google Drive API.
const ROOT_ID = 'root';

const MIME_SOURCE = 'text/plain';
// const MIME_FOLDER = 'application/vnd.google-apps.folder';

// Google Identity Services token client; set once in initialise()
let tokenClient: google.accounts.oauth2.TokenClient;
type TokenRequest = {
  promise: Promise<google.accounts.oauth2.TokenResponse>;
  settle: {
    resolve: (resp: google.accounts.oauth2.TokenResponse) => void;
    reject: (reason: unknown) => void;
  };
};

/** Thrown into whoever waits for a token request that LOGOUT_GOOGLE abandoned. */
class TokenRequestCancelledError extends Error {}
/** Thrown when the user signed in but did not allow access to Google Drive. */
class DriveAccessDeniedError extends Error {}

// GIS has a single callback for all requests, so there is one pending request that every caller shares
let pendingTokenRequest: TokenRequest | undefined;

const PersistenceSaga = combineSagaHandlers({
  [actions.logoutGoogle.type]: {
    takeLatest: function* () {
      yield put(actions.playgroundUpdatePersistenceFile(undefined));
      // A popup that is still open must not log the user back in when it completes
      cancelTokenRequest();
      yield call(ensureInitialised);
      yield call(gapi.client.setToken, null);
      yield put(actions.removeGoogleUserAndAccessToken());
    },
  },
  [actions.loginGoogle.type]: {
    takeLatest: function* () {
      try {
        yield call(ensureInitialised);
        yield call(getToken);
      } catch (ex) {
        if (ex instanceof TokenRequestCancelledError) {
          return;
        }
        console.error(ex);
        yield call(
          showWarningMessage,
          ex instanceof DriveAccessDeniedError
            ? 'Could not log in to Google: access to Google Drive is needed to open and save files.'
            : 'Could not log in to Google.',
          BRIEF_NOTIFICATION_TIMEOUT_MS,
        );
      }
    },
  },
  [actions.persistenceOpenPicker.type]: {
    takeLatest: function* () {
      let toastKey: string | undefined;
      try {
        yield call(ensureInitialisedAndAuthorised);

        const { id, name, picked } = yield call(pickFile, 'Pick a file to open');
        if (!picked) {
          return;
        }
        const confirmOpen: boolean = yield call(showSimpleConfirmDialog, {
          title: 'Opening from Google Drive',
          contents: (
            <p>
              Opening <strong>{name}</strong> will overwrite the current contents of your workspace.
              Are you sure?
            </p>
          ),
          positiveLabel: 'Open',
          negativeLabel: 'Cancel',
        });
        if (!confirmOpen) {
          return;
        }

        toastKey = yield call(showMessage, {
          message: 'Opening file...',
          timeout: 0,
          intent: Intent.PRIMARY,
        });

        const { result: meta } = yield call([gapi.client.drive.files, 'get'], {
          fileId: id,
          fields: 'appProperties',
        });
        const contents = yield call([gapi.client.drive.files, 'get'], { fileId: id, alt: 'media' });
        const activeEditorTabIndex: number | null = yield select(
          (state: OverallState) => state.workspaces.playground.activeEditorTabIndex,
        );
        if (activeEditorTabIndex === null) {
          throw new Error('No active editor tab found.');
        }
        yield put(actions.updateEditorValue('playground', activeEditorTabIndex, contents.body));
        yield put(actions.playgroundUpdatePersistenceFile({ id, name, lastSaved: new Date() }));
        if (meta && meta.appProperties) {
          const { language, evaluator, chapter } = meta.appProperties;
          if (language) {
            yield put(LanguageDirectoryActions.setSelectedLanguage(language, evaluator));
          } else if (/^[1-4]$/.test(chapter)) {
            // Files saved before the language directory recorded a Source chapter (their
            // variants have no directory counterpart); the directory's Source languages are
            // named after the chapters, as in legacy share links.
            recordLegacyUsage('drive-file-chapter');
            yield put(LanguageDirectoryActions.setSelectedLanguage(`source${chapter}`));
          }
        }

        yield call(showSuccessMessage, `Loaded ${name}.`, BRIEF_NOTIFICATION_TIMEOUT_MS);
      } catch (ex) {
        console.error(ex);
        yield call(showWarningMessage, `Error while opening file.`, BRIEF_NOTIFICATION_TIMEOUT_MS);
      } finally {
        if (toastKey) {
          dismiss(toastKey);
        }
      }
    },
  },
  [actions.persistenceSaveFileAs.type]: {
    takeLatest: function* () {
      let toastKey: string | undefined;
      try {
        yield call(ensureInitialisedAndAuthorised);

        const [activeEditorTabIndex, editorTabs, language, evaluator] = yield select(
          (state: OverallState) => [
            state.workspaces.playground.activeEditorTabIndex,
            state.workspaces.playground.editorTabs,
            state.languageDirectory.selectedLanguageId,
            state.languageDirectory.selectedEvaluatorId,
          ],
        );

        if (activeEditorTabIndex === null) {
          throw new Error('No active editor tab found.');
        }
        const code = editorTabs[activeEditorTabIndex].value;

        const pickedDir: PickFileResult = yield call(
          pickFile,
          'Pick a folder, or cancel to pick the root folder',
          {
            pickFolders: true,
            showFolders: true,
            showFiles: false,
          },
        );

        const saveToDir: PersistenceFile = pickedDir.picked
          ? pickedDir
          : { id: ROOT_ID, name: 'My Drive' };

        const pickedFile: PickFileResult = yield call(
          pickFile,
          `Saving to ${saveToDir.name}; pick a file to overwrite, or cancel to save as a new file`,
          {
            pickFolders: false,
            showFolders: false,
            showFiles: true,
            rootFolder: saveToDir.id,
          },
        );

        if (pickedFile.picked) {
          const reallyOverwrite: boolean = yield call(showSimpleConfirmDialog, {
            title: 'Saving to Google Drive',
            contents: (
              <span>
                Really overwrite <strong>{pickedFile.name}</strong>?
              </span>
            ),
          });
          if (!reallyOverwrite) {
            return;
          }
          yield put(actions.playgroundUpdatePersistenceFile(pickedFile));
          yield put(actions.persistenceSaveFile(pickedFile));
        } else {
          const response: AsyncReturnType<typeof showSimplePromptDialog> = yield call(
            showSimplePromptDialog,
            {
              title: 'Saving to Google Drive',
              contents: (
                <>
                  <p>
                    Saving to folder <strong>{saveToDir.name}</strong>.
                  </p>
                  <p>Save as name?</p>
                </>
              ),
              positiveLabel: 'Save as new file',
              negativeLabel: 'Cancel',
              props: {
                validationFunction: value => !!value,
              },
            },
          );

          if (!response.buttonResponse) {
            return;
          }

          const config: IPlaygroundConfig = playgroundConfig(language, evaluator);

          toastKey = yield call(showMessage, {
            message: `Saving as ${response.value}...`,
            timeout: 0,
            intent: Intent.PRIMARY,
          });

          const newFile = yield call(
            createFile,
            response.value,
            saveToDir.id,
            MIME_SOURCE,
            code,
            config,
          );

          yield put(actions.playgroundUpdatePersistenceFile({ ...newFile, lastSaved: new Date() }));
          yield call(
            showSuccessMessage,
            `${response.value} successfully saved to Google Drive.`,
            BRIEF_NOTIFICATION_TIMEOUT_MS,
          );
        }
      } catch (ex) {
        console.error(ex);
        yield call(showWarningMessage, `Error while saving file.`, BRIEF_NOTIFICATION_TIMEOUT_MS);
      } finally {
        if (toastKey) {
          dismiss(toastKey);
        }
      }
    },
  },
  [actions.persistenceSaveFile.type]: function* ({ payload: { id, name } }) {
    let toastKey: string | undefined;
    try {
      toastKey = yield call(showMessage, {
        message: `Saving as ${name}...`,
        timeout: 0,
        intent: Intent.PRIMARY,
      });

      yield call(ensureInitialisedAndAuthorised);

      const { activeEditorTabIndex, editorTabs } = yield* selectWorkspace('playground');
      const [language, evaluator]: [string | null, string | null] = yield select(
        (state: OverallState) => [
          state.languageDirectory.selectedLanguageId,
          state.languageDirectory.selectedEvaluatorId,
        ],
      );

      if (activeEditorTabIndex === null) {
        throw new Error('No active editor tab found.');
      }
      const code = editorTabs[activeEditorTabIndex].value;

      // PATCH keeps properties that are omitted; null removes them.
      const config: IPlaygroundConfig = {
        language: language ?? null,
        evaluator: evaluator ?? null,
      };
      yield call(updateFile, id, name, MIME_SOURCE, code, config);
      yield put(actions.playgroundUpdatePersistenceFile({ id, name, lastSaved: new Date() }));
      yield call(
        showSuccessMessage,
        `${name} successfully saved to Google Drive.`,
        BRIEF_NOTIFICATION_TIMEOUT_MS,
      );
    } catch (ex) {
      console.error(ex);
      yield call(showWarningMessage, `Error while saving file.`, BRIEF_NOTIFICATION_TIMEOUT_MS);
    } finally {
      if (toastKey) {
        dismiss(toastKey);
      }
    }
  },
  [actions.persistenceInitialise.type]: function* () {
    yield call(ensureInitialised);
    // Restore the token persisted in local storage, if it is still valid.
    const accessToken: string | undefined = yield select(
      (state: OverallState) => state.session.googleAccessToken,
    );
    if (accessToken) {
      if (!gapi.client.getToken()) {
        yield call(gapi.client.setToken, { access_token: accessToken });
      }
      yield call(handleUserChanged, accessToken);
    }
  },
});

/** Stored as the Drive file's `appProperties`, whose values must be strings. */
type IPlaygroundConfig = {
  /** Language directory ids; omitted (or null, to remove them) when no language was selected. */
  language?: string | null;
  evaluator?: string | null;
};

const playgroundConfig = (
  language: string | null,
  evaluator: string | null,
): IPlaygroundConfig => ({
  ...(language ? { language } : {}),
  ...(evaluator ? { evaluator } : {}),
});

// Reason for this: we don't want to initialise and load the gapi JS until
// it is actually needed
// Note the following properties of Promises:
// - It is okay to call .then() multiple times on the same promise
// - It is okay to call resolve() multiple times (the subsequent resolves have
//   no effect
// See ECMA 262: https://www.ecma-international.org/ecma-262/6.0/#sec-promise-resolve-functions
// These two properties make a Promise a good way to have a lazy singleton
// (in this case, the singleton is not an object but the initialisation of the
// gapi library)
let startInitialisation: (_: void) => void;
const initialisationPromise: Promise<void> = new Promise(res => {
  startInitialisation = res;
}).then(initialise);

async function initialise() {
  await new Promise<void>((resolve, reject) =>
    gapi.load('client', { callback: resolve, onerror: reject }),
  );
  await gapi.client.init({ discoveryDocs: DISCOVERY_DOCS });

  // Google Identity Services only issues the access token; the Drive calls still go through gapi.client.
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: Constants.googleClientId!,
    scope: SCOPES,
    callback: resp => {
      if (!pendingTokenRequest) {
        // The request was abandoned (the user logged out): drop the token GIS has set on gapi.client
        gapi.client.setToken(null);
      } else if (resp.error !== undefined) {
        pendingTokenRequest.settle.reject(resp);
      } else if (!google.accounts.oauth2.hasGrantedAllScopes(resp, DRIVE_SCOPE)) {
        // The user may allow the profile but decline Drive; Open and Save would then fail
        gapi.client.setToken(null);
        pendingTokenRequest.settle.reject(new DriveAccessDeniedError());
      } else {
        // GIS has already set the new token on gapi.client by this point
        pendingTokenRequest.settle.resolve(resp);
      }
    },
    // The popup was closed or could not be opened: the callback above is not called then
    error_callback: err => pendingTokenRequest?.settle.reject(err),
  });
}

/** Asks the user for a token; callers that ask while a request is out wait for that one. */
function requestAccessToken(): Promise<google.accounts.oauth2.TokenResponse> {
  if (pendingTokenRequest) {
    return pendingTokenRequest.promise;
  }
  let settle!: TokenRequest['settle'];
  const promise = new Promise<google.accounts.oauth2.TokenResponse>((resolve, reject) => {
    settle = { resolve, reject };
  });
  const request: TokenRequest = { promise, settle };
  pendingTokenRequest = request;
  const clear = () => {
    if (pendingTokenRequest === request) {
      pendingTokenRequest = undefined;
    }
  };
  promise.then(clear, clear);
  try {
    tokenClient.requestAccessToken();
  } catch (err) {
    settle.reject(err);
  }
  return promise;
}

/** Abandons the pending token request, if any: its waiters are rejected and a late response is dropped. */
function cancelTokenRequest() {
  const request = pendingTokenRequest;
  pendingTokenRequest = undefined;
  request?.settle.reject(new TokenRequestCancelledError());
}

/**
 * Stores the user's email and token in the session if the token works, and says whether it did. A
 * stored token is only valid for about an hour, so an expired one is discarded and the user has to
 * log in again. A token that is no longer the client's by the time the profile arrives (the user
 * logged out, or asked for a newer one) is left alone: the answer is not for the current session.
 */
function* handleUserChanged(accessToken: string | undefined): Generator<any, boolean, any> {
  const email: string | undefined = accessToken ? yield call(getUserProfileDataEmail) : undefined;
  if (accessToken && gapi.client.getToken()?.access_token !== accessToken) {
    return false;
  }
  if (!accessToken || !email) {
    yield call(gapi.client.setToken, null);
    yield put(actions.removeGoogleUserAndAccessToken());
    return false;
  }
  yield put(actions.setGoogleUser(email));
  yield put(actions.setGoogleAccessToken(accessToken));
  return true;
}

function* getToken() {
  yield call(requestAccessToken);
  const valid: boolean = yield call(handleUserChanged, gapi.client.getToken()?.access_token);
  if (!valid) {
    throw new Error('Google did not accept the access token.');
  }
}

function* ensureInitialised() {
  startInitialisation();
  yield initialisationPromise;
}

function* ensureInitialisedAndAuthorised() {
  yield call(ensureInitialised);
  const currToken: GoogleApiOAuth2TokenObject | null = yield call(gapi.client.getToken);
  if (currToken === null) {
    yield call(getToken);
    return;
  }
  // The loaded token may have expired. If Google is slow to say, trust the token rather than wait:
  // by the time the answer arrives the click is too old for the browser to allow the renewal popup.
  const email: string | undefined | null = yield call(
    getUserProfileDataEmailWithin,
    TOKEN_CHECK_TIMEOUT_MS,
  );
  if (email === undefined) {
    yield call(getToken);
  }
}

/** The email, undefined if Google rejected the token, or null if it did not answer in time. */
function getUserProfileDataEmailWithin(ms: number): Promise<string | undefined | null> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<null>(resolve => {
    timer = setTimeout(() => resolve(null), ms);
  });
  return Promise.race([getUserProfileDataEmail(), timeout]).finally(() => clearTimeout(timer));
}

function getUserProfileDataEmail(): Promise<string | undefined> {
  return gapi.client
    .request({ path: USER_INFO_PATH })
    .then(r => r.result.email as string | undefined)
    .catch(() => undefined);
}

type PickFileResult =
  | { id: string; name: string; mimeType: string; parentId: string; picked: true }
  | { picked: false };

function pickFile(
  title: string,
  options?: {
    pickFolders?: boolean;
    showFolders?: boolean;
    showFiles?: boolean;
    rootFolder?: string;
  },
): Promise<PickFileResult> {
  const pickFolders = typeof options?.pickFolders === 'undefined' ? false : options?.pickFolders;
  const showFolders = typeof options?.showFolders === 'undefined' ? true : options?.showFolders;
  const showFiles = typeof options?.showFiles === 'undefined' ? true : options?.showFiles;
  return new Promise(res => {
    gapi.load('picker', () => {
      const view = new google.picker.DocsView(
        showFiles ? google.picker.ViewId.DOCS : google.picker.ViewId.FOLDERS,
      );
      if (options?.rootFolder) {
        view.setParent(options.rootFolder);
      }
      view.setOwnedByMe(true);
      view.setIncludeFolders(showFolders);
      view.setSelectFolderEnabled(pickFolders);
      view.setMode(google.picker.DocsViewMode.LIST);

      const picker = new google.picker.PickerBuilder()
        .setTitle(title)
        .enableFeature(google.picker.Feature.NAV_HIDDEN)
        .addView(view)
        .setOAuthToken(gapi.client.getToken().access_token)
        .setAppId(Constants.googleAppId!)
        .setDeveloperKey(Constants.googleApiKey!)
        .setCallback((data: any) => {
          switch (data[google.picker.Response.ACTION]) {
            case google.picker.Action.PICKED: {
              const { id, name, mimeType, parentId } = data.docs[0];
              res({ id, name, mimeType, parentId, picked: true });
              break;
            }
            case google.picker.Action.CANCEL: {
              res({ picked: false });
              break;
            }
          }
        })
        .build();
      picker.setVisible(true);
    });
  });
}

async function createFile(
  filename: string,
  parent: string,
  mimeType: string,
  contents: string = '',
  config: IPlaygroundConfig | {},
): Promise<PersistenceFile> {
  const name = filename;
  const meta = {
    name,
    mimeType,
    parents: [parent],
    appProperties: {
      source: true,
      ...config,
    },
  };

  const { body, headers } = createMultipartBody(meta, contents, mimeType);

  const { result } = await gapi.client.request({
    path: UPLOAD_PATH,
    method: 'POST',
    params: {
      uploadType: 'multipart',
    },
    headers,
    body,
  });
  return { id: result.id, name: result.name };
}

function updateFile(
  id: string,
  name: string,
  mimeType: string,
  contents: string = '',
  config: IPlaygroundConfig | {},
): Promise<any> {
  const meta = {
    name,
    mimeType,
    appProperties: {
      source: true,
      ...config,
    },
  };

  const { body, headers } = createMultipartBody(meta, contents, mimeType);

  return gapi.client.request({
    path: UPLOAD_PATH + '/' + id,
    method: 'PATCH',
    params: {
      uploadType: 'multipart',
    },
    headers,
    body,
  });
}

function createMultipartBody(
  meta: any,
  contents: string,
  contentsMime: string,
): { body: string; boundary: string; headers: { [name: string]: string } } {
  const metaJson = JSON.stringify(meta);
  let boundary: string;
  do {
    boundary = generateBoundary();
  } while (metaJson.includes(boundary) || contents.includes(boundary));

  const body = `--${boundary}
Content-Type: application/json; charset=utf-8

${JSON.stringify(meta)}
--${boundary}
Content-Type: ${contentsMime}

${contents}
--${boundary}--
`;

  return { body, boundary, headers: { 'Content-Type': `multipart/related; boundary=${boundary}` } };
}

// Adapted from
// https://github.com/form-data/form-data/blob/master/lib/form_data.js

// Copyright (c) 2012 Felix Geisendörfer (felix@debuggable.com) and contributors

// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:

// The above copyright notice and this permission notice shall be included in
// all copies or substantial portions of the Software.

// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
// THE SOFTWARE.

function generateBoundary(): string {
  // This generates a 50 character boundary similar to those used by Firefox.
  // They are optimized for boyer-moore parsing.
  let boundary = '--------------------------';
  for (let i = 0; i < 24; i++) {
    boundary += Math.floor(Math.random() * 10).toString(16);
  }

  return boundary;
}

// End adapted part

export default PersistenceSaga;
