import type { ConductorConnectionError } from '@sourceacademy/conductor/common';
import type { IConduit } from '@sourceacademy/conductor/conduit';
import type { IEvaluatorDefinition } from '@sourceacademy/language-directory/dist/types';
import { buffers, channel, eventChannel, type SagaIterator, type Task } from 'redux-saga';
import {
  call,
  cancel,
  cancelled,
  fork,
  put,
  race,
  select,
  spawn,
  take,
  takeEvery,
} from 'redux-saga/effects';
import { withoutAddedLines } from 'src/features/conductor/errorPosition';

import type { BrowserHostPlugin } from '../../../../features/conductor/BrowserHostPlugin';
import { isConnectionFailure } from '../../../../features/conductor/connectionFailure';
import LanguageDirectoryActions from '../../../../features/directory/LanguageDirectoryActions';
import { tabBehaviour } from '../../../../features/directory/toolTabs';
import {
  type ExecutionEvent,
  ExecutionSession,
} from '../../../../features/execution/ExecutionSession';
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
import { EVAL_SILENT, type WorkspaceLocation } from '../../../workspace/WorkspaceTypes';
import {
  getPreparedConductorSaga,
  preloadConductorEvaluatorSaga,
} from '../../helpers/conductorEvaluatorCache';
import { getEvaluatorDefinitionSaga } from '../../LanguageDirectorySaga';
import { selectWorkspace } from '../../SafeEffects';

const SESSION_OUTPUT_FLUSH_DELAY_MS = 50;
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

/** Reported through a session's chunkSettledChan each time a chunk finishes:
 * `terminal: false` for an ordinary chunk boundary (RunnerStatus.EVAL_READY - the evaluator is
 * alive and waiting for the next chunk), `terminal: true` when the session is actually over
 * (STOPPED/ERROR, or the caller was interrupted while waiting - see waitForChunkSettled). */
type ChunkSettled = { terminal: boolean };

/** Stop and Run interrupt one workspace; the sessions of the others carry on. */
export const isInterruptOf = (workspaceLocation: WorkspaceLocation) => (action: any) =>
  action.type === actions.beginInterruptExecution.type &&
  action.payload.workspaceLocation === workspaceLocation;

function* putOutput(lines: string[], workspaceLocation: WorkspaceLocation): SagaIterator {
  // In slices, because the lines are passed as arguments and too many of them overflow the stack.
  for (let i = 0; i < lines.length; i += OUTPUT_BATCH_MAX_LINES) {
    yield put(
      actions.handleConsoleLog(workspaceLocation, ...lines.slice(i, i + OUTPUT_BATCH_MAX_LINES)),
    );
  }
}

/** Asks the user for a string, e.g. for Python's `input(...)`, and sends the answer back. */
function* answerInputRequest(
  prompt: string,
  reply: (text: string) => void,
  workspaceLocation: WorkspaceLocation,
): SagaIterator {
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
    reply(response.buttonResponse ? response.value : '');
  } catch {
    // showSimplePromptDialog's promise rejects when the dialog is dismissed without a button (clicking outside).
    // The runner still waits for an answer.
    reply('');
  } finally {
    yield put(actions.setIsWaitingForInput(false, workspaceLocation));
    if (yield cancelled()) {
      closeDialog();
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

/**
 * Puts what a session delivers into the store, in the order it delivers it, and tells the session
 * when the user stops it or clears its REPL. Runs until cancelled.
 */
function* followSession(
  session: ExecutionSession,
  workspaceLocation: WorkspaceLocation,
  chunkSettledChan: ReturnType<typeof channel<ChunkSettled>>,
): SagaIterator {
  const events = eventChannel<ExecutionEvent>(emitter => {
    session.listen(emitter);
    return () => {};
  }, buffers.expanding());
  yield takeEvery(isInterruptOf(workspaceLocation), function* () {
    yield call([session, 'mute']);
  });
  yield takeEvery(
    (action: any) =>
      action.type === actions.clearReplOutput.type &&
      action.payload.workspaceLocation === workspaceLocation,
    // Held lines were received before the user cleared the REPL.
    function* () {
      yield call([session, 'takeOutput']);
    },
  );
  try {
    while (true) {
      const event: ExecutionEvent = yield take(events);
      switch (event.type) {
        case 'output':
          yield* putOutput(event.lines, workspaceLocation);
          break;
        case 'result':
          if (event.value !== undefined) {
            yield put(actions.appendInterpreterResult(event.value, workspaceLocation));
          }
          // Completion is signalled by `settled`, not by a result: an evaluator may still have pending async work
          // after its result (Python's set_timeout), and treating the result as done would tear it down first.
          break;
        case 'error':
          yield* surfaceConductorError(event.error, workspaceLocation, false, event.lineOffset);
          break;
        case 'input':
          yield fork(answerInputRequest, event.prompt, event.reply, workspaceLocation);
          break;
        case 'running':
          yield put(actions.setIsRunning(event.isRunning, workspaceLocation));
          break;
        case 'settled':
          chunkSettledChan.put({ terminal: event.terminal });
          break;
      }
    }
  } finally {
    events.close();
  }
}

/**
 * A REPL session: one live worker that survives the initial chunk of a Run and every REPL line after it. It ends
 * (worker terminated, follower cancelled) only through endReplSessionSaga: on Stop or the next Run, never because one
 * chunk finished.
 */
type ReplSession = {
  execution: ExecutionSession;
  /** The run generation this session belongs to - see nextRunGeneration's doc comment for why a
   * teardown must not reset the workspace's running state once a newer run has started. */
  generation: number;
  chunkSettledChan: ReturnType<typeof channel<ChunkSettled>>;
  /** followSession, spawn()ed (not fork()ed) so that it lives as long as the session, not as long as the saga call
   * that sends the current chunk. */
  follower?: Task;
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
    yield* putOutput(session.execution.takeOutput(), workspaceLocation);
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
    // already out of replSessions, so this is the last chance to stop following it and terminate its worker.
    if (session.follower) {
      yield cancel(session.follower);
    }
    session.chunkSettledChan.close();
    session.execution.close();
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
  if (
    isReplChunk &&
    existingSession &&
    existingSession.execution.evaluatorPath === evaluator.path
  ) {
    try {
      existingSession.execution.send(files[entrypointFilePath]);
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
  // A testcase is judged by its own section of the output. It starts only now, because the session
  // just ended could still have output to show.
  if (actionType === EVAL_SILENT) {
    yield put(actions.startReplOutputSection(workspaceLocation));
  }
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
    // Start warming the next conductor in the background. forceFresh is needed: the instance just obtained is consumed
    // as this workspace's live REPL session, so without it this would find that same instance again and leave the next
    // Run to build from scratch.
    yield spawn(preloadConductorEvaluatorSaga, evaluator.path, { forceFresh: true });

    // The session is registered before its follower is spawned, so a cancellation at any point in this setup (a second
    // Run's takeLatest) finds a registered session for the `finally` guard to hand to endReplSessionSaga.
    const chunkSettledChan = channel<ChunkSettled>();
    const session: ReplSession = {
      execution: new ExecutionSession({
        worker: prepared,
        evaluatorPath: evaluator.path,
        lineOffset: preludeLineOffset,
        isCurrent: () => runGenerations.get(workspaceLocation) === generation,
      }),
      generation,
      chunkSettledChan,
    };
    replSessions.set(workspaceLocation, session);
    session.follower = yield spawn(
      followSession,
      session.execution,
      workspaceLocation,
      chunkSettledChan,
    );

    yield call([session.execution, 'start'], entrypointFilePath);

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
    // Guards against this call being cancelled mid-setup (a second Run's takeLatest): the spawn()ed follower and the
    // worker do not die with this call, so without this they would be orphaned. A no-op before replSessions.set() has run, since
    // endReplSessionSaga returns when nothing is registered; see the early-registration comment above for why any
    // later cancellation finds something to tear down.
    if (yield cancelled()) {
      yield* endReplSessionSaga(workspaceLocation);
    }
  }
}
