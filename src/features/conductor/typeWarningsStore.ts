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

type Requester = { readonly owner: symbol; readonly request: (source: string) => void };

const entries = new Map<string, Entry>();
// The newest instance that can be asked last: it is the one that is still alive longest.
const requesters = new Map<string, Requester[]>();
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
    /** Lets the editor ask this instance to check a text, without a run. */
    offerChecks(request: (source: string) => void): void {
      requesters.set(evaluatorPath, [
        ...(requesters.get(evaluatorPath) ?? []).filter(r => r.owner !== owner),
        { owner, request },
      ]);
      emit(evaluatorPath);
    },
    dispose(): void {
      const before = requesters.get(evaluatorPath) ?? [];
      const remaining = before.filter(r => r.owner !== owner);
      if (remaining.length > 0) {
        requesters.set(evaluatorPath, remaining);
      } else {
        requesters.delete(evaluatorPath);
      }
      if (remaining.length !== before.length && remaining.length === 0) {
        emit(evaluatorPath);
      }
      if (entries.get(evaluatorPath)?.owner !== owner) {
        return;
      }
      entries.delete(evaluatorPath);
      emit(evaluatorPath);
    },
  };
}

/**
 * Asks the newest evaluator at `evaluatorPath` that offers it to check `source` without running it;
 * the answer is published like the warnings of a run. Returns whether there was one to ask.
 */
export function requestTypeCheck(evaluatorPath: string | undefined, source: string): boolean {
  const requester = evaluatorPath ? requesters.get(evaluatorPath)?.at(-1) : undefined;
  requester?.request(source);
  return requester !== undefined;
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

/** Whether an evaluator at `evaluatorPath` offers to check a text: false while it is still loading. */
export function useTypeChecksOffered(evaluatorPath: string | undefined): boolean {
  const subscribeToPath = useCallback(
    (listener: () => void) => subscribe(evaluatorPath, listener),
    [evaluatorPath],
  );
  const getSnapshot = useCallback(
    () => (evaluatorPath ? (requesters.get(evaluatorPath)?.length ?? 0) > 0 : false),
    [evaluatorPath],
  );
  return useSyncExternalStore(subscribeToPath, getSnapshot, getSnapshot);
}
