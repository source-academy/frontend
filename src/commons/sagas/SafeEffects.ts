import type { ActionMatchingPattern } from '@redux-saga/types';
import {
  type ActionPattern,
  type ForkEffect,
  type HelperWorkerParameters,
  select,
  type SelectEffect,
  takeEvery,
} from 'redux-saga/effects';

import type { OverallState } from '../application/ApplicationTypes';
import { reportUnexpectedError } from '../utils/reportUnexpectedError';
import type { WorkspaceLocation, WorkspaceManagerState } from '../workspace/WorkspaceTypes';

function isIterator(obj: any) {
  return obj && typeof obj.next === 'function' && typeof obj.throw === 'function';
}

export function wrapSaga<T extends (...args: any[]) => Generator>(saga: T) {
  return function* (...args: Parameters<T>) {
    try {
      return yield* saga(...args);
    } catch (error) {
      reportUnexpectedError(error);
    }
  };
}

export function safeTakeEvery<P extends ActionPattern, A extends ActionMatchingPattern<P>>(
  pattern: P,
  worker: (action: A) => any,
): ForkEffect<never>;
export function safeTakeEvery<P extends ActionPattern, Fn extends (...args: any[]) => any>(
  pattern: P,
  worker: Fn,
  ...args: HelperWorkerParameters<ActionMatchingPattern<P>, Fn>
): ForkEffect<never> {
  function* wrappedWorker(...args: HelperWorkerParameters<ActionMatchingPattern<P>, Fn>) {
    try {
      const result = worker(...args);
      if (isIterator(result)) {
        yield* result;
      }
    } catch (error) {
      reportUnexpectedError(error);
    }
  }
  return takeEvery<P, typeof wrappedWorker>(pattern, wrappedWorker, ...args);
}

export function selectWorkspace<T extends WorkspaceLocation, U>(
  workspaceLocation: T,
  func: (state: WorkspaceManagerState[T]) => U,
): Generator<SelectEffect, U>;
export function selectWorkspace<T extends WorkspaceLocation>(
  workspaceLocation: T,
): Generator<SelectEffect, WorkspaceManagerState[T]>;
export function* selectWorkspace<T extends WorkspaceLocation, U>(
  workspaceLocation: T,
  f?: (state: WorkspaceManagerState[T]) => U,
) {
  const workspace: WorkspaceManagerState[T] = yield select(
    (state: OverallState) => state.workspaces[workspaceLocation],
  );

  if (f) {
    return f(workspace);
  }
  return workspace;
}
