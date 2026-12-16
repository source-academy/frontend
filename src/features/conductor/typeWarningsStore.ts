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

let runPrepend = '';

/**
 * The text that a run puts before the editor's program (the prepend of an assessment), which is part
 * of what the evaluator checks: an editor holds the checked program only with it.
 */
export function recordRunPrepend(prepend: string): void {
  runPrepend = prepend;
}

export function getRunPrepend(): string {
  return runPrepend;
}

type Entry = { readonly published: TypeWarnings; readonly owner: symbol };

const entries = new Map<string, Entry>();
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
 * Publishes the warnings of one concrete evaluator instance. Any instance may publish: the one that
 * runs the program is not the newest (a spare is prepared after each run, and may load this plugin
 * first). An instance that is torn down clears only what it published itself.
 */
export function createTypeWarningsPublisher(tabService: ITabService) {
  const evaluatorPath = getAutocompleteEvaluatorPath(tabService);
  if (!evaluatorPath) {
    throw new Error('Type warnings tab service is not associated with an evaluator');
  }
  const owner = Symbol(evaluatorPath);
  return {
    publish(published: TypeWarnings): void {
      entries.set(evaluatorPath, { published, owner });
      emit(evaluatorPath);
    },
    dispose(): void {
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
