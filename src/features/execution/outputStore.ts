import type { Action, Middleware } from '@reduxjs/toolkit';

import { logOut } from '../../commons/application/actions/CommonsActions';
import InterpreterActions from '../../commons/application/actions/InterpreterActions';
import type {
  CodeOutput,
  InterpreterOutput,
  NotificationOutput,
  OverallState,
} from '../../commons/application/ApplicationTypes';
import type { InterpreterError } from '../../commons/errors/InterpreterError';
import { formatValue } from '../../commons/utils/formatValue';
import WorkspaceActions from '../../commons/workspace/WorkspaceActions';
import type { WorkspaceLocation, WorkspaceState } from '../../commons/workspace/WorkspaceTypes';

type Output = readonly InterpreterOutput[];
type TokenCount = Pick<WorkspaceState, 'hasTokenCounter' | 'tokenCount'>;

const NO_OUTPUT: Output = [];

function addLines(output: Output, lines: string[]): Output {
  const last = output.at(-1);
  return last?.type === 'running'
    ? [...output.slice(0, -1), { type: 'running', consoleLogs: last.consoleLogs.concat(lines) }]
    : [...output, { type: 'running', consoleLogs: [...lines] }];
}

/** A result or an error closes the entry that is collecting printed lines, if there is one. */
function addResult(output: Output, value: unknown, workspace: TokenCount): Output {
  const last = output.at(-1);
  const result = { type: 'result' as const, value: formatValue(value) };
  if (last?.type !== 'running') {
    return [...output, { ...result, consoleLogs: [] }];
  }
  const notifications: NotificationOutput[] = workspace.hasTokenCounter
    ? [{ type: 'notification', consoleLog: `This program has ${workspace.tokenCount} tokens.` }]
    : [];
  return [...output.slice(0, -1), ...notifications, { ...result, consoleLogs: last.consoleLogs }];
}

function addErrors(output: Output, errors: InterpreterError[]): Output {
  const last = output.at(-1);
  return last?.type === 'running'
    ? [...output.slice(0, -1), { type: 'errors', errors, consoleLogs: last.consoleLogs }]
    : [...output, { type: 'errors', errors, consoleLogs: [] }];
}

/**
 * What the programs of each workspace have shown. It is written by dispatching the Redux actions
 * for output, and is kept outside the Redux state.
 */
export class OutputStore {
  private outputs: Partial<Record<WorkspaceLocation, Output>> = {};
  private readonly listeners = new Set<() => void>();

  /** The same array until the output of the workspace changes. */
  get = (location: WorkspaceLocation): Output => this.outputs[location] ?? NO_OUTPUT;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  apply(action: Action, workspaces: OverallState['workspaces']): void {
    if (InterpreterActions.handleConsoleLog.match(action)) {
      const { workspaceLocation, logString } = action.payload;
      this.set(workspaceLocation, addLines(this.get(workspaceLocation), logString));
    } else if (
      InterpreterActions.appendInterpreterResult.match(action) ||
      InterpreterActions.evalInterpreterSuccess.match(action)
    ) {
      const { workspaceLocation, value } = action.payload;
      this.set(
        workspaceLocation,
        addResult(this.get(workspaceLocation), value, workspaces[workspaceLocation]),
      );
    } else if (
      InterpreterActions.appendInterpreterError.match(action) ||
      InterpreterActions.evalInterpreterError.match(action)
    ) {
      const { workspaceLocation, errors } = action.payload;
      this.set(workspaceLocation, addErrors(this.get(workspaceLocation), errors));
    } else if (WorkspaceActions.sendReplInputToOutput.match(action)) {
      const { workspaceLocation } = action.payload;
      this.set(workspaceLocation, [...this.get(workspaceLocation), action.payload as CodeOutput]);
    } else if (WorkspaceActions.clearReplOutputLast.match(action)) {
      const { workspaceLocation } = action.payload;
      this.set(workspaceLocation, this.get(workspaceLocation).slice(0, -1));
    } else if (
      WorkspaceActions.clearReplOutput.match(action) ||
      WorkspaceActions.resetWorkspace.match(action)
    ) {
      this.set(action.payload.workspaceLocation, NO_OUTPUT);
    } else if (logOut.match(action)) {
      // The Playground keeps its state after a log out.
      for (const location of Object.keys(this.outputs) as WorkspaceLocation[]) {
        if (location !== 'playground') {
          this.set(location, NO_OUTPUT);
        }
      }
    }
  }

  private set(location: WorkspaceLocation, output: Output): void {
    this.outputs[location] = output;
    this.listeners.forEach(listener => listener());
  }
}

/**
 * Keeps `outputs` up to date. It has to come after the saga middleware, so that a saga that takes
 * an action finds the output already changed by it.
 */
export function outputMiddleware(outputs: OutputStore): Middleware<{}, OverallState> {
  return ({ getState }) =>
    next =>
    action => {
      const result = next(action);
      outputs.apply(action as Action, getState().workspaces);
      return result;
    };
}
