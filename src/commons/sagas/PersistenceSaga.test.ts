/// <reference types="gapi" />
import { expectSaga } from 'redux-saga-test-plan';
import WorkspaceActions from 'src/commons/workspace/WorkspaceActions';
import LanguageDirectoryActions from 'src/features/directory/LanguageDirectoryActions';
import PlaygroundActions from 'src/features/playground/PlaygroundActions';
import { assert, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import { actions } from '../utils/ActionsHelper';
import { recordLegacyUsage } from '../utils/legacyUsage';
import { BRIEF_NOTIFICATION_TIMEOUT_MS } from '../utils/notifications/notificationConstants';
import { showWarningMessage } from '../utils/notifications/NotificationsHelper';
import PersistenceSaga from './PersistenceSaga';

// mock away the store - the store can't be created in a test, it leads to
// import cycles
// this is before the import below because we need to ensure PersistenceSaga's
// store import is mocked
vi.mock('../application/store');
// Counting the use of a legacy path goes to Sentry; here it is only checked that it happens.
vi.mock('../utils/legacyUsage', () => ({ recordLegacyUsage: vi.fn() }));

const USER_EMAIL = 'test@email.com';
const FILE_ID = '123';
const FILE_NAME = 'file';
const FILE_DATA = '// Hello world';
const LANGUAGE = 'source3';
const EVALUATOR = 'source3Js';

// What the fake Google client holds, and what the fake token client was configured with
let currentToken: { access_token: string } | null = { access_token: 'token' };
let tokenClientConfig: google.accounts.oauth2.TokenClientConfig;
const requestAccessToken = vi.fn();
let driveGranted = true;

beforeEach(() => {
  currentToken = { access_token: 'token' };
  requestAccessToken.mockReset();
  driveGranted = true;
});

beforeAll(() => {
  // Google Identity Services, which is loaded from a script tag in the real app
  window.google = {
    accounts: {
      oauth2: {
        initTokenClient: (config: google.accounts.oauth2.TokenClientConfig) => {
          tokenClientConfig = config;
          return { requestAccessToken: () => requestAccessToken() };
        },
        hasGrantedAllScopes: () => driveGranted,
      },
    },
  } as any;

  window.gapi = {
    client: {
      // a valid token: the userinfo request used to validate it returns the user's email
      request: () => Promise.resolve({ result: { email: USER_EMAIL } }),
      init: () => Promise.resolve(),
      getToken: () => currentToken,
      setToken: (token: { access_token: string } | null) => {
        currentToken = token;
      },
      drive: {
        files: {
          get: () => {},
        },
      },
    },
    load: (apiName: string, callbackOrConfig: gapi.CallbackOrConfig) =>
      typeof callbackOrConfig === 'function' ? callbackOrConfig() : callbackOrConfig.callback(),
  } as any;
});

test('LOGOUT_GOOGLE clears the persistence file, the token and the user', async () => {
  const setToken = vi.spyOn(window.gapi.client, 'setToken');

  await expectSaga(PersistenceSaga)
    .put(actions.playgroundUpdatePersistenceFile(undefined))
    .put(actions.removeGoogleUserAndAccessToken())
    .dispatch(actions.logoutGoogle())
    .silentRun();
  expect(setToken).toBeCalledWith(null);
});

describe('LOGIN_GOOGLE', () => {
  const withoutNotifications = {
    call(effect: { fn: unknown }, next: () => unknown) {
      return effect.fn === showWarningMessage ? undefined : next();
    },
  };
  const warning = (message: string) => [showWarningMessage, message, BRIEF_NOTIFICATION_TIMEOUT_MS];
  const loggedInAs = (token: string) => {
    currentToken = { access_token: token };
    tokenClientConfig.callback({ access_token: token } as google.accounts.oauth2.TokenResponse);
  };

  test('stores the user when the token is accepted', async () => {
    currentToken = null;
    requestAccessToken.mockImplementation(() => setTimeout(() => loggedInAs('new'), 0));
    await expectSaga(PersistenceSaga)
      .provide(withoutNotifications)
      .put(actions.setGoogleUser(USER_EMAIL))
      .put(actions.setGoogleAccessToken('new'))
      .dispatch(actions.loginGoogle())
      .silentRun(100);
  });

  test('warns, and does not wait for ever, when the popup is closed', async () => {
    currentToken = null;
    requestAccessToken.mockImplementation(() =>
      setTimeout(
        () =>
          tokenClientConfig.error_callback?.({
            type: 'popup_closed',
          } as google.accounts.oauth2.ClientConfigError),
        0,
      ),
    );
    await expectSaga(PersistenceSaga)
      .provide(withoutNotifications)
      .call(...(warning('Could not log in to Google.') as [any, ...any[]]))
      .dispatch(actions.loginGoogle())
      .silentRun(100);
  });

  test('warns and discards the token when Google does not accept it', async () => {
    currentToken = null;
    requestAccessToken.mockImplementation(() => setTimeout(() => loggedInAs('bad'), 0));
    const request = vi
      .spyOn(window.gapi.client, 'request')
      .mockImplementation(() => Promise.reject(new Error('401')) as any);
    await expectSaga(PersistenceSaga)
      .provide(withoutNotifications)
      .put(actions.removeGoogleUserAndAccessToken())
      .call(...(warning('Could not log in to Google.') as [any, ...any[]]))
      .not.put(actions.setGoogleUser(USER_EMAIL))
      .dispatch(actions.loginGoogle())
      .silentRun(100);
    request.mockRestore();
  });

  test('warns, and discards the token, when Drive access was not granted', async () => {
    currentToken = null;
    driveGranted = false;
    requestAccessToken.mockImplementation(() => setTimeout(() => loggedInAs('new'), 0));
    await expectSaga(PersistenceSaga)
      .provide(withoutNotifications)
      .call(
        ...([
          showWarningMessage,
          'Could not log in to Google: access to Google Drive is needed to open and save files.',
          BRIEF_NOTIFICATION_TIMEOUT_MS,
        ] as [any, ...any[]]),
      )
      .not.put(actions.setGoogleUser(USER_EMAIL))
      .dispatch(actions.loginGoogle())
      .silentRun(100);
    expect(currentToken).toBeNull();
  });

  test('a popup that completes after LOGOUT_GOOGLE does not log the user back in', async () => {
    currentToken = null;
    requestAccessToken.mockImplementation(() => setTimeout(() => loggedInAs('late'), 40));
    await expectSaga(PersistenceSaga)
      .provide(withoutNotifications)
      .not.put(actions.setGoogleUser(USER_EMAIL))
      .not.put(actions.setGoogleAccessToken('late'))
      .not.call(...(warning('Could not log in to Google.') as [any, ...any[]]))
      .dispatch(actions.loginGoogle())
      .delay(10)
      .dispatch(actions.logoutGoogle())
      .silentRun(150);
    expect(currentToken).toBeNull();
  });

  test('callers that ask while a request is out share it', async () => {
    currentToken = null;
    requestAccessToken.mockImplementation(() => setTimeout(() => loggedInAs('new'), 30));
    await expectSaga(PersistenceSaga)
      .provide(withoutNotifications)
      .put(actions.setGoogleUser(USER_EMAIL))
      .dispatch(actions.loginGoogle())
      .delay(5)
      .dispatch(actions.loginGoogle())
      .silentRun(150);
    expect(requestAccessToken).toHaveBeenCalledTimes(1);
  });
});

describe('PERSISTENCE_INITIALISE', () => {
  test('validates the stored token every time, also when the client already holds one', async () => {
    const request = vi.spyOn(window.gapi.client, 'request');
    await expectSaga(PersistenceSaga)
      .withState({ session: { googleAccessToken: 'token' } })
      .put(actions.setGoogleUser(USER_EMAIL))
      .dispatch(actions.persistenceInitialise())
      .silentRun(100);
    expect(request).toHaveBeenCalled();
    request.mockRestore();
  });

  test('a profile that arrives after LOGOUT_GOOGLE does not restore the user', async () => {
    currentToken = null;
    let answer!: (response: unknown) => void;
    const request = vi.spyOn(window.gapi.client, 'request').mockImplementation(
      () =>
        new Promise(resolve => {
          answer = resolve;
        }) as any,
    );
    setTimeout(() => answer({ result: { email: USER_EMAIL } }), 60);
    await expectSaga(PersistenceSaga)
      .withState({ session: { googleAccessToken: 'stored' } })
      .not.put(actions.setGoogleUser(USER_EMAIL))
      .not.put(actions.setGoogleAccessToken('stored'))
      .dispatch(actions.persistenceInitialise())
      .delay(20)
      .dispatch(actions.logoutGoogle())
      .silentRun(150);
    expect(currentToken).toBeNull();
    request.mockRestore();
  });
});

describe('PERSISTENCE_OPEN_PICKER with a stored token', () => {
  test('does not wait for a slow profile before asking for a new token', async () => {
    const request = vi
      .spyOn(window.gapi.client, 'request')
      .mockImplementation(() => new Promise(() => {}) as any);
    let pickerOpened = false;
    await expectSaga(PersistenceSaga)
      .provide({
        call(effect, next) {
          if (effect.fn.name === 'pickFile') {
            pickerOpened = true;
            return { picked: false };
          }
          return next();
        },
      })
      .dispatch(actions.persistenceOpenPicker())
      .silentRun(2500);
    expect(pickerOpened).toBe(true);
    expect(requestAccessToken).not.toHaveBeenCalled();
    request.mockRestore();
  });
});

describe('PERSISTENCE_OPEN_PICKER', () => {
  test('opens a file on success path', () => {
    return expectSaga(PersistenceSaga)
      .withState({
        languageDirectory: { selectedLanguageId: LANGUAGE, selectedEvaluatorId: EVALUATOR },
        workspaces: {
          playground: {
            activeEditorTabIndex: 0,
            editorTabs: [{ value: FILE_DATA }],
          },
        },
      })
      .dispatch(actions.persistenceOpenPicker())
      .provide({
        call(effect, next) {
          switch (effect.fn.name) {
            case 'pickFile':
              return { id: FILE_ID, name: FILE_NAME, picked: true };
            case 'showSimpleConfirmDialog':
              return true;
            case 'get':
              expect(effect.args[0].fileId).toEqual(FILE_ID);
              if (effect.args[0].alt === 'media') {
                return { body: FILE_DATA };
              } else if (effect.args[0].fields.includes('appProperties')) {
                return {
                  result: {
                    appProperties: {
                      language: LANGUAGE,
                      evaluator: EVALUATOR,
                    },
                  },
                };
              }
              break;
            case 'openFileInPlaygroundSaga':
              return next();
            case 'releaseProgramSaga':
            case 'ensureInitialisedAndAuthorised':
            case 'ensureInitialised':
            case 'showMessage':
            case 'showSuccessMessage':
              return;
          }
          assert.fail(`unexpected function called: ${effect.fn.name}`);
        },
      })
      .put.like({
        action: actions.playgroundUpdatePersistenceFile({ id: FILE_ID, name: FILE_NAME }),
      })
      .put(actions.updateEditorValue('playground', 0, FILE_DATA))
      .put(LanguageDirectoryActions.setSelectedLanguage(LANGUAGE, EVALUATOR))
      .silentRun();
  });

  test('selects the Source language of a file saved with a legacy chapter', () => {
    return expectSaga(PersistenceSaga)
      .dispatch(actions.persistenceOpenPicker())
      .provide({
        call(effect, next) {
          switch (effect.fn.name) {
            case 'pickFile':
              return { id: FILE_ID, name: FILE_NAME, picked: true };
            case 'showSimpleConfirmDialog':
              return true;
            case 'get':
              if (effect.args[0].alt === 'media') {
                return { body: FILE_DATA };
              }
              return {
                result: { appProperties: { chapter: '2', external: 'NONE' } },
              };
            case 'openFileInPlaygroundSaga':
              return next();
            case 'releaseProgramSaga':
            case 'ensureInitialisedAndAuthorised':
            case 'ensureInitialised':
            case 'showMessage':
            case 'showSuccessMessage':
              return;
          }
          assert.fail(`unexpected function called: ${effect.fn.name}`);
        },
      })
      .withState({
        workspaces: { playground: { activeEditorTabIndex: 0, editorTabs: [{ value: FILE_DATA }] } },
      })
      .put(LanguageDirectoryActions.setSelectedLanguage('source2'))
      .silentRun()
      .then(() => {
        expect(recordLegacyUsage).toHaveBeenCalledWith('drive-file-chapter');
      });
  });

  test('does not open if picker cancelled', () => {
    return expectSaga(PersistenceSaga)
      .dispatch(actions.persistenceOpenPicker())
      .provide({
        call(effect, next) {
          switch (effect.fn.name) {
            case 'pickFile':
              return { id: '', name: '', picked: true };
            case 'showSimpleConfirmDialog':
              return false;
            case 'openFileInPlaygroundSaga':
              return next();
            case 'releaseProgramSaga':
            case 'ensureInitialisedAndAuthorised':
            case 'ensureInitialised':
              return;
          }
          assert.fail(`unexpected function called: ${effect.fn.name}`);
        },
      })
      .not.put.like({ action: { type: PlaygroundActions.playgroundUpdatePersistenceFile.type } })
      .not.put.like({ action: { type: WorkspaceActions.updateEditorValue.type } })
      .not.put.like({ action: { type: LanguageDirectoryActions.setSelectedLanguage.type } })
      .silentRun();
  });

  test('does not open if confirm cancelled', () => {
    return expectSaga(PersistenceSaga)
      .dispatch(actions.persistenceOpenPicker())
      .provide({
        call(effect, next) {
          switch (effect.fn.name) {
            case 'pickFile':
              return { picked: false };
            case 'openFileInPlaygroundSaga':
              return next();
            case 'releaseProgramSaga':
            case 'ensureInitialisedAndAuthorised':
            case 'ensureInitialised':
              return;
          }
          assert.fail(`unexpected function called: ${effect.fn.name}`);
        },
      })
      .not.put.like({ action: { type: PlaygroundActions.playgroundUpdatePersistenceFile.type } })
      .not.put.like({ action: { type: WorkspaceActions.updateEditorValue.type } })
      .not.put.like({ action: { type: LanguageDirectoryActions.setSelectedLanguage.type } })
      .silentRun();
  });
});

test('PERSISTENCE_SAVE_FILE saves', () => {
  let updateFileCalled = false;
  return expectSaga(PersistenceSaga)
    .withState({
      languageDirectory: { selectedLanguageId: LANGUAGE, selectedEvaluatorId: EVALUATOR },
      workspaces: {
        playground: {
          activeEditorTabIndex: 0,
          editorTabs: [{ value: FILE_DATA }],
        },
      },
    })
    .dispatch(actions.persistenceSaveFile({ id: FILE_ID, name: FILE_NAME }))
    .provide({
      call(effect, next) {
        switch (effect.fn.name) {
          case 'updateFile':
            expect(updateFileCalled).toBe(false);
            expect(effect.args).toEqual([
              FILE_ID,
              FILE_NAME,
              'text/plain',
              FILE_DATA,
              { language: LANGUAGE, evaluator: EVALUATOR },
            ]);
            updateFileCalled = true;
            return;
          case 'openFileInPlaygroundSaga':
            return next();
          case 'releaseProgramSaga':
          case 'ensureInitialisedAndAuthorised':
          case 'ensureInitialised':
          case 'showMessage':
          case 'showSuccessMessage':
            return;
        }
        assert.fail(`unexpected function called: ${effect.fn.name}`);
      },
    })
    .put.like({
      action: actions.playgroundUpdatePersistenceFile({ id: FILE_ID, name: FILE_NAME }),
    })
    .not.put.like({ action: { type: WorkspaceActions.updateEditorValue.type } })
    .not.put.like({ action: { type: LanguageDirectoryActions.setSelectedLanguage.type } })
    .silentRun();
});

test('saves the program that was there when saving began, however long signing in takes', () => {
  let uploaded: unknown;
  const playground = { activeEditorTabIndex: 0, editorTabs: [{ value: 'mine' }] };
  return expectSaga(PersistenceSaga)
    .withState({
      languageDirectory: { selectedLanguageId: LANGUAGE, selectedEvaluatorId: EVALUATOR },
      workspaces: { playground },
    })
    .provide({
      call(effect) {
        // The user changes the menu group while the sign-in window is open.
        if (effect.fn.name === 'ensureInitialisedAndAuthorised') {
          playground.editorTabs = [{ value: 'the other program' }];
        }
        if (effect.fn.name === 'updateFile') {
          uploaded = effect.args[3];
        }
      },
    })
    .dispatch(actions.persistenceSaveFile({ id: FILE_ID, name: FILE_NAME }))
    .silentRun()
    .then(() => expect(uploaded).toBe('mine'));
});

test('a file saved while the program was swapped is not attached to the new one', () => {
  let revision = 0;
  return expectSaga(PersistenceSaga)
    .withState({
      languageDirectory: { selectedLanguageId: LANGUAGE, selectedEvaluatorId: EVALUATOR },
      workspaces: { playground: { activeEditorTabIndex: 0, editorTabs: [{ value: FILE_DATA }] } },
    })
    .provide({
      select({ selector }, next) {
        return selector.name === 'selectProgramRevision' ? revision : next();
      },
      call(effect) {
        // The user changes the menu group during the upload.
        if (effect.fn.name === 'updateFile') {
          revision += 1;
        }
      },
    })
    .not.put.like({ action: { type: actions.playgroundUpdatePersistenceFile.type } })
    .dispatch(actions.persistenceSaveFile({ id: FILE_ID, name: FILE_NAME }))
    .silentRun();
});

describe('PERSISTENCE_SAVE_FILE_AS', () => {
  const DIR = { id: '456', name: 'Directory', picked: true };

  test('overwrites a file in root', async () => {
    let updateFileCalled = false;
    await expectSaga(PersistenceSaga)
      .withState({
        languageDirectory: { selectedLanguageId: LANGUAGE, selectedEvaluatorId: EVALUATOR },
        workspaces: {
          playground: {
            activeEditorTabIndex: 0,
            editorTabs: [{ value: FILE_DATA }],
          },
        },
      })
      .dispatch(actions.persistenceSaveFileAs())
      .provide({
        call(effect, next) {
          switch (effect.fn.name) {
            case 'pickFile':
              if (effect.args[1].pickFolders) {
                return { picked: false };
              }
              expect(effect.args[1].rootFolder).toEqual('root');
              return { id: FILE_ID, name: FILE_NAME, picked: true };
            case 'updateFile':
              expect(updateFileCalled).toBe(false);
              expect(effect.args).toEqual([
                FILE_ID,
                FILE_NAME,
                'text/plain',
                FILE_DATA,
                { language: LANGUAGE, evaluator: EVALUATOR },
              ]);
              updateFileCalled = true;
              return;
            case 'showSimpleConfirmDialog':
              return true;
            case 'openFileInPlaygroundSaga':
              return next();
            case 'releaseProgramSaga':
            case 'ensureInitialisedAndAuthorised':
            case 'ensureInitialised':
            case 'showMessage':
            case 'showSuccessMessage':
              return;
          }
          assert.fail(`unexpected function called: ${effect.fn.name}`);
        },
      })
      .put.like({
        action: actions.playgroundUpdatePersistenceFile({ id: FILE_ID, name: FILE_NAME }),
      })
      .not.put.like({ action: { type: WorkspaceActions.updateEditorValue.type } })
      .not.put.like({ action: { type: LanguageDirectoryActions.setSelectedLanguage.type } })
      .silentRun();
    expect(updateFileCalled).toBe(true);
  });

  test('overwrites a file in a directory', async () => {
    let updateFileCalled = false;
    await expectSaga(PersistenceSaga)
      .withState({
        languageDirectory: { selectedLanguageId: LANGUAGE, selectedEvaluatorId: EVALUATOR },
        workspaces: {
          playground: {
            activeEditorTabIndex: 0,
            editorTabs: [{ value: FILE_DATA }],
          },
        },
      })
      .dispatch(actions.persistenceSaveFileAs())
      .provide({
        call(effect, next) {
          switch (effect.fn.name) {
            case 'pickFile':
              if (effect.args[1].pickFolders) {
                return DIR;
              }
              expect(effect.args[1].rootFolder).toEqual(DIR.id);
              return { id: FILE_ID, name: FILE_NAME, picked: true };
            case 'updateFile':
              expect(updateFileCalled).toBe(false);
              expect(effect.args).toEqual([
                FILE_ID,
                FILE_NAME,
                'text/plain',
                FILE_DATA,
                { language: LANGUAGE, evaluator: EVALUATOR },
              ]);
              updateFileCalled = true;
              return;
            case 'showSimpleConfirmDialog':
              return true;
            case 'openFileInPlaygroundSaga':
              return next();
            case 'releaseProgramSaga':
            case 'ensureInitialisedAndAuthorised':
            case 'ensureInitialised':
            case 'showMessage':
            case 'showSuccessMessage':
              return;
          }
          assert.fail(`unexpected function called: ${effect.fn.name}`);
        },
      })
      .put.like({
        action: actions.playgroundUpdatePersistenceFile({ id: FILE_ID, name: FILE_NAME }),
      })
      .not.put.like({ action: { type: WorkspaceActions.updateEditorValue.type } })
      .not.put.like({ action: { type: LanguageDirectoryActions.setSelectedLanguage.type } })
      .silentRun();
    expect(updateFileCalled).toBe(true);
  });

  test('creates a new file in root', async () => {
    let createFileCalled = false;
    await expectSaga(PersistenceSaga)
      .withState({
        languageDirectory: { selectedLanguageId: LANGUAGE, selectedEvaluatorId: EVALUATOR },
        workspaces: {
          playground: {
            activeEditorTabIndex: 0,
            editorTabs: [{ value: FILE_DATA }],
          },
        },
      })
      .dispatch(actions.persistenceSaveFileAs())
      .provide({
        call(effect, next) {
          switch (effect.fn.name) {
            case 'pickFile':
              if (effect.args[1].pickFolders) {
                return { picked: false };
              }
              expect(effect.args[1].rootFolder).toEqual('root');
              return { picked: false };
            case 'createFile':
              expect(createFileCalled).toBe(false);
              expect(effect.args).toEqual([
                FILE_NAME,
                'root',
                'text/plain',
                FILE_DATA,
                { language: LANGUAGE, evaluator: EVALUATOR },
              ]);
              createFileCalled = true;
              return { id: FILE_ID, name: FILE_NAME };
            case 'showSimplePromptDialog':
              return { buttonResponse: true, value: FILE_NAME };
            case 'ensureInitialisedAndAuthorised':
            case 'ensureInitialised':
            case 'showMessage':
            case 'showSuccessMessage':
              return;
            default:
              console.log(effect);
          }
          assert.fail(`unexpected function called: ${effect.fn.name}`);
        },
      })
      .put.like({
        action: actions.playgroundUpdatePersistenceFile({ id: FILE_ID, name: FILE_NAME }),
      })
      .not.put.like({ action: { type: WorkspaceActions.updateEditorValue.type } })
      .not.put.like({ action: { type: LanguageDirectoryActions.setSelectedLanguage.type } })
      .silentRun();
    expect(createFileCalled).toBe(true);
  });

  test('creates a new file in a directory', async () => {
    let createFileCalled = false;
    await expectSaga(PersistenceSaga)
      .withState({
        languageDirectory: { selectedLanguageId: LANGUAGE, selectedEvaluatorId: EVALUATOR },
        workspaces: {
          playground: {
            activeEditorTabIndex: 0,
            editorTabs: [{ value: FILE_DATA }],
          },
        },
      })
      .dispatch(actions.persistenceSaveFileAs())
      .provide({
        call(effect, next) {
          switch (effect.fn.name) {
            case 'pickFile':
              if (effect.args[1].pickFolders) {
                return DIR;
              }
              expect(effect.args[1].rootFolder).toEqual(DIR.id);
              return { picked: false };
            case 'createFile':
              expect(createFileCalled).toBe(false);
              expect(effect.args).toEqual([
                FILE_NAME,
                DIR.id,
                'text/plain',
                FILE_DATA,
                { language: LANGUAGE, evaluator: EVALUATOR },
              ]);
              createFileCalled = true;
              return { id: FILE_ID, name: FILE_NAME };
            case 'showSimplePromptDialog':
              return { buttonResponse: true, value: FILE_NAME };
            case 'ensureInitialisedAndAuthorised':
            case 'ensureInitialised':
            case 'showMessage':
            case 'showSuccessMessage':
              return;
            default:
              console.log(effect);
          }
          assert.fail(`unexpected function called: ${effect.fn.name}`);
        },
      })
      .put.like({
        action: actions.playgroundUpdatePersistenceFile({ id: FILE_ID, name: FILE_NAME }),
      })
      .not.put.like({ action: { type: WorkspaceActions.updateEditorValue.type } })
      .not.put.like({ action: { type: LanguageDirectoryActions.setSelectedLanguage.type } })
      .silentRun();
    expect(createFileCalled).toBe(true);
  });

  test('does not overwrite if cancelled', () =>
    expectSaga(PersistenceSaga)
      .withState({
        languageDirectory: { selectedLanguageId: LANGUAGE, selectedEvaluatorId: EVALUATOR },
        workspaces: {
          playground: {
            activeEditorTabIndex: 0,
            editorTabs: [{ value: FILE_DATA }],
          },
        },
      })
      .dispatch(actions.persistenceSaveFileAs())
      .provide({
        call(effect, next) {
          switch (effect.fn.name) {
            case 'pickFile':
              if (effect.args[1].pickFolders) {
                return DIR;
              }
              expect(effect.args[1].rootFolder).toEqual(DIR.id);
              return { id: FILE_ID, name: FILE_NAME, picked: true };
            case 'showSimpleConfirmDialog':
              return false;
            case 'openFileInPlaygroundSaga':
              return next();
            case 'releaseProgramSaga':
            case 'ensureInitialisedAndAuthorised':
            case 'ensureInitialised':
            case 'showMessage':
            case 'showSuccessMessage':
              return;
          }
          assert.fail(`unexpected function called: ${effect.fn.name}`);
        },
      })
      .not.put.like({ action: { type: PlaygroundActions.playgroundUpdatePersistenceFile.type } })
      .not.put.like({ action: { type: WorkspaceActions.updateEditorValue.type } })
      .not.put.like({ action: { type: LanguageDirectoryActions.setSelectedLanguage.type } })
      .silentRun());

  test('does not create a new file if cancelled', () =>
    expectSaga(PersistenceSaga)
      .withState({
        languageDirectory: { selectedLanguageId: LANGUAGE, selectedEvaluatorId: EVALUATOR },
        workspaces: {
          playground: {
            activeEditorTabIndex: 0,
            editorTabs: [{ value: FILE_DATA }],
          },
        },
      })
      .dispatch(actions.persistenceSaveFileAs())
      .provide({
        call(effect, next) {
          switch (effect.fn.name) {
            case 'pickFile':
              if (effect.args[1].pickFolders) {
                return DIR;
              }
              expect(effect.args[1].rootFolder).toEqual(DIR.id);
              return { picked: false };
            case 'showSimplePromptDialog':
              return { buttonResponse: false, value: FILE_NAME };
            case 'ensureInitialisedAndAuthorised':
            case 'ensureInitialised':
            case 'showMessage':
            case 'showSuccessMessage':
              return;
            default:
              console.log(effect);
          }
          assert.fail(`unexpected function called: ${effect.fn.name}`);
        },
      })
      .not.put.like({ action: { type: PlaygroundActions.playgroundUpdatePersistenceFile.type } })
      .not.put.like({ action: { type: WorkspaceActions.updateEditorValue.type } })
      .not.put.like({ action: { type: LanguageDirectoryActions.setSelectedLanguage.type } })
      .silentRun());
});
