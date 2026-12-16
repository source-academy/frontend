import type {
  EditorCommandDescriptor,
  EditorCommandEffect,
  EditorPosition,
  EditorRange,
} from '@sourceacademy/common-editor-commands';
import type { ITabService } from '@sourceacademy/common-tabs';
import { useCallback, useSyncExternalStore } from 'react';

import { getAutocompleteEvaluatorPath } from './autocompleteModeStore';

/**
 * The editor commands that an evaluator offers (see `common-editor-commands`), and a way to run
 * them. Published once the evaluator has said which it offers; until then, and for an evaluator
 * that never does, there is none.
 */
export type EditorCommandsProvider = {
  readonly commands: readonly EditorCommandDescriptor[];
  run(
    commandId: string,
    code: string,
    cursor: EditorPosition,
    selection: EditorRange | null,
  ): Promise<EditorCommandEffect[]>;
  /**
   * Whether running the command with the cursor at `position` can open a page. A command that
   * declares `opensPage` may, unless this says otherwise: it lets a provider that knows more
   * (whether the name under the cursor has a page, say) spare the learner an empty tab.
   */
  mayOpenPage?(commandId: string, position: EditorPosition): boolean;
};

type Entry = { readonly provider: EditorCommandsProvider; readonly owner: symbol };

const entries = new Map<string, Entry>();
const currentOwners = new Map<string, symbol>();
const listeners = new Map<string, Set<() => void>>();

function emit(evaluatorPath: string): void {
  for (const listener of listeners.get(evaluatorPath) ?? []) {
    listener();
  }
}

function subscribe(evaluatorPath: string | undefined, listener: () => void): () => void {
  if (!evaluatorPath) {
    return () => {};
  }
  const pathListeners = listeners.get(evaluatorPath) ?? new Set<() => void>();
  pathListeners.add(listener);
  listeners.set(evaluatorPath, pathListeners);
  return () => {
    pathListeners.delete(listener);
    if (pathListeners.size === 0) {
      listeners.delete(evaluatorPath);
    }
  };
}

/**
 * Publishes the commands of one concrete evaluator instance, as the analysis is (see
 * `createAnalysisPublisher`): an older instance, whose evaluator is being torn down while a newer
 * one is prepared, must not clear or overwrite what the newer one has published.
 */
export function createEditorCommandsPublisher(tabService: ITabService) {
  const evaluatorPath = getAutocompleteEvaluatorPath(tabService);
  if (!evaluatorPath) {
    throw new Error('Editor commands tab service is not associated with an evaluator');
  }
  const owner = Symbol(evaluatorPath);
  currentOwners.set(evaluatorPath, owner);
  return {
    publish(provider: EditorCommandsProvider): void {
      if (currentOwners.get(evaluatorPath) !== owner) {
        return;
      }
      entries.set(evaluatorPath, { provider, owner });
      emit(evaluatorPath);
    },
    dispose(): void {
      if (currentOwners.get(evaluatorPath) === owner) {
        currentOwners.delete(evaluatorPath);
      }
      if (entries.get(evaluatorPath)?.owner !== owner) {
        return;
      }
      entries.delete(evaluatorPath);
      emit(evaluatorPath);
    },
  };
}

/** The commands that the evaluator at `evaluatorPath` offers, if it has said that it offers any. */
export function useEditorCommandsProvider(
  evaluatorPath: string | undefined,
): EditorCommandsProvider | undefined {
  const subscribeToPath = useCallback(
    (listener: () => void) => subscribe(evaluatorPath, listener),
    [evaluatorPath],
  );
  const getSnapshot = useCallback(
    () => (evaluatorPath ? entries.get(evaluatorPath)?.provider : undefined),
    [evaluatorPath],
  );
  return useSyncExternalStore(subscribeToPath, getSnapshot, getSnapshot);
}
