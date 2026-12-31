import { WEB_PLUGIN_ID } from '@sourceacademy/common-autocomplete';
import { WEB_PLUGIN_ID as EDITOR_COMMANDS_WEB_PLUGIN_ID } from '@sourceacademy/common-editor-commands';
import type { IConduit } from '@sourceacademy/conductor/conduit';
import type { ModuleLoaderWebPlugin } from '@sourceacademy/web-module-loader';

import { associateAutocompleteEvaluator } from '../conductor/autocompleteModeStore';
import type AutoCompletePlugin from '../conductor/AutocompletePlugin';
import type { BrowserHostPlugin } from '../conductor/BrowserHostPlugin';
import { isConnectionFailure, reportConnectionFailure } from '../conductor/connectionFailure';
import { createConductor } from '../conductor/createConductor';
import { DeferredConductorTabService } from '../conductor/deferredConductorTabService';
import type EditorCommandsPlugin from '../conductor/EditorCommandsPlugin';
import type TypeWarningsPlugin from '../conductor/TypeWarningsPlugin';
import { loadPlugin, type PluginUrlResolver } from './loadPlugin';

/** A worker running one evaluator, with what the host holds for it. */
export type PreparedWorker = {
  path: string;
  evaluatorUrl: string;
  hostPlugin: BrowserHostPlugin;
  conduit: IConduit;
  tabService: DeferredConductorTabService;
  moduleLoaderPlugin: ModuleLoaderWebPlugin;
  typeWarningsPlugins: TypeWarningsPlugin[];
  setFiles: (files: Record<string, string>) => void;
  // Allocation transfers the live conduit to a REPL session. It may keep executing chunks,
  // but must never be allocated again, nor released while the session lasts. Tabs can outlive the session,
  // so an ended one is kept until nothing of it is shown.
  lifecycle: 'prepared' | 'allocated' | 'ended' | 'released';
};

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
 */
function release(worker: PreparedWorker): void {
  if (worker.lifecycle === 'released') {
    return;
  }
  // lookupPlugin throws (rather than returning null) when the plugin was never registered on this
  // conduit, e.g. if it was cleaned up before the runner ever requested the autocomplete plugin.
  let autocompletePlugin: AutoCompletePlugin | null = null;
  try {
    autocompletePlugin = worker.conduit.lookupPlugin(WEB_PLUGIN_ID) as AutoCompletePlugin;
  } catch {
    // not registered on this conduit; nothing to dispose
  }
  autocompletePlugin?.dispose();
  try {
    (worker.conduit.lookupPlugin(EDITOR_COMMANDS_WEB_PLUGIN_ID) as EditorCommandsPlugin).dispose();
  } catch {
    // the evaluator never loaded the editor commands plugin
  }
  // Not through lookupPlugin, which throws once the REPL session has terminated the conduit.
  worker.typeWarningsPlugins.forEach(plugin => plugin.dispose());
  worker.typeWarningsPlugins.length = 0;
  try {
    worker.conduit.terminate();
  } catch {
    // already terminated by the end of its REPL session - the ordinary case, not exceptional
  }
  URL.revokeObjectURL(worker.evaluatorUrl);
  worker.lifecycle = 'released';
}

/**
 * Tears `worker` down completely: unregisters its tabs first, synchronously and unconditionally, then releases the
 * rest, so that nothing that goes wrong there can leave the tabs behind.
 */
export function discard(worker: PreparedWorker): void {
  worker.tabService.unregisterAll();
  release(worker);
}

/** Starts a worker for the evaluator at `path` and waits until it and the host can talk. */
export async function prepareWorker(
  path: string,
  resolvePluginUrl: PluginUrlResolver,
): Promise<PreparedWorker> {
  const evaluatorUrl = await fetchEvaluatorObjectUrl(path);

  let currentFiles: Record<string, string> = {};
  const tabService = new DeferredConductorTabService(path);
  const typeWarningsPlugins: TypeWarningsPlugin[] = [];
  // Before any plugin loads: the built-in plugins that publish per evaluator (autocomplete, editor
  // commands) find their evaluator through it, and either may be the first that the runner asks for.
  associateAutocompleteEvaluator(tabService, path);
  const { hostPlugin, conduit, moduleLoaderPlugin } = createConductor(
    evaluatorUrl,
    async (fileName: string) => currentFiles[fileName],
    (pluginId: string) =>
      loadPlugin(pluginId, {
        hostPlugin,
        tabService,
        moduleLoaderPlugin,
        resolvePluginUrl,
        typeWarningsPlugins,
      }),
  );

  const worker: PreparedWorker = {
    path,
    evaluatorUrl,
    hostPlugin,
    conduit,
    tabService,
    moduleLoaderPlugin,
    typeWarningsPlugins,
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
    discard(worker);
    if (isConnectionFailure(error)) {
      reportConnectionFailure(error);
    }
    throw error;
  }
  // The conduit has ended itself; what is left is to release what it held and to say so.
  conduit.onConnectionError(error => {
    reportConnectionFailure(error);
    discard(worker);
  });
  return worker;
}
