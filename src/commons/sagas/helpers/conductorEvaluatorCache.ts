import { WEB_PLUGIN_ID } from '@sourceacademy/common-autocomplete';
import { WEB_PLUGIN_ID as EDITOR_COMMANDS_WEB_PLUGIN_ID } from '@sourceacademy/common-editor-commands';
import type { ConductorConnectionError } from '@sourceacademy/conductor/common';
import type { IConduit } from '@sourceacademy/conductor/conduit';
import { PluginType } from '@sourceacademy/language-directory';
import { ModuleLoaderWebPlugin } from '@sourceacademy/web-module-loader';
import type { SagaIterator } from 'redux-saga';
import { call, select } from 'redux-saga/effects';
import { selectDirectoryModulesUrl } from 'src/features/directory/flagDirectoryModulesUrl';
import { selectDirectoryPluginUrl } from 'src/features/directory/flagDirectoryPluginUrl';

import { associateAutocompleteEvaluator } from '../../../features/conductor/autocompleteModeStore';
import type AutoCompletePlugin from '../../../features/conductor/AutocompletePlugin';
import type { BrowserHostPlugin } from '../../../features/conductor/BrowserHostPlugin';
import {
  clearConnectionFailureReport,
  isConnectionFailure,
  isLasting,
  reportConnectionFailure,
} from '../../../features/conductor/connectionFailure';
import { createConductor } from '../../../features/conductor/createConductor';
import { DeferredConductorTabService } from '../../../features/conductor/deferredConductorTabService';
import type EditorCommandsPlugin from '../../../features/conductor/EditorCommandsPlugin';
import { importAndRegisterWebPlugin } from '../../../features/conductor/importExternalWebPlugin';
import { registry } from '../../../features/conductor/Registry';
import TypeWarningsPlugin from '../../../features/conductor/TypeWarningsPlugin';
import type { OverallState } from '../../application/ApplicationTypes';
import { store } from '../../application/store';
import sideContentManager from '../../sideContent/SideContentManager';
import type { SideContentLocation } from '../../sideContent/SideContentTypes';

const WEB_PLUGIN_DIRECTORY_RETRY_LIMIT = 50;
const WEB_PLUGIN_DIRECTORY_POLL_INTERVAL_MS = 100;

type PreparedConductor = {
  path: string;
  evaluatorUrl: string;
  hostPlugin: BrowserHostPlugin;
  conduit: IConduit;
  tabService: DeferredConductorTabService;
  moduleLoaderPlugin: ModuleLoaderWebPlugin;
  /** The type warnings plugins that this conductor's runner asked for, to dispose of on release. */
  typeWarningsPlugins: TypeWarningsPlugin[];
  setFiles: (files: Record<string, string>) => void;
  // Allocation transfers the live conduit to a REPL session. It may keep executing chunks,
  // but must never be allocated again, nor released while the session lasts. Tabs can outlive the session,
  // so an ended one is kept until nothing of it is shown.
  lifecycle: 'prepared' | 'allocated' | 'ended' | 'released';
};

type GetPreparedConductorOptions = {
  files?: Record<string, string>;
  consume?: boolean;
  workspaceLocation?: SideContentLocation;
};

/**
 * Every conductor ever created for one `selectedLanguageId` ("sublanguage": Python §1, §2, §3 etc are each their own
 * top-level language-directory entry, distinct from the evaluators within them). Switching evaluators within a
 * language (Py2JS <-> PVML <-> the Stepper's own hidden evaluator <-> ...) discards nothing: every conductor created
 * this session coexists until the session ends. A session ends, and everything in it is torn down, tabs included,
 * only when `selectedLanguageId` changes. Tabs are scoped to the sublanguage, not to whichever conductor was active
 * most recently.
 */
type ConductorSession = {
  readonly languageId: string;
  readonly conductors: PreparedConductor[];
  readonly loading: Map<string, Promise<PreparedConductor>>;
  /** Evaluators whose connection failed for a reason that only a reload can change. */
  readonly failures: Map<string, ConductorConnectionError>;
  activeConductor: PreparedConductor | null;
  currentEvaluatorPath: string | null;
};

let currentSession: ConductorSession | null = null;

function* ensureConductorSessionSaga(): SagaIterator<ConductorSession> {
  const languageId: string =
    (yield select((state: OverallState) => state.languageDirectory.selectedLanguageId)) ?? '';
  if (currentSession?.languageId === languageId) {
    return currentSession;
  }
  const previous = currentSession;
  clearConnectionFailureReport();
  currentSession = {
    languageId,
    conductors: [],
    loading: new Map(),
    failures: new Map(),
    activeConductor: null,
    currentEvaluatorPath: null,
  };
  // Swapped in before tearing the old one down, so anything from the old session that resolves
  // late (see ensurePreparedConductorSaga's promise .then()) sees the mismatch immediately instead
  // of racing to adopt itself into the new one.
  if (previous) {
    endConductorSession(previous);
  }
  return currentSession;
}

function endConductorSession(session: ConductorSession): void {
  session.activeConductor = null;
  session.loading.clear();
  for (const conductor of session.conductors.splice(0)) {
    terminatePreparedConductor(conductor);
  }
}

/**
 * Makes `prepared` the sole conductor surfacing tabs in the UI for `session`, deactivating whichever one held that
 * role. The previous conductor is never terminated here: it stays alive, tabs still visible
 * (`DeferredConductorTabService.deactivate` never hides them), until the whole session ends. Guards against `session`
 * having been superseded (see `ensureConductorSessionSaga`), so a stale reference cannot resurrect a dead session's
 * bookkeeping.
 */
function activateConductor(session: ConductorSession, prepared: PreparedConductor): void {
  if (currentSession !== session) {
    return;
  }
  if (session.activeConductor !== prepared) {
    session.activeConductor?.tabService.deactivate();
    session.activeConductor = prepared;
  }
  prepared.tabService.activate();
}

async function fetchEvaluatorObjectUrl(path: string): Promise<string> {
  const evaluatorResponse = await fetch(path);
  if (!evaluatorResponse.ok) {
    throw Error("can't get evaluator");
  }

  const evaluatorBlob = await evaluatorResponse.blob();
  return URL.createObjectURL(evaluatorBlob);
}

/**
 * Releases the worker, blob URL, and the autocomplete and editor commands plugins exactly once. A REPL session may
 * already have terminated the conduit; that does not prevent releasing the other resources.
 * Tab ownership is handled separately by terminatePreparedConductor.
 */
function releasePreparedConductor(conductor: PreparedConductor): void {
  if (conductor.lifecycle === 'released') {
    return;
  }
  // lookupPlugin throws (rather than returning null) when the plugin was never registered on this
  // conductor instance, e.g. if it was cleaned up before the runner ever requested the autocomplete
  // plugin.
  let autocompletePlugin: AutoCompletePlugin | null = null;
  try {
    autocompletePlugin = conductor.conduit.lookupPlugin(WEB_PLUGIN_ID) as AutoCompletePlugin;
  } catch {
    // not registered on this conductor instance; nothing to dispose
  }
  autocompletePlugin?.dispose();
  try {
    (
      conductor.conduit.lookupPlugin(EDITOR_COMMANDS_WEB_PLUGIN_ID) as EditorCommandsPlugin
    ).dispose();
  } catch {
    // the evaluator never loaded the editor commands plugin
  }
  // Not through lookupPlugin, which throws once the REPL session has terminated the conduit.
  conductor.typeWarningsPlugins.forEach(plugin => plugin.dispose());
  conductor.typeWarningsPlugins.length = 0;
  try {
    conductor.conduit.terminate();
  } catch {
    // already terminated by evalCode.ts's REPL-session teardown - the ordinary case, not exceptional
  }
  URL.revokeObjectURL(conductor.evaluatorUrl);
  conductor.lifecycle = 'released';
}

/**
 * Tears `conductor` down completely: unregisters its tabs first, synchronously and unconditionally, then releases its
 * Worker and blob. Tabs go first because evalCode.ts also terminates conduits when REPL sessions end, so
 * `conduit.terminate()` can throw for a conductor that was Run, and a throw before `tabService.unregisterAll()` would
 * leak its tabs and conduit for the rest of the session. Both steps are synchronous, so a throw from the conduit half
 * cannot prevent the tabs half from running.
 */
function terminatePreparedConductor(conductor: PreparedConductor): void {
  conductor.tabService.unregisterAll();
  releasePreparedConductor(conductor);
}

/**
 * Resolves a plugin's web-half URL from the plugin directory. The runner may request a plugin
 * before the directory has finished loading, so we poll briefly for it.
 */
async function resolveWebPluginUrl(
  pluginId: string,
  moduleLoaderPlugin: ModuleLoaderWebPlugin,
): Promise<string | undefined> {
  for (let attempt = 0; attempt < WEB_PLUGIN_DIRECTORY_RETRY_LIMIT; attempt++) {
    const url =
      store.getState().pluginDirectory.pluginMap?.[pluginId]?.resolutions?.[PluginType.WEB];
    if (url) {
      // Resolve against the plugin directory's own URL (e.g. "./web/stepper/index.mjs" relative to
      // .../plugins/directory.json), not where this bundle is served from: import() resolves a bare relative string
      // against the importing module's URL, which silently 404s or hits an unrelated same-origin path.
      return new URL(url, selectDirectoryPluginUrl(store.getState())).href;
    }
    const moduleUrl = moduleLoaderPlugin.getModuleTabLocation(pluginId);
    if (moduleUrl) {
      return moduleUrl;
    }
    await new Promise(resolve => setTimeout(resolve, WEB_PLUGIN_DIRECTORY_POLL_INTERVAL_MS));
  }
  return undefined;
}

/**
 * Loads a web plugin requested by the runner. The plugin's web-half URL is resolved generically
 * from the plugin directory (`resolutions[WEB]`); after registering it, any side-content tab it
 * exposes is surfaced to the UI. This is plugin-agnostic — no per-plugin code lives here.
 */
async function loadWebPlugin(
  hostPlugin: BrowserHostPlugin | undefined,
  pluginId: string,
  tabService: DeferredConductorTabService,
  moduleLoaderPlugin: ModuleLoaderWebPlugin,
  typeWarningsPlugins: TypeWarningsPlugin[],
): Promise<void> {
  if (!hostPlugin) {
    return;
  }
  const builtInPlugin = registry.get(pluginId);
  if (builtInPlugin) {
    const plugin = hostPlugin.registerPlugin(builtInPlugin, tabService);
    if (plugin instanceof TypeWarningsPlugin) {
      typeWarningsPlugins.push(plugin);
    }
    return;
  }
  const url = await resolveWebPluginUrl(pluginId, moduleLoaderPlugin);
  if (!url) {
    console.warn(
      `Conductor: no web resolution for plugin "${pluginId}" (is directory.plugin.url set?)`,
    );
    return;
  }
  try {
    // The plugin is constructed with this conductor's ITabService (third constructor arg), so any
    // side-content tab it exposes registers into that service. The tab is buffered there and only
    // surfaced to the UI while this conductor is the active one (see DeferredConductorTabService).
    await importAndRegisterWebPlugin(hostPlugin, url, tabService);
  } catch (error) {
    console.warn(`Conductor: failed to load web plugin "${pluginId}"`, error);
  }
}

async function createPreparedConductor(path: string): Promise<PreparedConductor> {
  const evaluatorUrl = await fetchEvaluatorObjectUrl(path);

  let currentFiles: Record<string, string> = {};
  let hostPluginRef: BrowserHostPlugin | undefined = undefined;
  const tabService = new DeferredConductorTabService(path);
  const typeWarningsPlugins: TypeWarningsPlugin[] = [];
  // Before any plugin loads: the built-in plugins that publish per evaluator (autocomplete, editor
  // commands) find their evaluator through it, and either may be the first that the runner asks for.
  associateAutocompleteEvaluator(tabService, path);
  const { hostPlugin, conduit, moduleLoaderPlugin } = createConductor(
    evaluatorUrl,
    async (fileName: string) => currentFiles[fileName],
    (pluginName: string) =>
      loadWebPlugin(hostPluginRef, pluginName, tabService, moduleLoaderPlugin, typeWarningsPlugins),
  );
  hostPluginRef = hostPlugin;

  const prepared: PreparedConductor = {
    typeWarningsPlugins,
    path,
    evaluatorUrl,
    hostPlugin,
    conduit,
    tabService,
    moduleLoaderPlugin,
    lifecycle: 'prepared',
    setFiles: (files: Record<string, string>) => {
      currentFiles = files;
    },
  };

  // The evaluator and the host agree on a protocol before anything else happens. A failure here is
  // neither the student's program nor a reason to wait for a status that will never come.
  try {
    await conduit.ready;
  } catch (error) {
    terminatePreparedConductor(prepared);
    if (isConnectionFailure(error)) {
      reportConnectionFailure(error);
    }
    throw error;
  }
  // The conduit has ended itself; what is left is to release what it held and to say so.
  conduit.onConnectionError(error => {
    reportConnectionFailure(error);
    terminatePreparedConductor(prepared);
  });
  return prepared;
}

/**
 * Resolves a conductor for `path` within `session`, preferring reuse over building:
 *
 * 1. By default, the conductor already on screen for this path (`session.activeConductor`) is returned as is, even if
 *    a Run consumed it. The caller never touches its conduit then (see `preloadConductorEvaluatorSaga`: tab and
 *    evaluator selection only drives tab display), so reusing it is safe and avoids rebuilding, and blanking, what
 *    the student is looking at.
 * 2. Otherwise, or when `forceFresh` skips step 1 because the caller needs an unallocated conduit (see
 *    `getPreparedConductorSaga`, used for a Run and for autocomplete requests), the newest not-yet-consumed instance
 *    for this path is reused, so that a post-Run warm spare is used by the next Run.
 * 3. Only if neither finds anything is a new conductor built.
 */
function* ensurePreparedConductorSaga(
  session: ConductorSession,
  path: string,
  options?: { forceFresh?: boolean },
): SagaIterator<PreparedConductor> {
  const failure = session.failures.get(path);
  if (failure) {
    throw failure;
  }
  const active = session.activeConductor;
  if (!options?.forceFresh && active?.path === path && active.lifecycle !== 'released') {
    return active;
  }
  for (let i = session.conductors.length - 1; i >= 0; i--) {
    const candidate = session.conductors[i];
    if (candidate.path === path && candidate.lifecycle === 'prepared') {
      return candidate;
    }
  }

  const inFlight = session.loading.get(path);
  if (inFlight) {
    return yield call(() => inFlight);
  }

  const moduleDirectory = yield select(selectDirectoryModulesUrl);
  const promise: Promise<PreparedConductor> = createPreparedConductor(path)
    .then(prepared => {
      if (currentSession !== session) {
        // Session ended (language switched) while this was mid-boot - discard rather than adopt it
        // into a session that's already gone.
        terminatePreparedConductor(prepared);
        throw new Error(`conductor session ended while preparing "${path}"`);
      }
      session.conductors.push(prepared);
      // Use this conductor's own instance, not the class's shared static `.instance` - by the time
      // this resolves, a *different* conductor being prepared concurrently elsewhere may already
      // have overwritten it.
      void prepared.moduleLoaderPlugin.onModuleDirectoryURLChange(moduleDirectory);
      return prepared;
    })
    .catch(error => {
      if (currentSession === session && isConnectionFailure(error) && isLasting(error)) {
        session.failures.set(path, error);
      }
      throw error;
    })
    .finally(() => {
      if (session.loading.get(path) === promise) {
        session.loading.delete(path);
      }
    });
  session.loading.set(path, promise);
  return yield call(() => promise);
}

export function* preloadConductorEvaluatorSaga(
  path?: string,
  options?: { forceFresh?: boolean },
): SagaIterator {
  if (!path) {
    return;
  }

  const session: ConductorSession = yield call(ensureConductorSessionSaga);
  // Whether *activation* is still needed for `path`, i.e. it is not already the one whose tabs are surfaced. Checked
  // against activeConductor (what got activated), not currentEvaluatorPath (what was last requested, set
  // unconditionally just below): if a preload fails here (e.g. a transient fetch error), currentEvaluatorPath would
  // already point at `path`, every retry for that path would see "no change" and skip activateConductor, and the tab
  // would show its loading placeholder for good, since only a Run for a different path (which never consults this
  // flag; see getPreparedConductorSaga) would surface it.
  const needsActivation = session.activeConductor?.path !== path;
  session.currentEvaluatorPath = path;

  let prepared: PreparedConductor;
  try {
    prepared = yield call(ensurePreparedConductorSaga, session, path, options);
  } catch (error) {
    // Best-effort preload: if the session has moved on (a later language switch made this one moot; see
    // ensurePreparedConductorSaga's session check), there is nothing to activate or report. A real failure while this
    // session is still current propagates; callers like LanguageDirectorySaga already log it.
    if (currentSession !== session) {
      return;
    }
    throw error;
  }

  // Surface the new conductor's tabs (e.g. the Stepper's empty welcome tab on selection) whenever it is not already the
  // active one. A same-evaluator warm-up after a Run leaves the active conductor alone, so its populated tab is not
  // replaced by the idle spare.
  //
  // Also re-check against currentEvaluatorPath (the most recently requested path, set synchronously above before any
  // yield) instead of acting on `needsActivation` alone: two preloads for different paths can run concurrently (a
  // hash-driven default selection racing a quick Stepper-tab click) and need not resolve in request order. Otherwise a
  // stale request resolving after a newer one would call activateConductor and deactivate the newer conductor's
  // tabService; if its web plugin had not registered its tab yet, the registration would land after deactivation and
  // never reach the shared sideContentManager, leaving the tab (e.g. the Stepper) on its loading placeholder forever.
  if (needsActivation && session.currentEvaluatorPath === path) {
    activateConductor(session, prepared);
  }
}

/**
 * Releases conductors of ended sessions that no longer contribute anything to `session`: not the displayed one, and no longer
 * the current owner of any tab they forwarded (a newer same-path instance, e.g. the post-Run warm spare, took over).
 * Without this, running the same evaluator many times in a row would accumulate dead conductors and their unrevoked
 * evaluator blob URLs until the session ends, since `session.conductors` otherwise shrinks only then. A not-yet-
 * consumed conductor is never pruned: it is still a candidate for reuse (see `ensurePreparedConductorSaga`). Nor is
 * one that a REPL session still holds, which may be that of another workspace.
 */
function pruneConsumedConductors(session: ConductorSession): void {
  for (let i = session.conductors.length - 1; i >= 0; i--) {
    const conductor = session.conductors[i];
    if (conductor === session.activeConductor || conductor.lifecycle !== 'ended') {
      continue;
    }
    if (conductor.tabService.hasForwardedTabs()) {
      continue;
    }
    session.conductors.splice(i, 1);
    terminatePreparedConductor(conductor);
  }
}

/**
 * Returns a conductor for the current session's selected evaluator path, for either an actual Run
 * (`consume: true`) or an autocomplete request. Both need an unallocated conduit, so this
 * always resolves via `ensurePreparedConductorSaga`'s `forceFresh` path rather than whatever's
 * currently displayed — see that function's doc comment for why a displayed conductor isn't
 * necessarily available for allocation (it may belong to an earlier REPL session or have ended).
 */
export function* getPreparedConductorSaga(options?: GetPreparedConductorOptions): SagaIterator<{
  hostPlugin: BrowserHostPlugin;
  conduit: IConduit;
  /** To call once a consumed conductor's REPL session is over, so that it can be released. */
  endUse: () => void;
}> {
  const session: ConductorSession = yield call(ensureConductorSessionSaga);
  const path = session.currentEvaluatorPath;
  if (!path) {
    throw Error('no evaluator path selected');
  }
  if (options?.workspaceLocation) {
    sideContentManager.setWorkspaceLocation(options.workspaceLocation);
  }

  const prepared: PreparedConductor = yield call(ensurePreparedConductorSaga, session, path, {
    forceFresh: true,
  });

  if (options?.files) {
    prepared.setFiles(options.files);
  }

  // Consume only when requested (e.g. for program evaluation, not autocomplete requests). Promote
  // this conductor's tabs to the UI so a Run shows the conductor that actually executed.
  const consume = options?.consume ?? false;
  if (consume) {
    prepared.lifecycle = 'allocated';
    activateConductor(session, prepared);
    pruneConsumedConductors(session);
  }

  return {
    hostPlugin: prepared.hostPlugin,
    conduit: prepared.conduit,
    endUse: () => {
      if (prepared.lifecycle === 'allocated') {
        prepared.lifecycle = 'ended';
      }
    },
  };
}
