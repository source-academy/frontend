import type { ConductorConnectionError } from '@sourceacademy/conductor/common';
import type { IConduit } from '@sourceacademy/conductor/conduit';
import { RunnerStatus } from '@sourceacademy/conductor/types';
import type { IEvaluatorDefinition } from '@sourceacademy/language-directory/dist/types';
import { channel, eventChannel, type SagaIterator, type Task } from 'redux-saga';
import { call, cancel, cancelled, delay, put, race, select, spawn, take } from 'redux-saga/effects';
import { withoutAddedLines } from 'src/features/conductor/errorPosition';

import type { BrowserHostPlugin } from '../../../../features/conductor/BrowserHostPlugin';
import { isConnectionFailure } from '../../../../features/conductor/connectionFailure';
import LanguageDirectoryActions from '../../../../features/directory/LanguageDirectoryActions';
import { tabBehaviour } from '../../../../features/directory/toolTabs';
import { type OverallState } from '../../../application/ApplicationTypes';
import { getBreakpointLineNumbers } from '../../../editor/breakpoints';
import { ErrorSeverity, ErrorType, type InterpreterError } from '../../../errors/InterpreterError';
import { visitSideContent } from '../../../sideContent/SideContentActions';
import { getTabId } from '../../../sideContent/SideContentHelper';
import sideContentManager from '../../../sideContent/SideContentManager';
import { type SideContentTabId, SideContentType } from '../../../sideContent/SideContentTypes';
import { actions } from '../../../utils/ActionsHelper';
import { closeDialog, showSimplePromptDialog } from '../../../utils/DialogHelper';
import WorkspaceActions from '../../../workspace/WorkspaceActions';
import type { WorkspaceLocation } from '../../../workspace/WorkspaceTypes';
import {
  getPreparedConductorSaga,
  preloadConductorEvaluatorSaga,
} from '../../helpers/conductorEvaluatorCache';
import { getEvaluatorDefinitionSaga } from '../../LanguageDirectorySaga';
import { selectWorkspace } from '../../SafeEffects';

const OUTPUT_DRAIN_TIMEOUT_MS = 5_000;
const OUTPUT_DRAIN_POLL_INTERVAL_MS = 5;
const SESSION_OUTPUT_FLUSH_DELAY_MS = 50;
// Shorter than SESSION_OUTPUT_FLUSH_DELAY_MS, so that held lines are shown before a session's tasks are cancelled.
const OUTPUT_BATCH_INTERVAL_MS = 30;
const OUTPUT_BATCH_MAX_LINES = 10_000;
const EVALUATOR_INITIALIZATION_TIMEOUT_MS = 5_000;

/**
 * `lineOffset` is the number of prepend lines joined onto the entrypoint before it was sent to the evaluator (see
 * evalEditorSaga's Conductor branch, and `preludeLineOffset` in evalCodeConductorSaga, which shifts breakpointLines
 * the other way). Without subtracting it here, an error at the student's line 1 would be reported as `prepend line
 * count + 1`.
 *
 * A Worker's postMessage clones a thrown EvaluatorError by structured clone, which drops its prototype chain (the
 * clone lands on plain `Error.prototype`) but keeps own properties such as `line`/`column`/`rawMessage`, so this
 * checks shape rather than `instanceof EvaluatorError`.
 */
export function toConductorInterpreterError(
  error: unknown,
  lineOffset: number = 0,
): InterpreterError {
  const { line, column = 0, message } = withoutAddedLines(error, lineOffset);
  const position = line === undefined ? { line: 0, column: 0 } : { line, column };
  return {
    type: ErrorType.RUNTIME,
    severity: ErrorSeverity.ERROR,
    location: { start: position, end: position },
    explain: () => message,
    elaborate: () => '',
  };
}

/**
 * Count of sendOutput/sendResult/sendError messages received so far in the current run, incremented by
 * handleStdout/handleResults/handleErrors. handleStatuses compares it with a terminal status's own sentCount (see
 * IStatusMessage) to wait for real delivery instead of a fixed delay.
 */
type ReceivedCount = { count: number };

/**
 * Mutable box with the prepend line offset (see toConductorInterpreterError) to apply to errors from the chunk a
 * session is evaluating. It is a box, not a value fixed in handleErrors at spawn time, because that task outlives
 * every chunk sent to the session: the offset applies to the initial entrypoint chunk (which had prepend joined onto
 * it) and is reset to 0 before any later REPL chunk, which is sent raw.
 */
type LineOffsetRef = { current: number };

/** Reported by handleStatuses (via a session's chunkSettledChan) each time a chunk finishes:
 * `terminal: false` for an ordinary chunk boundary (RunnerStatus.EVAL_READY - the evaluator is
 * alive and waiting for the next chunk), `terminal: true` when the session is actually over
 * (STOPPED/ERROR, or the caller was interrupted while waiting - see waitForChunkSettled). */
type ChunkSettled = { terminal: boolean };

/**
 * Output received but not yet in the store. Adding a line costs time in proportion to the lines already shown, so lines
 * that arrive close together are added in one action. Anything else shown in the REPL must call flushOutput first, or
 * it would appear before output that preceded it.
 */
type PendingOutput = { lines: string[] };

/** Stop and Run interrupt one workspace; the sessions of the others carry on. */
const isInterruptOf = (workspaceLocation: WorkspaceLocation) => (action: any) =>
  action.type === actions.beginInterruptExecution.type &&
  action.payload.workspaceLocation === workspaceLocation;

function* flushOutput(
  pendingOutput: PendingOutput,
  workspaceLocation: WorkspaceLocation,
  receivedCount: ReceivedCount,
): SagaIterator {
  const { lines } = pendingOutput;
  pendingOutput.lines = [];
  // Counted here, not on arrival, so that handleStatuses waits until the lines are in the store.
  receivedCount.count += lines.length;
  // In slices, because the lines are passed as arguments and too many of them overflow the stack.
  for (let i = 0; i < lines.length; i += OUTPUT_BATCH_MAX_LINES) {
    yield put(
      actions.handleConsoleLog(workspaceLocation, ...lines.slice(i, i + OUTPUT_BATCH_MAX_LINES)),
    );
  }
}

function* handleStdout(
  hostPlugin: BrowserHostPlugin,
  workspaceLocation: WorkspaceLocation,
  receivedCount: ReceivedCount,
  pendingOutput: PendingOutput,
): SagaIterator {
  const outputChan = eventChannel<true>(emitter => {
    const onReceiveOutput = (line: string) => {
      if (pendingOutput.lines.push(line) === 1) {
        emitter(true);
      }
    };
    hostPlugin.receiveOutput = onReceiveOutput;
    return () => {
      if (hostPlugin.receiveOutput === onReceiveOutput) {
        delete hostPlugin.receiveOutput;
      }
    };
  });
  try {
    while (true) {
      let { interrupted } = yield race({
        output: take(outputChan),
        interrupted: take(isInterruptOf(workspaceLocation)),
      });
      let cleared;
      if (!interrupted) {
        ({ interrupted, cleared } = yield race({
          elapsed: delay(OUTPUT_BATCH_INTERVAL_MS),
          interrupted: take(isInterruptOf(workspaceLocation)),
          cleared: take(
            (action: any) =>
              action.type === actions.clearReplOutput.type &&
              action.payload.workspaceLocation === workspaceLocation,
          ),
        }));
      }
      if (interrupted) {
        // Stop is a hard Worker.terminate(), not a cooperative signal, so a large output burst (a module's per-sample
        // loop calling print() tens of thousands of times) can already be buffered and about to flood this channel.
        // Once interrupted, stop rendering: draining the queue would make the REPL look as if the program kept running
        // after Stop.
        pendingOutput.lines = [];
        outputChan.close();
        break;
      }
      if (cleared) {
        // Held lines were received before the user cleared the REPL. They still count as delivered.
        receivedCount.count += pendingOutput.lines.length;
        pendingOutput.lines = [];
      } else {
        yield* flushOutput(pendingOutput, workspaceLocation, receivedCount);
      }
    }
  } finally {
    if (yield cancelled()) {
      outputChan.close();
    }
  }
}

/**
 * Listens for the runner requesting standard-input (e.g. Python's `input(...)`), shows a
 * blocking popup asking the user for a string, and sends the answer back via `hostPlugin.sendInput`.
 * Runs for the lifetime of the evaluation so a program may call `input()` any number of times.
 */
function* handleInputRequest(
  hostPlugin: BrowserHostPlugin,
  workspaceLocation: WorkspaceLocation,
  receivedCount: ReceivedCount,
  pendingOutput: PendingOutput,
): SagaIterator {
  const inputRequestChan = eventChannel<string>(emitter => {
    hostPlugin.receiveInputRequest = emitter;
    return () => {
      if (hostPlugin.receiveInputRequest === emitter) {
        delete hostPlugin.receiveInputRequest;
      }
    };
  });
  try {
    while (true) {
      const prompt: string = yield take(inputRequestChan);
      yield* flushOutput(pendingOutput, workspaceLocation, receivedCount);
      yield put(actions.setIsWaitingForInput(true, workspaceLocation));
      try {
        const response: { buttonResponse: boolean; value: string } = yield call(
          showSimplePromptDialog,
          {
            title: 'Program is requesting input',
            contents: prompt || undefined,
            positiveLabel: 'Submit',
          },
        );
        hostPlugin.sendInput(response.buttonResponse ? response.value : '');
      } catch {
        // showSimplePromptDialog's promise rejects when the dialog is dismissed without a button (clicking outside).
        // Uncaught, that rejection would end the while(true) loop and this saga for good, leaving the runner blocked
        // on every later input() call.
        hostPlugin.sendInput('');
      } finally {
        yield put(actions.setIsWaitingForInput(false, workspaceLocation));
      }
    }
  } finally {
    if (yield cancelled()) {
      inputRequestChan.close();
      closeDialog();
    }
  }
}

function* handleResults(
  hostPlugin: BrowserHostPlugin,
  workspaceLocation: WorkspaceLocation,
  receivedCount: ReceivedCount,
  pendingOutput: PendingOutput,
): SagaIterator {
  const resultChan = eventChannel(emitter => {
    const onReceiveResult = (result: any) => emitter({ value: result });
    hostPlugin.receiveResult = onReceiveResult;
    return () => {
      if (hostPlugin.receiveResult === onReceiveResult) {
        delete hostPlugin.receiveResult;
      }
    };
  });
  try {
    while (true) {
      const { value: result } = yield take(resultChan);
      yield* flushOutput(pendingOutput, workspaceLocation, receivedCount);
      receivedCount.count++;
      if (result !== undefined) {
        yield put(actions.appendInterpreterResult(result, workspaceLocation));
      }
      // Completion is signalled by a terminal STATUS (handleStatuses), not by RESULT: an evaluator may still have
      // pending async work after its result (Python's set_timeout; see BasicEvaluator's
      // beginPendingWork/endPendingWork), and treating RESULT as done would tear the runner down before it runs.
    }
  } finally {
    if (yield cancelled()) {
      resultChan.close();
    }
  }
}

/**
 * Surfaces a conductor evaluation error: appends it to the REPL and, when the (REPL-hiding) conductor tool tab or a
 * tab that a module registered (e.g. sound's) is active, switches to the Introduction tab so the error is visible.
 * The conductor analogue of the legacy `usingSubst`/`usingCse` path.
 *
 * `interrupt` (default true) also unblocks the run loop at once, for when no runner is left to send a terminal
 * status (a rejected startEvaluator, or a setup failure before one exists). An error from a still-running evaluator
 * (handleErrors) passes `interrupt: false`: the runner still sends its own terminal STOPPED/ERROR once pending work
 * (Python's set_timeout) settles, and handleStatuses interrupts then.
 *
 * `lineOffset` is forwarded to toConductorInterpreterError.
 */
function* surfaceConductorError(
  error: unknown,
  workspaceLocation: WorkspaceLocation,
  interrupt: boolean = true,
  lineOffset: number = 0,
): SagaIterator {
  yield put(
    actions.appendInterpreterError(
      [toConductorInterpreterError(error, lineOffset)],
      workspaceLocation,
    ),
  );
  const selectedTab: SideContentTabId | undefined = yield select(
    (state: OverallState) => state.sideContent[workspaceLocation]?.selectedTab,
  );
  const pluginMap: OverallState['pluginDirectory']['pluginMap'] = yield select(
    (state: OverallState) => state.pluginDirectory.pluginMap,
  );
  const isModuleTabSelected = sideContentManager
    .getTabs(workspaceLocation)
    .some(tab => getTabId(tab) === selectedTab);
  if (tabBehaviour(pluginMap, selectedTab).hidesRepl || isModuleTabSelected) {
    yield put(visitSideContent(SideContentType.introduction, selectedTab, workspaceLocation));
  }
  if (interrupt) {
    yield put(actions.beginInterruptExecution(workspaceLocation));
  }
}

function* handleErrors(
  hostPlugin: BrowserHostPlugin,
  workspaceLocation: WorkspaceLocation,
  receivedCount: ReceivedCount,
  lineOffsetRef: LineOffsetRef,
  pendingOutput: PendingOutput,
): SagaIterator {
  const errorChan = eventChannel(emitter => {
    // Wrapped in an object: eventChannel forbids undefined, and BasicHostPlugin calls receiveError with
    // errorMessage.error directly, which may be undefined. redux-saga's take THROWS an Error instance into the
    // generator, so a bare runtime error would land in the catch below, which interrupts at once and tears the Worker
    // down before the output printed ahead of the error (queued on its own MessagePort) has arrived.
    const onReceiveError = (error: unknown) => emitter({ error });
    hostPlugin.receiveError = onReceiveError;
    return () => {
      if (hostPlugin.receiveError === onReceiveError) {
        delete hostPlugin.receiveError;
      }
    };
  });
  try {
    while (true) {
      const { error } = yield take(errorChan);
      yield* flushOutput(pendingOutput, workspaceLocation, receivedCount);
      receivedCount.count++;
      yield* surfaceConductorError(error, workspaceLocation, false, lineOffsetRef.current);
    }
  } catch (e) {
    yield* flushOutput(pendingOutput, workspaceLocation, receivedCount);
    // A conductor evaluator may report a preprocessing or syntax error by rejecting its run instead of using the
    // error channel (the Python stepper does; redux-saga throws the rejection into this forked task). Handle it the
    // same way and do NOT re-throw, or it aborts the run saga as an invisible uncaught error. Task cancellations are
    // not Error instances: re-raise those for normal teardown. No runner sends a terminal status after this kind of
    // failure, so this path still interrupts at once.
    if (e instanceof Error) {
      yield* surfaceConductorError(e, workspaceLocation, true, lineOffsetRef.current);
    } else {
      throw e;
    }
  } finally {
    if (yield cancelled()) {
      errorChan.close();
    }
  }
}

/**
 * Listens for the runner's status updates. A session applies them only while its generation is still the workspace's
 * current run: a superseded session's teardown takes a moment, and a status arriving in that window must not clear
 * the new run's `isRunning` and hide its Stop button.
 */
function* handleStatuses(
  hostPlugin: BrowserHostPlugin,
  workspaceLocation: WorkspaceLocation,
  receivedCount: ReceivedCount,
  chunkSettledChan: ReturnType<typeof channel<ChunkSettled>>,
  generation: number,
): SagaIterator {
  const statusChan = eventChannel<{ status: RunnerStatus; isActive: boolean; sentCount: number }>(
    emitter => {
      const onStatusUpdate = (status: RunnerStatus, isActive: boolean, sentCount: number) =>
        emitter({ status, isActive, sentCount });
      hostPlugin.receiveStatusUpdate = onStatusUpdate;
      return () => {
        if (hostPlugin.receiveStatusUpdate === onStatusUpdate) {
          delete hostPlugin.receiveStatusUpdate;
        }
      };
    },
  );
  try {
    while (true) {
      const { status, isActive, sentCount } = yield take(statusChan);
      // This session belongs to an older run. Stop applying its state updates; the run that
      // superseded it owns `isRunning` now. Breaking also frees this handler before the rest of
      // the teardown finishes.
      if (runGenerations.get(workspaceLocation) !== generation) {
        break;
      }
      // A chunk boundary: the evaluator finished what it was sent (the entrypoint file or a REPL line) and waits for
      // the next one. BasicEvaluator.startEvaluator reports EVAL_READY between chunks, not STOPPED, so the session and
      // its declarations survive. STOPPED/ERROR are terminal: the evaluator crashed, or setup (loading the entrypoint
      // file) failed before the chunk loop started.
      const isChunkBoundary = isActive && status === RunnerStatus.EVAL_READY;
      const isTerminalStatus =
        isActive && (status === RunnerStatus.STOPPED || status === RunnerStatus.ERROR);
      if (status === RunnerStatus.RUNNING) {
        yield put(actions.setIsRunning(isActive, workspaceLocation));
      }
      if (isChunkBoundary || isTerminalStatus) {
        yield put(actions.setIsRunning(false, workspaceLocation));
        // The runner has finished this chunk (pending async work such as Python's set_timeout included; see
        // BasicEvaluator's beginPendingWork/endPendingWork), but sentCount's output/result/error may still be in flight
        // on their own MessagePort, with no ordering guarantee against STATUS. Wait for receivedCount to catch up
        // instead of using a fixed delay. Bounded: only a few already-sent messages are awaited, and a merely delayed
        // one arrives within milliseconds. Only a real bug elsewhere (a sibling handler that died, a runner
        // misreporting sentCount) runs out this clock, and this is the fallback for that.
        const drainDeadline = Date.now() + OUTPUT_DRAIN_TIMEOUT_MS;
        while (receivedCount.count < sentCount) {
          if (Date.now() > drainDeadline) {
            console.warn(
              `Timed out waiting for ${sentCount - receivedCount.count} pending message(s) before continuing ${workspaceLocation}.`,
            );
            break;
          }
          yield call(
            () => new Promise(resolve => setTimeout(resolve, OUTPUT_DRAIN_POLL_INTERVAL_MS)),
          );
        }
        chunkSettledChan.put({ terminal: isTerminalStatus });
        if (isTerminalStatus) {
          // The session itself is over - nothing more will ever come through this channel.
          statusChan.close();
          return;
        }
      }
    }
  } finally {
    statusChan.close();
  }
}

/**
 * A REPL session: one live conductor Worker that survives the initial chunk of a Run and every REPL line after it, so
 * a later chunk sees earlier declarations (BasicEvaluator.startEvaluator loops over further chunks instead of
 * stopping after the first). It ends (Worker killed, tasks cancelled) only through endReplSessionSaga: on Stop or the
 * next Run, never because one chunk finished.
 */
type ReplSession = {
  hostPlugin: BrowserHostPlugin;
  conduit: IConduit;
  /** Lets the conductor cache release the conductor. */
  endUse: () => void;
  /** The evaluator path this session was established against - see evalCodeConductorSaga's own
   * evaluatorPath check for why a REPL chunk send validates this before reusing a session. */
  evaluatorPath: string;
  /** The run generation this session belongs to - see nextRunGeneration's doc comment for why a
   * teardown must not reset the workspace's running state once a newer run has started. */
  generation: number;
  chunkSettledChan: ReturnType<typeof channel<ChunkSettled>>;
  /** handleStdout, handleInputRequest, handleResults, handleErrors and handleStatuses, spawn()ed (not fork()ed) so that
   * they live as long as the session, not as long as the saga call that sends the current chunk. */
  tasks: Task[];
  /** See LineOffsetRef's own doc comment - shared with handleErrors so this session's error
   * offset can be updated in place per chunk without restarting that task. */
  lineOffsetRef: LineOffsetRef;
  receivedCount: ReceivedCount;
  pendingOutput: PendingOutput;
};

const replSessions = new Map<WorkspaceLocation, ReplSession>();

/**
 * Identifies the newest Run (or REPL line that starts a session) in each workspace.
 *
 * A session's teardown is asynchronous: it waits for in-flight output, then cancels its tasks and terminates its
 * Worker before resetting the interpreter state, so an older teardown can still be running after a newer run
 * started. Only the newest run may reset that state, or the old teardown's `isRunning = false` would hide the Stop
 * button for the whole new program.
 */
const runGenerations = new Map<WorkspaceLocation, number>();

/** Claims and returns the next run generation for `workspaceLocation` - see the map's comment. */
function nextRunGeneration(workspaceLocation: WorkspaceLocation): number {
  const generation = (runGenerations.get(workspaceLocation) ?? 0) + 1;
  runGenerations.set(workspaceLocation, generation);
  return generation;
}

/**
 * Resets the workspace's interpreter state only when `generation` is still the current run, so that a superseded
 * run's teardown does not hide the Stop button of the run that replaced it.
 */
function* resetRunStateIfCurrent(
  workspaceLocation: WorkspaceLocation,
  generation: number,
): SagaIterator {
  if (runGenerations.get(workspaceLocation) !== generation) {
    return;
  }
  yield put(actions.endInterruptExecution(workspaceLocation));
  yield put(actions.setIsRunning(false, workspaceLocation));
}

/** Shows the output that the workspace's session is holding. Call before adding anything else to its REPL. */
export function* flushReplOutput(workspaceLocation: WorkspaceLocation): SagaIterator {
  const session = replSessions.get(workspaceLocation);
  if (session) {
    yield* flushOutput(session.pendingOutput, workspaceLocation, session.receivedCount);
  }
}

/**
 * Ends `workspaceLocation`'s live REPL session, if any — the only place a session's Worker is
 * actually terminated. Idempotent and safe to call whether or not a session is currently live:
 * both Stop and starting a new Run call this unconditionally before doing anything else.
 */
function* endReplSessionSaga(workspaceLocation: WorkspaceLocation): SagaIterator {
  const session = replSessions.get(workspaceLocation);
  if (!session) {
    return;
  }
  replSessions.delete(workspaceLocation);
  try {
    // Each conductor channel is its own MessagePort with no ordering across channels, so a terminal STATUS can be
    // handled before output posted just before it. Cancelling the tasks at once would drop that output: give it a
    // brief window first.
    yield call(() => new Promise(resolve => setTimeout(resolve, SESSION_OUTPUT_FLUSH_DELAY_MS)));
  } finally {
    // Runs even if the delay above is cancelled (a second Run's takeLatest superseding this call): the session is
    // already out of replSessions, so this is the last chance to cancel its tasks and kill its Worker, or both leak for
    // the rest of the page session.
    for (const task of session.tasks) {
      yield cancel(task);
    }
    session.chunkSettledChan.close();
    try {
      // Nobody else shuts this Worker down: the conductor cache keeps the conductor object (its tabs stay on screen)
      // but never touches its Worker again. Without this every session leaks its Worker.
      session.conduit.terminate();
    } catch {
      // already terminated (e.g. the runner tore itself down before we got here)
    }
    session.endUse();
    // Reset the interpreter state only if this is still the workspace's current run (see nextRunGeneration).
    yield* resetRunStateIfCurrent(workspaceLocation, session.generation);
  }
}

/**
 * Waits for the chunk the caller just sent to settle: naturally (chunkSettledChan, written by handleStatuses), or
 * because the user hit Stop, or because evalEditorSaga starts a fresh Run over this session (both dispatch
 * beginInterruptExecution). There is no watchdog timeout: every session has a dedicated Worker that Stop or Run-again
 * can reclaim, so student programs may run, or wait on set_timeout/input(), as long as they need. The caller calls
 * endReplSessionSaga when this resolves `terminal: true`.
 */
function* waitForChunkSettled(
  workspaceLocation: WorkspaceLocation,
  chunkSettledChan: ReturnType<typeof channel<ChunkSettled>>,
): SagaIterator<ChunkSettled> {
  const { settled, interrupted } = yield race({
    settled: take(chunkSettledChan),
    interrupted: take(isInterruptOf(workspaceLocation)),
  });
  return interrupted ? { terminal: true } : settled;
}

/**
 * Runs code using the evaluators in the Language Directory using the Conductor framework.
 *
 * A Run (EVAL_EDITOR) always starts a fresh REPL session, ending whatever was live before it -
 * matching the classic (non-Conductor) REPL's own "Run rebuilds the context" behavior. A REPL
 * submission (EVAL_REPL) sends its code as another chunk to the current session if one is live,
 * or - if the REPL is used before any Run - starts a fresh one-chunk session from just that line,
 * the same way Run does. Either way, the session (and everything declared in it) survives until
 * the next Run, Stop, or evaluator/language switch (see endReplSessionSaga / endConductorSession).
 */
export function* evalCodeConductorSaga(
  files: Record<string, string>,
  entrypointFilePath: string,
  workspaceLocation: WorkspaceLocation,
  actionType: string,
  storyEnv?: string,
): SagaIterator<ConductorConnectionError | undefined> {
  // Wait 5 seconds for language directory to initialise before continuing evaluation
  let evaluator: IEvaluatorDefinition | undefined = yield call(getEvaluatorDefinitionSaga);
  if (!evaluator?.path) {
    const { timeout } = yield race({
      evaluatorSelected: take(LanguageDirectoryActions.setSelectedEvaluator.type),
      timeout: call(
        () =>
          new Promise(resolve =>
            setTimeout(() => resolve(true), EVALUATOR_INITIALIZATION_TIMEOUT_MS),
          ),
      ),
    });
    if (timeout) {
      throw Error('language directory could not be loaded in time');
    }
    evaluator = yield call(getEvaluatorDefinitionSaga);
    if (!evaluator?.path) {
      throw Error('no evaluator');
    }
  }

  const isReplChunk = actionType === WorkspaceActions.evalRepl.type;
  const existingSession = replSessions.get(workspaceLocation);

  // A live session gets a chunk only if it belongs to the selected evaluator: one for a changed evaluator or language
  // is stale (its Worker may be gone via endConductorSession) and must not receive a chunk meant for another
  // evaluator. Fall through to a fresh session instead.
  if (isReplChunk && existingSession && existingSession.evaluatorPath === evaluator.path) {
    // A REPL chunk sent to a live session is raw input with no prepend (unlike the session's initial entrypoint
    // chunk), so reset the shared offset: this chunk's errors must not be corrected with the first chunk's.
    existingSession.lineOffsetRef.current = 0;
    try {
      existingSession.hostPlugin.sendChunk(files[entrypointFilePath]);
    } catch (runError) {
      yield* surfaceConductorError(runError, workspaceLocation);
      yield* endReplSessionSaga(workspaceLocation);
      return undefined;
    }
    const { terminal } = yield* waitForChunkSettled(
      workspaceLocation,
      existingSession.chunkSettledChan,
    );
    if (terminal) {
      yield* endReplSessionSaga(workspaceLocation);
    }
    return undefined;
  }

  // Starting a fresh session: a Run supersedes any live REPL session; a REPL line with no live session for the same
  // evaluator establishes one from just that line.
  //
  // Claim a new run generation before tearing the old session down: its cleanup is asynchronous and must not reset the
  // running state of the run about to start (see nextRunGeneration). evalEditor/evalRepl already set `isRunning`, but
  // a teardown that finished earlier may have cleared it, and the initial entrypoint chunk sends no RUNNING status
  // (conductor sends it only between REPL chunks), so nothing else would show the Stop button.
  const generation = nextRunGeneration(workspaceLocation);
  yield* endReplSessionSaga(workspaceLocation);
  if (isReplChunk || actionType === WorkspaceActions.evalEditor.type) {
    yield put(actions.setIsRunning(true, workspaceLocation));
  }

  const { editorTabs, activeEditorTabIndex, programPrependValue } =
    yield* selectWorkspace(workspaceLocation);
  // Gutter-click breakpoints: the active tab's ace breakpoints, resolved to 1-indexed lines and passed in
  // /__run_config__ so the evaluator can mark the closest enclosing statement, like an explicit `breakpoint()` call.
  // This is Conductor's analogue of insertDebuggerStatements.ts's `debugger;` insertion (a no-op under Conductor). A
  // line is host-side editor state, so only the host can resolve the active tab's breakpoints.
  //
  // Only a Run (EVAL_EDITOR) has editor-authored entrypoint content: a REPL chunk (isReplChunk), a test-case run or a
  // block/restoreExtraMethods run is unrelated input through the same saga, so a gutter breakpoint must not leak into
  // it. With no active tab (activeEditorTabIndex === null) there is nothing to source breakpoints from; never fall
  // back to the first tab.
  const isEditorRun = actionType === WorkspaceActions.evalEditor.type;
  const activeEditorTab =
    isEditorRun && activeEditorTabIndex !== null ? editorTabs[activeEditorTabIndex] : undefined;
  // evalEditorSaga (evalEditor.ts) joins `${programPrependValue}\n` onto the entrypoint before this saga runs, for a
  // Conductor Run with a non-empty prepend, shifting the student's code down by the prepend's line count. Breakpoints
  // are recorded against the un-prepended editor content, so apply the same shift here.
  const preludeLineOffset =
    isEditorRun && programPrependValue.length > 0 ? programPrependValue.split('\n').length : 0;
  const breakpointLines = getBreakpointLineNumbers(activeEditorTab?.breakpoints ?? []).map(
    line => line + 1 + preludeLineOffset,
  );
  // The per-run settings are a file of the run, named for the run and not for any tool: the
  // evaluator fetches it with `requestFile`.
  const filesWithConfig = {
    ...files,
    '/__run_config__': JSON.stringify({ breakpointLines }),
  };

  try {
    // Reuse a preloaded conductor instance when available.
    const prepared: {
      hostPlugin: BrowserHostPlugin;
      conduit: IConduit;
      endUse: () => void;
    } = yield call(getPreparedConductorSaga, {
      files: filesWithConfig,
      consume: true,
      workspaceLocation,
    });
    const { hostPlugin, conduit, endUse } = prepared;

    // Start warming the next conductor in the background. forceFresh is needed: the instance just obtained is consumed
    // as this workspace's live REPL session, so without it this would find that same instance again and leave the next
    // Run to build from scratch.
    yield spawn(preloadConductorEvaluatorSaga, evaluator.path, { forceFresh: true });

    // receivedCount is shared by the background handlers below (see ReceivedCount). chunkSettledChan is how
    // handleStatuses reports each chunk boundary to whichever saga call is waiting: this session's first chunk now, or
    // a later REPL chunk. spawn(), not fork(): these tasks must outlive this call and serve every later chunk, until
    // endReplSessionSaga cancels them; fork() would tie their lifetime to this call.
    //
    // The session is registered before any handler is spawned, with an empty tasks list that each spawn() appends to,
    // so a cancellation at any point in this setup (a second Run's takeLatest) finds a registered session for the
    // `finally` guard to hand to endReplSessionSaga, and no spawned task is orphaned.
    const receivedCount: ReceivedCount = { count: 0 };
    const pendingOutput: PendingOutput = { lines: [] };
    const chunkSettledChan = channel<ChunkSettled>();
    // preludeLineOffset only ever applies to this session's initial entrypoint chunk (the one
    // about to be sent via startEvaluator, below) - see LineOffsetRef's own doc comment for why a
    // later REPL chunk reuses this same ref but resets it to 0 first.
    const lineOffsetRef: LineOffsetRef = { current: preludeLineOffset };
    const session: ReplSession = {
      hostPlugin,
      conduit,
      endUse,
      evaluatorPath: evaluator.path,
      generation,
      chunkSettledChan,
      tasks: [],
      lineOffsetRef,
      receivedCount,
      pendingOutput,
    };
    replSessions.set(workspaceLocation, session);
    const outputArgs = [hostPlugin, workspaceLocation, receivedCount, pendingOutput] as const;
    session.tasks.push(yield spawn(handleStdout, ...outputArgs));
    session.tasks.push(yield spawn(handleInputRequest, ...outputArgs));
    session.tasks.push(yield spawn(handleResults, ...outputArgs));
    session.tasks.push(
      yield spawn(
        handleErrors,
        hostPlugin,
        workspaceLocation,
        receivedCount,
        lineOffsetRef,
        pendingOutput,
      ),
    );
    session.tasks.push(
      yield spawn(
        handleStatuses,
        hostPlugin,
        workspaceLocation,
        receivedCount,
        chunkSettledChan,
        generation,
      ),
    );

    yield call([hostPlugin, 'startEvaluator'], entrypointFilePath);

    const { terminal } = yield* waitForChunkSettled(workspaceLocation, chunkSettledChan);
    if (terminal) {
      yield* endReplSessionSaga(workspaceLocation);
    }
    return undefined;
  } catch (runError) {
    // Defensive: surface any setup error (e.g. failing to obtain the conductor) or synchronous
    // startEvaluator rejection here rather than letting it escape as an uncaught saga error. The
    // Python stepper's async rejection is delivered to and handled in `handleErrors`, not here.
    // A failed connection was already reported where it happened (a toast, which stays visible
    // when a tool tab hides the REPL); it is not a fault in the student's program.
    if (!isConnectionFailure(runError)) {
      yield* surfaceConductorError(runError, workspaceLocation);
    }
    const hadSession = replSessions.has(workspaceLocation);
    yield* endReplSessionSaga(workspaceLocation);
    // endReplSessionSaga already resets the state for a registered session; if setup failed before
    // one was registered, nothing else would clear the `isRunning` this fresh run just set.
    if (!hadSession) {
      yield* resetRunStateIfCurrent(workspaceLocation, generation);
    }
    // Nothing was written to the REPL for it, so a caller that reads the output must be told.
    return isConnectionFailure(runError) ? runError : undefined;
  } finally {
    // Guards against this call being cancelled mid-setup (a second Run's takeLatest): spawn()ed tasks and the conduit do
    // not die with this call, so without this they would be orphaned. A no-op before replSessions.set() has run, since
    // endReplSessionSaga returns when nothing is registered; see the early-registration comment above for why any
    // later cancellation finds something to tear down.
    if (yield cancelled()) {
      yield* endReplSessionSaga(workspaceLocation);
    }
  }
}
