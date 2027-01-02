import { select, type SelectEffect } from 'redux-saga/effects';

import type { OverallState } from '../application/ApplicationTypes';
import { reportUnexpectedError } from '../utils/reportUnexpectedError';
import type { WorkspaceLocation, WorkspaceManagerState } from '../workspace/WorkspaceTypes';

export function wrapSaga<T extends (...args: any[]) => Generator>(saga: T) {
  return function* (...args: Parameters<T>) {
    try {
      return yield* saga(...args);
    } catch (error) {
      reportUnexpectedError(error);
    }
  };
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
