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

// `open` is the entry that may still grow, if there is one.
function addLines(output: Output, open: InterpreterOutput | undefined, lines: string[]): Output {
  return open?.type === 'running'
    ? [...output.slice(0, -1), { type: 'running', consoleLogs: open.consoleLogs.concat(lines) }]
    : [...output, { type: 'running', consoleLogs: [...lines] }];
}

/** A result or an error closes the entry that is collecting printed lines, if there is one. */
function addResult(
  output: Output,
  open: InterpreterOutput | undefined,
  value: unknown,
  workspace: TokenCount,
): Output {
  const result = { type: 'result' as const, value: formatValue(value) };
  if (open?.type !== 'running') {
    return [...output, { ...result, consoleLogs: [] }];
  }
  const notifications: NotificationOutput[] = workspace.hasTokenCounter
    ? [{ type: 'notification', consoleLog: `This program has ${workspace.tokenCount} tokens.` }]
    : [];
  return [...output.slice(0, -1), ...notifications, { ...result, consoleLogs: open.consoleLogs }];
}

function addErrors(
  output: Output,
  open: InterpreterOutput | undefined,
  errors: InterpreterError[],
): Output {
  return open?.type === 'running'
    ? [...output.slice(0, -1), { type: 'errors', errors, consoleLogs: open.consoleLogs }]
    : [...output, { type: 'errors', errors, consoleLogs: [] }];
}

/**
 * What the programs of each workspace have shown. It is written by dispatching the Redux actions
 * for output, and is kept outside the Redux state.
 */
export class OutputStore {
  private outputs: Partial<Record<WorkspaceLocation, Output>> = {};
  private sectionStarts: Partial<Record<WorkspaceLocation, number>> = {};
  private readonly listeners = new Set<() => void>();

  /** The same array until the output of the workspace changes. */
  get = (location: WorkspaceLocation): Output => this.outputs[location] ?? NO_OUTPUT;

  /** The entries added since the last section was started. */
  getSection = (location: WorkspaceLocation): Output =>
    this.get(location).slice(this.sectionStarts[location] ?? 0);

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  apply(action: Action, workspaces: OverallState['workspaces']): void {
    if (InterpreterActions.handleConsoleLog.match(action)) {
      const { workspaceLocation, logString } = action.payload;
      const output = this.get(workspaceLocation);
      const open = this.getSection(workspaceLocation).at(-1);
      this.set(workspaceLocation, addLines(output, open, logString));
    } else if (
      InterpreterActions.appendInterpreterResult.match(action) ||
      InterpreterActions.evalInterpreterSuccess.match(action)
    ) {
      const { workspaceLocation, value } = action.payload;
      const output = this.get(workspaceLocation);
      const open = this.getSection(workspaceLocation).at(-1);
      this.set(workspaceLocation, addResult(output, open, value, workspaces[workspaceLocation]));
    } else if (
      InterpreterActions.appendInterpreterError.match(action) ||
      InterpreterActions.evalInterpreterError.match(action)
    ) {
      const { workspaceLocation, errors } = action.payload;
      const output = this.get(workspaceLocation);
      const open = this.getSection(workspaceLocation).at(-1);
      this.set(workspaceLocation, addErrors(output, open, errors));
    } else if (WorkspaceActions.sendReplInputToOutput.match(action)) {
      const { workspaceLocation } = action.payload;
      this.set(workspaceLocation, [...this.get(workspaceLocation), action.payload as CodeOutput]);
    } else if (WorkspaceActions.startReplOutputSection.match(action)) {
      const { workspaceLocation } = action.payload;
      this.sectionStarts[workspaceLocation] = this.get(workspaceLocation).length;
    } else if (WorkspaceActions.clearReplOutputSection.match(action)) {
      const { workspaceLocation } = action.payload;
      const start = this.sectionStarts[workspaceLocation] ?? 0;
      this.set(workspaceLocation, this.get(workspaceLocation).slice(0, start));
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
    // A section cannot start beyond the end, which clearing would otherwise leave it at.
    this.sectionStarts[location] = Math.min(this.sectionStarts[location] ?? 0, output.length);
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
