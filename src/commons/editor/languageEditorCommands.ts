import { type EditorCommandDescriptor, toBindKey } from '@sourceacademy/common-editor-commands';

import {
  type EditorCommandsProvider,
  useEditorCommandsProvider,
} from '../../features/conductor/editorCommandsStore';
import { keyBindings as coreKeyBindings } from './EditorHotkeys';
import { useActiveEvaluatorPath } from './useActiveAceMode';

const noCommands: readonly EditorCommandDescriptor[] = [];

/** What the selected evaluator offers the editor: the commands that it declares, if any. */
export function useLanguageEditorCommands(): {
  provider: EditorCommandsProvider | undefined;
  commands: readonly EditorCommandDescriptor[];
} {
  const provider = useEditorCommandsProvider(useActiveEvaluatorPath());
  return { provider, commands: provider?.commands ?? noCommands };
}

/** The keys that the editor's own commands use, which a language's commands may not take. */
const coreKeys = {
  win: new Set(Object.values(coreKeyBindings).map(binding => binding.win.toLowerCase())),
  mac: new Set(Object.values(coreKeyBindings).map(binding => binding.mac.toLowerCase())),
};

type BindableKeys = { win: string[]; mac: string[] };

/**
 * The keys of a command that the editor may bind: those that no command of the editor's own uses.
 * A language suggests its keys and the editor decides. `onConflict` hears each key that is refused.
 */
export function bindableKeys(
  command: EditorCommandDescriptor,
  onConflict?: (key: string) => void,
): BindableKeys {
  const keys: BindableKeys = { win: [], mac: [] };
  for (const key of command.keys) {
    const bound = toBindKey(key);
    if (coreKeys.win.has(bound.win.toLowerCase()) || coreKeys.mac.has(bound.mac.toLowerCase())) {
      onConflict?.(key);
      continue;
    }
    keys.win.push(bound.win);
    keys.mac.push(bound.mac);
  }
  return keys;
}
