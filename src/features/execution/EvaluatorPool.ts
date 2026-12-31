import type { ConductorConnectionError } from '@sourceacademy/conductor/common';

import {
  clearConnectionFailureReport,
  isConnectionFailure,
  isLasting,
} from '../conductor/connectionFailure';
import type { EvaluatorWorker } from './ExecutionSession';
import type { PluginUrlResolver } from './loadPlugin';
import { discard, type PreparedWorker, prepareWorker } from './preparedWorker';

type ObtainOptions = {
  /** Only a worker that has run nothing will do. */
  forceFresh?: boolean;
  /** Where a new worker is to look for modules. */
  moduleDirectory: string;
};

/**
 * The workers of one selected language (Python §1, §2, ... are each their own language), for all of
 * its evaluators. Switching evaluators discards nothing: every worker stays until the language
 * changes, which ends the pool, tool tabs included.
 *
 * One worker at a time is the active one, whose tool tabs reach the screen.
 */
export class EvaluatorPool {
  private readonly workers: PreparedWorker[] = [];
  private readonly loading = new Map<string, Promise<PreparedWorker>>();
  /** Evaluators whose connection failed for a reason that only a reload can change. */
  private readonly failures = new Map<string, ConductorConnectionError>();
  private active: PreparedWorker | null = null;
  private ended = false;
  /** The evaluator asked for last. */
  selectedPath: string | null = null;

  constructor(
    readonly languageId: string,
    private readonly resolvePluginUrl: PluginUrlResolver,
  ) {}

  /**
   * A worker for `path`, preferring reuse over building:
   *
   * 1. unless `forceFresh`, the active one if it is for `path`, even if it has run something: the
   *    caller does not use its connection, so that what the student is looking at is not rebuilt;
   * 2. else the newest one for `path` that has run nothing, such as the spare made after a run;
   * 3. else a new one.
   *
   * A worker that is there already comes back as itself and not as a promise, so that the caller
   * can claim it before anyone else can.
   */
  obtain(
    path: string,
    { forceFresh, moduleDirectory }: ObtainOptions,
  ): PreparedWorker | Promise<PreparedWorker> {
    const failure = this.failures.get(path);
    if (failure) {
      throw failure;
    }
    if (!forceFresh && this.active?.path === path && this.active.lifecycle !== 'released') {
      return this.active;
    }
    const spare = this.workers.findLast(w => w.path === path && w.lifecycle === 'prepared');
    return spare ?? this.loading.get(path) ?? this.build(path, moduleDirectory);
  }

  /** Makes a worker for `path` ahead of its use, and shows its tabs if the evaluator changed. */
  async preload(path: string, options: ObtainOptions): Promise<void> {
    // Against the active worker, not `selectedPath`: if a preload fails, a retry for the same path
    // must still activate.
    const needsActivation = this.active?.path !== path;
    this.selectedPath = path;

    let worker: PreparedWorker;
    try {
      worker = await this.obtain(path, options);
    } catch (error) {
      // After a change of language there is nothing to activate or to report.
      if (this.ended) {
        return;
      }
      throw error;
    }

    // A spare for the evaluator that is active already leaves it alone, so that its populated tab is
    // not replaced by an empty one. And preloads need not finish in the order they were asked for: a
    // late one must not take the screen from the evaluator selected last.
    if (needsActivation && this.selectedPath === path) {
      this.activate(worker);
    }
  }

  /**
   * Takes `worker` for a run: it is not handed out again, its tabs are shown, and workers of ended
   * sessions that nothing of is shown any more are released.
   */
  claim(worker: PreparedWorker): void {
    worker.lifecycle = 'allocated';
    this.activate(worker);
    this.prune();
  }

  /** Discards every worker. The pool is of no further use. */
  end(): void {
    this.ended = true;
    this.active = null;
    this.loading.clear();
    this.workers.splice(0).forEach(discard);
  }

  private build(path: string, moduleDirectory: string): Promise<PreparedWorker> {
    const promise: Promise<PreparedWorker> = prepareWorker(path, this.resolvePluginUrl)
      .then(worker => {
        if (this.ended) {
          discard(worker);
          throw new Error(`conductor session ended while preparing "${path}"`);
        }
        this.workers.push(worker);
        // This worker's own instance, not the class's static `.instance`, which another worker being
        // prepared at the same time may have overwritten by now.
        void worker.moduleLoaderPlugin.onModuleDirectoryURLChange(moduleDirectory);
        return worker;
      })
      .catch(error => {
        if (!this.ended && isConnectionFailure(error) && isLasting(error)) {
          this.failures.set(path, error);
        }
        throw error;
      })
      .finally(() => {
        if (this.loading.get(path) === promise) {
          this.loading.delete(path);
        }
      });
    this.loading.set(path, promise);
    return promise;
  }

  /** The previous active worker keeps its tabs on screen; it only stops adding to them. */
  private activate(worker: PreparedWorker): void {
    if (this.ended) {
      return;
    }
    if (this.active !== worker) {
      this.active?.tabService.deactivate();
      this.active = worker;
    }
    worker.tabService.activate();
  }

  // Without this, running the same evaluator again and again would pile up dead workers until the
  // language changes. A worker that a session still holds, maybe another workspace's, is not ended.
  private prune(): void {
    for (let i = this.workers.length - 1; i >= 0; i--) {
      const worker = this.workers[i];
      if (worker === this.active || worker.lifecycle !== 'ended') {
        continue;
      }
      if (worker.tabService.hasForwardedTabs()) {
        continue;
      }
      this.workers.splice(i, 1);
      discard(worker);
    }
  }
}

/** What a session needs of a claimed worker. */
export function toSessionWorker(worker: PreparedWorker): EvaluatorWorker {
  return {
    hostPlugin: worker.hostPlugin,
    conduit: worker.conduit,
    endUse: () => {
      if (worker.lifecycle === 'allocated') {
        worker.lifecycle = 'ended';
      }
    },
  };
}

let currentPool: EvaluatorPool | null = null;

/** The pool for `languageId`, ending that of the language selected before. */
export function poolFor(languageId: string, resolvePluginUrl: PluginUrlResolver): EvaluatorPool {
  if (currentPool?.languageId === languageId) {
    return currentPool;
  }
  const previous = currentPool;
  clearConnectionFailureReport();
  // Swapped in before the old one ends, so that anything from the old one that resolves late finds
  // it replaced.
  currentPool = new EvaluatorPool(languageId, resolvePluginUrl);
  previous?.end();
  return currentPool;
}
