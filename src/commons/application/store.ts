import { configureStore } from '@reduxjs/toolkit';
import { throttle } from 'lodash-es';
import createSagaMiddleware, { type Saga } from 'redux-saga';
import type { SourceActionType } from 'src/commons/utils/ActionsHelper';

import { outputMiddleware, OutputStore } from '../../features/execution/outputStore';
import { generateOctokitInstance } from '../utils/GitHubPersistenceHelper';
import { defaultState, type OverallState } from './ApplicationTypes';
import rootReducer from './reducers/RootReducer';
import { loadStoredState, type SavedState, saveState } from './storedState';

const STORED_STATE_THROTTLE_MS = 1_000;
const DEVTOOLS_HISTORY_LIMIT = 300;

export const store = createStore();

export function createStore(rootSaga?: Saga) {
  const outputs = new OutputStore();
  const sagaMiddleware = createSagaMiddleware({ context: { outputs } });
  const middleware = [sagaMiddleware, outputMiddleware(outputs)];
  const initialStore = loadStore(loadStoredState()) || defaultState;

  const createdStore = configureStore<OverallState, SourceActionType>({
    reducer: rootReducer,
    // Fix for redux-saga type incompatibility
    // See: https://github.com/reduxjs/redux-toolkit/issues/3950
    middleware: middleware as any,
    devTools: { serialize: true, maxAge: DEVTOOLS_HISTORY_LIMIT },
    // We already provide the generic type argument, so we put
    // `as any` to prevent excessively long type inference
    preloadedState: initialStore as any,
    // TODO(#4769): Sentry Redux integration once we update to RTK2
  });

  if (rootSaga) {
    sagaMiddleware.run(rootSaga);
  }

  createdStore.subscribe(
    throttle(() => {
      saveState(createdStore.getState());
    }, STORED_STATE_THROTTLE_MS),
  );

  return Object.assign(createdStore, { runSaga: sagaMiddleware.run, outputs });
}

function loadStore(loadedStore: SavedState | undefined) {
  if (!loadedStore) {
    return undefined;
  }
  return {
    ...defaultState,
    session: {
      ...defaultState.session,
      ...(loadedStore.session ? loadedStore.session : {}),
      githubOctokitObject: {
        octokit: loadedStore.session.githubAccessToken
          ? generateOctokitInstance(loadedStore.session.githubAccessToken)
          : undefined,
      },
    },
    featureFlags: {
      modifiedFlags: {
        ...defaultState.featureFlags.modifiedFlags,
        ...loadedStore.featureFlags,
      },
    },
    playground: {
      ...defaultState.playground,
      programKey: loadedStore.playgroundProgramKey,
      programLanguageId: loadedStore.playgroundProgramLanguageId,
      savedPrograms: loadedStore.playgroundSavedPrograms ?? {},
    },
    languageDirectory: loadedStore.languageMenuChoice
      ? {
          ...defaultState.languageDirectory,
          menuChoice: loadedStore.languageMenuChoice,
          selectedGroupId: loadedStore.languageMenuChoice.groupId,
          selectedLanguageId: loadedStore.languageMenuChoice.languageId,
          isDefaultSelection: false,
          isMenuSelection: true,
        }
      : defaultState.languageDirectory,
    workspaces: {
      ...defaultState.workspaces,
      playground: {
        ...defaultState.workspaces.playground,
        isFolderModeEnabled: loadedStore.playgroundIsFolderModeEnabled
          ? loadedStore.playgroundIsFolderModeEnabled
          : defaultState.workspaces.playground.isFolderModeEnabled,
        activeEditorTabIndex: loadedStore.playgroundActiveEditorTabIndex
          ? loadedStore.playgroundActiveEditorTabIndex.value
          : defaultState.workspaces.playground.activeEditorTabIndex,
        editorTabs: loadedStore.playgroundEditorTabs
          ? loadedStore.playgroundEditorTabs
          : defaultState.workspaces.playground.editorTabs,
      },
    },
  };
}
