/** The evaluator pool as the sagas use it: what it needs from the store is read here. */
import type { IConduit } from '@sourceacademy/conductor/conduit';
import { PluginType } from '@sourceacademy/language-directory';
import type { SagaIterator } from 'redux-saga';
import { call, select } from 'redux-saga/effects';
import { selectDirectoryModulesUrl } from 'src/features/directory/flagDirectoryModulesUrl';
import { selectDirectoryPluginUrl } from 'src/features/directory/flagDirectoryPluginUrl';

import type { BrowserHostPlugin } from '../../../features/conductor/BrowserHostPlugin';
import {
  type EvaluatorPool,
  poolFor,
  toSessionWorker,
} from '../../../features/execution/EvaluatorPool';
import type { PreparedWorker } from '../../../features/execution/preparedWorker';
import type { OverallState } from '../../application/ApplicationTypes';
import { store } from '../../application/store';
import sideContentManager from '../../sideContent/SideContentManager';
import type { SideContentLocation } from '../../sideContent/SideContentTypes';

type GetPreparedConductorOptions = {
  files?: Record<string, string>;
  consume?: boolean;
  workspaceLocation?: SideContentLocation;
};

function resolvePluginUrl(pluginId: string): string | undefined {
  const url = store.getState().pluginDirectory.pluginMap?.[pluginId]?.resolutions?.[PluginType.WEB];
  // Against the plugin directory's own URL, not the page's: import() would resolve a relative path
  // against the importing module.
  return url ? new URL(url, selectDirectoryPluginUrl(store.getState())).href : undefined;
}

function* currentPoolSaga(): SagaIterator<EvaluatorPool> {
  const languageId: string =
    (yield select((state: OverallState) => state.languageDirectory.selectedLanguageId)) ?? '';
  return poolFor(languageId, resolvePluginUrl);
}

export function* preloadConductorEvaluatorSaga(
  path?: string,
  options?: { forceFresh?: boolean },
): SagaIterator {
  if (!path) {
    return;
  }
  const pool: EvaluatorPool = yield call(currentPoolSaga);
  const moduleDirectory: string = yield select(selectDirectoryModulesUrl);
  yield call([pool, pool.preload], path, { ...options, moduleDirectory });
}

/**
 * Returns a worker for the selected evaluator that has run nothing, for a Run (`consume: true`,
 * which claims it) or an autocomplete request.
 */
export function* getPreparedConductorSaga(options?: GetPreparedConductorOptions): SagaIterator<{
  hostPlugin: BrowserHostPlugin;
  conduit: IConduit;
  /** To call once a consumed conductor's REPL session is over, so that it can be released. */
  endUse: () => void;
}> {
  const pool: EvaluatorPool = yield call(currentPoolSaga);
  const path = pool.selectedPath;
  if (!path) {
    throw Error('no evaluator path selected');
  }
  if (options?.workspaceLocation) {
    sideContentManager.setWorkspaceLocation(options.workspaceLocation);
  }

  const moduleDirectory: string = yield select(selectDirectoryModulesUrl);
  const worker: PreparedWorker = yield call([pool, pool.obtain], path, {
    forceFresh: true,
    moduleDirectory,
  });

  if (options?.files) {
    worker.setFiles(options.files);
  }
  // Claimed here and not inside the pool's promise, so that a cancelled Run claims nothing.
  if (options?.consume) {
    pool.claim(worker);
  }
  return toSessionWorker(worker);
}
