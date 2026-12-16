import type { ITabService } from '@sourceacademy/common-tabs';
import { useCallback, useSyncExternalStore } from 'react';

import { getAutocompleteEvaluatorPath } from './autocompleteModeStore';

/** A type warning of an evaluator's type check: advice about a program that still runs. */
export type TypeWarning = {
  readonly message: string;
  /** Lines count from 1, columns from 0. */
  readonly line: number;
  readonly column: number;
  readonly endLine: number;
  readonly endColumn: number;
  readonly rule?: string;
};

/** The warnings of the latest program that the evaluator checked, and the text of that program. */
export type TypeWarnings = {
  readonly source: string;
  readonly warnings: readonly TypeWarning[];
};

type Entry = { readonly published: TypeWarnings; readonly owner: symbol };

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
 * Publishes the warnings of one concrete evaluator instance, as the editor commands are (see
 * `createEditorCommandsPublisher`): an older instance, torn down while a newer one is prepared,
 * must not clear or overwrite what the newer one has published.
 */
export function createTypeWarningsPublisher(tabService: ITabService) {
  const evaluatorPath = getAutocompleteEvaluatorPath(tabService);
  if (!evaluatorPath) {
    throw new Error('Type warnings tab service is not associated with an evaluator');
  }
  const owner = Symbol(evaluatorPath);
  currentOwners.set(evaluatorPath, owner);
  return {
    publish(published: TypeWarnings): void {
      if (currentOwners.get(evaluatorPath) !== owner) {
        return;
      }
      entries.set(evaluatorPath, { published, owner });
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

/** The warnings that the evaluator at `evaluatorPath` has published, if it has published any. */
export function useTypeWarnings(evaluatorPath: string | undefined): TypeWarnings | undefined {
  const subscribeToPath = useCallback(
    (listener: () => void) => subscribe(evaluatorPath, listener),
    [evaluatorPath],
  );
  const getSnapshot = useCallback(
    () => (evaluatorPath ? entries.get(evaluatorPath)?.published : undefined),
    [evaluatorPath],
  );
  return useSyncExternalStore(subscribeToPath, getSnapshot, getSnapshot);
}
