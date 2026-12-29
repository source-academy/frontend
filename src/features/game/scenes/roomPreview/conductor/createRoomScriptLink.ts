import { RunnerStatus } from '@sourceacademy/conductor/types';

import type { BrowserHostPlugin } from '../../../../conductor/BrowserHostPlugin';
import { withoutAddedLines } from '../../../../conductor/errorPosition';
import type { GameHostPlugin } from './GameHostPlugin';
import type { RoomScriptLink } from './RoomScriptHost';

type Settle = { resolve: () => void; reject: (error: Error) => void };

/** How long to wait for output that the runner counted but that has not arrived. */
const DRAIN_TIMEOUT_MS = 1000;

/** An error of the program as the room shows it, without the lines put in front of the program. */
export function toRoomScriptError(error: unknown, lineOffset: number): Error {
  const { line, message } = withoutAddedLines(error, lineOffset);
  // The room has no editor to mark the line in, so a text that does not name it gets it.
  const named = line === undefined || new RegExp(`\\bline ${line}\\b`, 'i').test(message);
  return new Error(named ? message : `Line ${line}: ${message}`);
}

/**
 * Connects a `RoomScriptHost` to a conductor: the program is started through the host plugin and
 * settled by the runner's status updates, and everything else goes through the `game` channel.
 */
export function createRoomScriptLink(
  hostPlugin: BrowserHostPlugin,
  gamePlugin: GameHostPlugin,
  diagnostics: {
    onOutput?: (message: string) => void;
    onError?: (error: Error) => void;
    /** Lines in front of the student's program, which error positions are not to count. */
    lineOffset?: number;
  } = {},
): RoomScriptLink & { start(entryPoint: string): Promise<void> } {
  let waiting: Settle | undefined;
  // The first error that the program reports while it starts, such as a syntax error: the
  // evaluator is ready afterwards, but the program is not there to be called.
  let startError: Error | undefined;
  // Status updates and output travel on separate channels, so the status that ends the start can
  // arrive before the error that explains it; `sentCount` says how many messages to wait for.
  let received = 0;
  let pending: { sentCount: number; timer: ReturnType<typeof setTimeout> } | undefined;

  const settle = () => {
    if (waiting === undefined) {
      return;
    }
    const { resolve, reject } = waiting;
    waiting = undefined;
    if (pending !== undefined) {
      clearTimeout(pending.timer);
      pending = undefined;
    }
    if (startError === undefined) {
      resolve();
    } else {
      reject(startError);
    }
  };
  const countReceived = () => {
    received += 1;
    if (pending !== undefined && received >= pending.sentCount) {
      settle();
    }
  };

  hostPlugin.receiveOutput = message => {
    countReceived();
    diagnostics.onOutput?.(message);
  };
  hostPlugin.receiveResult = () => countReceived();
  hostPlugin.receiveError = error => {
    const reported = toRoomScriptError(error, diagnostics.lineOffset ?? 0);
    if (waiting !== undefined) {
      startError ??= reported;
    }
    countReceived();
    diagnostics.onError?.(reported);
  };

  hostPlugin.receiveStatusUpdate = (status, isActive, sentCount) => {
    if (!isActive || waiting === undefined) {
      return;
    }
    if (status === RunnerStatus.EVAL_READY) {
      if (received >= sentCount) {
        settle();
      } else {
        pending = { sentCount, timer: setTimeout(settle, DRAIN_TIMEOUT_MS) };
      }
    } else if (status === RunnerStatus.STOPPED || status === RunnerStatus.ERROR) {
      const { reject } = waiting;
      waiting = undefined;
      if (pending !== undefined) {
        clearTimeout(pending.timer);
        pending = undefined;
      }
      reject(startError ?? new Error('The room script stopped.'));
    }
  };

  const settled = () =>
    new Promise<void>((resolve, reject) => {
      waiting = { resolve, reject };
    });

  return {
    start(entryPoint) {
      startError = undefined;
      received = 0;
      const done = settled();
      hostPlugin.startEvaluator(entryPoint);
      return done;
    },
    send: message => gamePlugin.send(message),
    subscribe: handler => gamePlugin.subscribe(handler),
  };
}
