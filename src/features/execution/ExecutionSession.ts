import type { IConduit } from '@sourceacademy/conductor/conduit';
import { RunnerStatus } from '@sourceacademy/conductor/types';

import type { BrowserHostPlugin } from '../conductor/BrowserHostPlugin';

// Lines that arrive this close together are delivered in one event. Shorter than the time that
// output is waited for after a session ends, so that held lines are not lost with it.
const OUTPUT_BATCH_INTERVAL_MS = 30;
const OUTPUT_DRAIN_POLL_INTERVAL_MS = 5;
const OUTPUT_DRAIN_TIMEOUT_MS = 5000;

export type ExecutionEvent =
  | { type: 'output'; lines: string[] }
  | { type: 'result'; value: unknown }
  | { type: 'error'; error: unknown; lineOffset: number }
  | { type: 'input'; prompt: string; reply: (text: string) => void }
  | { type: 'running'; isRunning: boolean }
  /** A chunk has finished and all it sent has been delivered. `terminal`: the session is over. */
  | { type: 'settled'; terminal: boolean };

export type EvaluatorWorker = {
  hostPlugin: BrowserHostPlugin;
  conduit: IConduit;
  /** Tells whoever made the worker that the session is over. */
  endUse: () => void;
};

type Options = {
  worker: EvaluatorWorker;
  evaluatorPath: string;
  /** Lines added in front of the first chunk, which its errors must not count. */
  lineOffset: number;
  /** Whether no newer session has taken this one's place. A replaced one reports no status. */
  isCurrent: () => boolean;
};

/**
 * One evaluator in one worker, which runs a program and then further chunks that see its declarations.
 *
 * The worker sends output, results, errors and status on separate ports with no order between them.
 * This class puts them into one stream: output before what followed it, and `settled` after
 * everything that the worker says it has sent.
 */
export class ExecutionSession {
  readonly evaluatorPath: string;
  private readonly worker: EvaluatorWorker;
  private readonly isCurrent: () => boolean;
  private lineOffset: number;
  private listener?: (event: ExecutionEvent) => void;
  private heldLines: string[] = [];
  private batchTimer?: ReturnType<typeof setTimeout>;
  private received = 0;
  private statuses: Promise<void> = Promise.resolve();
  private closed = false;

  constructor({ worker, evaluatorPath, lineOffset, isCurrent }: Options) {
    this.worker = worker;
    this.evaluatorPath = evaluatorPath;
    this.lineOffset = lineOffset;
    this.isCurrent = isCurrent;
  }

  /** Starts listening to the worker. Call once, before `start`. */
  listen(listener: (event: ExecutionEvent) => void): void {
    this.listener = listener;
    const { hostPlugin } = this.worker;
    hostPlugin.receiveOutput = line => {
      if (this.heldLines.push(line) === 1) {
        this.batchTimer = setTimeout(() => this.flush(), OUTPUT_BATCH_INTERVAL_MS);
      }
    };
    hostPlugin.receiveResult = value => {
      this.flush();
      this.received++;
      this.emit({ type: 'result', value });
    };
    hostPlugin.receiveError = error => {
      this.flush();
      this.received++;
      this.emit({ type: 'error', error, lineOffset: this.lineOffset });
    };
    hostPlugin.receiveInputRequest = prompt => {
      this.flush();
      this.emit({ type: 'input', prompt, reply: text => hostPlugin.sendInput(text) });
    };
    hostPlugin.receiveStatusUpdate = (status, isActive, sentCount) => {
      this.statuses = this.statuses.then(() => this.onStatus(status, isActive, sentCount));
    };
  }

  /** Runs the program in `entrypoint`, which the worker asks for by name. */
  start(entrypoint: string) {
    return this.worker.hostPlugin.startEvaluator(entrypoint);
  }

  /** Sends a further chunk. */
  send(chunk: string): void {
    this.lineOffset = 0;
    this.worker.hostPlugin.sendChunk(chunk);
  }

  /** The output received but not yet delivered, which the caller now has to show. */
  takeOutput(): string[] {
    clearTimeout(this.batchTimer);
    const lines = this.heldLines;
    this.heldLines = [];
    // Counted here and not on arrival, so that `settled` waits until the lines are delivered.
    this.received += lines.length;
    return lines;
  }

  /**
   * Drops the held output and all further output. For Stop: it terminates the worker, but a burst
   * of output may already be queued, and showing it would look as if the program were still running.
   */
  mute(): void {
    clearTimeout(this.batchTimer);
    this.heldLines = [];
    delete this.worker.hostPlugin.receiveOutput;
  }

  /** Terminates the worker. Nothing more is delivered. */
  close(): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    clearTimeout(this.batchTimer);
    this.listener = undefined;
    try {
      this.worker.conduit.terminate();
    } catch {
      // already terminated, e.g. the runner tore itself down
    }
    this.worker.endUse();
  }

  private flush(): void {
    const lines = this.takeOutput();
    if (lines.length > 0) {
      this.emit({ type: 'output', lines });
    }
  }

  private emit(event: ExecutionEvent): void {
    this.listener?.(event);
  }

  private async onStatus(status: RunnerStatus, isActive: boolean, sentCount: number) {
    if (this.closed || !this.isCurrent()) {
      return;
    }
    if (status === RunnerStatus.RUNNING) {
      this.emit({ type: 'running', isRunning: isActive });
      return;
    }
    // EVAL_READY: the chunk is done and the evaluator waits for the next one. STOPPED and ERROR:
    // the evaluator crashed, or could not load the program.
    const terminal = status === RunnerStatus.STOPPED || status === RunnerStatus.ERROR;
    if (!isActive || !(terminal || status === RunnerStatus.EVAL_READY)) {
      return;
    }
    this.emit({ type: 'running', isRunning: false });
    // What `sentCount` counts may still be on its way. The deadline is only for a runner that
    // miscounts.
    const deadline = Date.now() + OUTPUT_DRAIN_TIMEOUT_MS;
    while (this.received < sentCount && !this.closed) {
      if (Date.now() > deadline) {
        console.warn(`Timed out waiting for ${sentCount - this.received} pending message(s).`);
        break;
      }
      await new Promise(resolve => setTimeout(resolve, OUTPUT_DRAIN_POLL_INTERVAL_MS));
    }
    this.emit({ type: 'settled', terminal });
  }
}
