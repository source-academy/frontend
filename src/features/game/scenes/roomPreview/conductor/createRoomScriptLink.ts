import { RunnerStatus } from '@sourceacademy/conductor/types';

import type { BrowserHostPlugin } from '../../../../conductor/BrowserHostPlugin';
import type { GameHostPlugin } from './GameHostPlugin';
import type { RoomScriptLink } from './RoomScriptHost';

type Settle = { resolve: () => void; reject: (error: Error) => void };

/**
 * Connects a `RoomScriptHost` to a conductor: the program is started through the host plugin and
 * settled by the runner's status updates, and everything else goes through the `game` channel.
 */
export function createRoomScriptLink(
  hostPlugin: BrowserHostPlugin,
  gamePlugin: GameHostPlugin,
  diagnostics: { onOutput?: (message: string) => void; onError?: (error: Error) => void } = {},
): RoomScriptLink & { start(entryPoint: string): Promise<void> } {
  let waiting: Settle | undefined;
  // The first error that the program reports while it starts, such as a syntax error: the
  // evaluator is ready afterwards, but the program is not there to be called.
  let startError: Error | undefined;

  hostPlugin.receiveOutput = message => diagnostics.onOutput?.(message);
  hostPlugin.receiveError = error => {
    const reported = new Error(error.message);
    if (waiting !== undefined) {
      startError ??= reported;
    }
    diagnostics.onError?.(reported);
  };

  hostPlugin.receiveStatusUpdate = (status, isActive) => {
    if (!isActive || waiting === undefined) {
      return;
    }
    if (status === RunnerStatus.EVAL_READY) {
      const { resolve, reject } = waiting;
      waiting = undefined;
      if (startError === undefined) {
        resolve();
      } else {
        reject(startError);
      }
    } else if (status === RunnerStatus.STOPPED || status === RunnerStatus.ERROR) {
      const { reject } = waiting;
      waiting = undefined;
      reject(new Error('The room script stopped.'));
    }
  };

  const settled = () =>
    new Promise<void>((resolve, reject) => {
      waiting = { resolve, reject };
    });

  return {
    start(entryPoint) {
      startError = undefined;
      const done = settled();
      hostPlugin.startEvaluator(entryPoint);
      return done;
    },
    send: message => gamePlugin.send(message),
    subscribe: handler => gamePlugin.subscribe(handler),
  };
}
