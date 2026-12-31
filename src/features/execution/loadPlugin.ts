import type { ModuleLoaderWebPlugin } from '@sourceacademy/web-module-loader';

import type { BrowserHostPlugin } from '../conductor/BrowserHostPlugin';
import type { DeferredConductorTabService } from '../conductor/deferredConductorTabService';
import { importAndRegisterWebPlugin } from '../conductor/importExternalWebPlugin';
import { registry } from '../conductor/Registry';
import TypeWarningsPlugin from '../conductor/TypeWarningsPlugin';

const DIRECTORY_RETRY_LIMIT = 50;
const DIRECTORY_POLL_INTERVAL_MS = 100;

/** Where the plugin directory says the web half of a plugin is, if it says (yet). */
export type PluginUrlResolver = (pluginId: string) => string | undefined;

/** The runner may ask for a plugin before the directory has loaded, so this waits for it briefly. */
async function findPluginUrl(
  pluginId: string,
  resolvePluginUrl: PluginUrlResolver,
  moduleLoaderPlugin: ModuleLoaderWebPlugin,
): Promise<string | undefined> {
  for (let attempt = 0; attempt < DIRECTORY_RETRY_LIMIT; attempt++) {
    const url = resolvePluginUrl(pluginId) || moduleLoaderPlugin.getModuleTabLocation(pluginId);
    if (url) {
      return url;
    }
    await new Promise(resolve => setTimeout(resolve, DIRECTORY_POLL_INTERVAL_MS));
  }
  return undefined;
}

type PluginHost = {
  hostPlugin: BrowserHostPlugin;
  tabService: DeferredConductorTabService;
  moduleLoaderPlugin: ModuleLoaderWebPlugin;
  resolvePluginUrl: PluginUrlResolver;
  /** The type warnings plugins that the worker asked for, to dispose of with it. */
  typeWarningsPlugins: TypeWarningsPlugin[];
};

/**
 * Loads a web plugin that a runner asks for: one built into the frontend, or else one from the
 * plugin directory. A side-content tab that it has is registered with the worker's own tab service.
 */
export async function loadPlugin(
  pluginId: string,
  { hostPlugin, tabService, moduleLoaderPlugin, resolvePluginUrl, typeWarningsPlugins }: PluginHost,
): Promise<void> {
  const builtInPlugin = registry.get(pluginId);
  if (builtInPlugin) {
    const plugin = hostPlugin.registerPlugin(builtInPlugin, tabService);
    if (plugin instanceof TypeWarningsPlugin) {
      typeWarningsPlugins.push(plugin);
    }
    return;
  }
  const url = await findPluginUrl(pluginId, resolvePluginUrl, moduleLoaderPlugin);
  if (!url) {
    console.warn(
      `Conductor: no web resolution for plugin "${pluginId}" (is directory.plugin.url set?)`,
    );
    return;
  }
  try {
    await importAndRegisterWebPlugin(hostPlugin, url, tabService);
  } catch (error) {
    console.warn(`Conductor: failed to load web plugin "${pluginId}"`, error);
  }
}
