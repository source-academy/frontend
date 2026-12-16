import {
  analysisCommands,
  type EditorCommandDescriptor,
  toBindKey,
} from '@sourceacademy/common-editor-commands';
import { require as acequire } from 'ace-builds/src-noconflict/ace';
import { useMemo } from 'react';

import { type AnalysisProvider, useAnalysisProvider } from '../../features/conductor/analysisStore';
import {
  type EditorCommandsProvider,
  useEditorCommandsProvider,
} from '../../features/conductor/editorCommandsStore';
import { keyBindings as coreKeyBindings } from './EditorHotkeys';
import { useActiveEvaluatorPath } from './useActiveAceMode';

/** Whether the editor takes the Mac's keys (Command) rather than Windows and Linux's (Ctrl). */
export const useIsMac = (): boolean => Boolean(acequire('ace/lib/useragent').isMac);

/** Whether the evaluator declares commands (as opposed to answering the analysis requests). */
export function isDeclared(
  source: EditorCommandsProvider | AnalysisProvider,
): source is EditorCommandsProvider {
  return 'run' in source;
}

/**
 * What the selected evaluator offers the editor: the commands that it declares or, failing that,
 * its analysis, which has the three commands of the analysis requests (see
 * `createAnalysisCommandsProvider`). `undefined` source and no commands for an evaluator that
 * offers nothing.
 */
export function useLanguageEditorCommands(): {
  source: EditorCommandsProvider | AnalysisProvider | undefined;
  commands: readonly EditorCommandDescriptor[];
} {
  const evaluatorPath = useActiveEvaluatorPath();
  const declared = useEditorCommandsProvider(evaluatorPath);
  const analysis = useAnalysisProvider(evaluatorPath);
  const source = declared ?? analysis;
  const commands = useMemo(
    () => (declared ? declared.commands : analysis ? analysisCommands(analysis.capabilities) : []),
    [declared, analysis],
  );
  return { source, commands };
}

/** The keys that the editor's own commands use, which a language's commands may not take. */
const coreKeys = {
  win: new Set(Object.values(coreKeyBindings).map(binding => binding.win.toLowerCase())),
  mac: new Set(Object.values(coreKeyBindings).map(binding => binding.mac.toLowerCase())),
};

export type BindableKeys = { win: string[]; mac: string[] };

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

export type ShortcutRow = {
  id: string;
  title: string;
  description: string;
  keys: BindableKeys;
};

const coreRows: Record<'evaluate' | 'share', Omit<ShortcutRow, 'keys'>> = {
  evaluate: { id: 'evaluate', title: 'Run', description: 'Run the program, like the Run button.' },
  share: {
    id: 'share',
    title: 'Share',
    description: 'Open the Share popover and generate the link.',
  },
};

/**
 * The editor's keyboard shortcuts, for the list that the learner can open: those of the editor
 * itself, which do not depend on a language, and those of the selected evaluator's language, as
 * they are bound (a key that a command of the editor uses is not shown for a language's command).
 */
export function useShortcutRows(withShare: boolean): {
  core: ShortcutRow[];
  language: ShortcutRow[];
} {
  const { commands } = useLanguageEditorCommands();
  return useMemo(() => {
    const core = [coreRows.evaluate, ...(withShare ? [coreRows.share] : [])].map(row => ({
      ...row,
      keys: {
        win: [coreKeyBindings[row.id as 'evaluate' | 'share'].win],
        mac: [coreKeyBindings[row.id as 'evaluate' | 'share'].mac],
      },
    }));
    const language = commands
      .map(({ id, title, description, ...command }) => ({
        id,
        title,
        description,
        keys: bindableKeys({ id, title, description, ...command }),
      }))
      .filter(row => row.keys.win.length > 0);
    return { core, language };
  }, [commands, withShare]);
}
