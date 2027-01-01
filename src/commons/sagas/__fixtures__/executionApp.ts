/**
 * The application with real stores and sagas and only the worker faked, for tests that run programs.
 * The test file that uses it has to mock `createConductor`.
 */
import { RunnerStatus } from '@sourceacademy/conductor/types';
import { expect, vi } from 'vitest';

export class FakeWorker {
  program?: string;
  files: Record<string, string> = {};
  chunks: string[] = [];
  inputs: string[] = [];
  terminated = false;
  private sent = 0;
  /** The plugins that this worker asked for and the host made, by id. */
  readonly plugins = new Map<string, any>();
  private loading = '';

  constructor(
    readonly number: number,
    readonly requestFile: (name: string) => Promise<string | undefined>,
    private readonly loadPlugin: (id: string) => Promise<void>,
    handshake: Promise<void>,
  ) {
    this.conduit.ready = handshake;
  }

  /** Asks the host for a plugin, as a runner does. */
  requestPlugin(id: string) {
    this.loading = id;
    return this.loadPlugin(id);
  }

  /** Makes the connection fail after the handshake. */
  disconnect(error: unknown) {
    this.connectionError?.(error);
  }
  private connectionError?: (error: unknown) => void;

  hostPlugin: any = {
    startEvaluator: async (entryPoint: string) => {
      this.files['/__run_config__'] = (await this.requestFile('/__run_config__'))!;
      this.program = await this.requestFile(entryPoint);
    },
    sendChunk: (chunk: string) => this.chunks.push(chunk),
    sendInput: (input: string) => this.inputs.push(input),
    // Stands for the built-in plugins: the frontend makes these itself.
    registerPlugin: () => {
      const plugin = { dispose: vi.fn(), complete: vi.fn() };
      this.plugins.set(this.loading, plugin);
      return plugin;
    },
  };

  conduit: any = {
    ready: Promise.resolve(),
    onConnectionError: (listener: (error: unknown) => void) => {
      this.connectionError = listener;
      return () => {};
    },
    terminate: () => {
      this.terminated = true;
    },
    lookupPlugin: (id: string) => {
      // As a real conduit does, so that a test fails if plugins are looked up too late.
      if (this.terminated) {
        throw new Error('this conduit has been terminated');
      }
      const plugin = this.plugins.get(id);
      if (!plugin) {
        throw new Error(`no plugin "${id}" in this worker`);
      }
      return plugin;
    },
  };

  print(line: string) {
    this.sent++;
    this.hostPlugin.receiveOutput?.(line);
  }
  result(value: unknown) {
    this.sent++;
    this.hostPlugin.receiveResult?.(value);
  }
  error(error: unknown) {
    this.sent++;
    this.hostPlugin.receiveError?.(error);
  }
  ask(prompt: string) {
    this.hostPlugin.receiveInputRequest?.(prompt);
  }
  /** Ends a chunk. `unsent` counts messages that the worker has sent but that have not arrived. */
  done(unsent = 0) {
    this.hostPlugin.receiveStatusUpdate?.(RunnerStatus.EVAL_READY, true, this.sent + unsent);
  }
}

/** A fresh application: the run's bookkeeping is kept in modules, so they are loaded anew. */
export async function setUp() {
  vi.resetModules();
  const [
    { createConductor },
    { createStore },
    { default: WorkspaceSaga },
    { default: LanguageDirectorySaga },
    { all, fork, takeEvery },
    { default: RemoteExecutionActions },
    { default: RemoteExecutionConductorActions },
    { default: LanguageDirectoryActions },
    { default: sideContentManager },
  ] = await Promise.all([
    import('../../../features/conductor/createConductor'),
    import('../../application/store'),
    import('../WorkspaceSaga'),
    import('../LanguageDirectorySaga'),
    import('redux-saga/effects'),
    import('../../../features/remoteExecution/RemoteExecutionActions'),
    import('../../../features/remoteExecutionConductor/RemoteExecutionConductorActions'),
    import('../../../features/directory/LanguageDirectoryActions'),
    import('../../sideContent/SideContentManager'),
  ]);
  const [
    { default: WorkspaceActions },
    { default: InterpreterActions },
    { default: SessionActions },
  ] = await Promise.all([
    import('../../workspace/WorkspaceActions'),
    import('../../application/actions/InterpreterActions'),
    import('../../application/actions/SessionActions'),
  ]);

  const workers: FakeWorker[] = [];
  /** How the next workers' connections turn out. */
  const connection = { next: () => Promise.resolve() };
  vi.mocked(createConductor).mockImplementation((_url, requestFile, loadPlugin) => {
    const worker = new FakeWorker(
      workers.length + 1,
      requestFile,
      loadPlugin as any,
      connection.next(),
    );
    workers.push(worker);
    return {
      hostPlugin: worker.hostPlugin,
      conduit: worker.conduit,
      moduleLoaderPlugin: {
        onModuleDirectoryURLChange: async () => {},
        getModuleTabLocation: (id: string) => `https://example.test/plugins/${id}.js`,
      } as any,
    };
  });

  const sentToDevice: unknown[] = [];
  const store = createStore(function* () {
    yield all([
      fork(LanguageDirectorySaga as any),
      fork(WorkspaceSaga as any),
      takeEvery(RemoteExecutionConductorActions.remoteExecConductorRun.type, (action: any) => {
        sentToDevice.push(action.payload);
      }),
    ]);
  });
  // The bundled language directory is loaded and its default language selected, which prepares a worker.
  await vi.waitFor(() => expect(workers.length).toBeGreaterThan(0));
  const { selectedLanguageId: languageId, selectedEvaluatorId: evaluatorId } =
    store.getState().languageDirectory;

  const workspace = (location: 'playground' | 'assessment' | 'grading' = 'playground') =>
    store.getState().workspaces[location];
  const repl = (location?: 'playground' | 'assessment') =>
    store.outputs
      .get(location ?? 'playground')
      .map((entry: any) =>
        entry.type === 'errors'
          ? [
              ...entry.consoleLogs,
              `error ${entry.errors[0].location.start.line}: ${entry.errors[0].explain()}`,
            ].join('|')
          : entry.type === 'code'
            ? `> ${entry.value}`
            : entry.type === 'result'
              ? `= ${entry.value ?? ''}${entry.consoleLogs?.join('|') ?? ''}`
              : entry.consoleLogs.join('|'),
      );

  const run = async (code: string, location: 'playground' | 'assessment' = 'playground') => {
    const before = workers.filter(w => w.program !== undefined);
    store.dispatch(WorkspaceActions.updateEditorValue(location, 0, code));
    store.dispatch(WorkspaceActions.evalEditor(location));
    return vi.waitFor(() => {
      const started = workers.find(w => w.program !== undefined && !before.includes(w));
      expect(started).toBeDefined();
      return started!;
    });
  };
  const replLine = (code: string) => {
    store.dispatch(WorkspaceActions.updateReplValue(code, 'playground'));
    store.dispatch(WorkspaceActions.evalRepl('playground'));
  };
  const stop = (location: 'playground' | 'assessment' = 'playground') =>
    store.dispatch(InterpreterActions.beginInterruptExecution(location));

  /** Output is added in batches, so it can arrive a moment after the run has ended. */
  const shows = (expected: string[], location?: 'playground' | 'assessment') =>
    vi.waitFor(() => expect(repl(location)).toEqual(expected));

  /** The next worker to receive a program, after those in `before`. */
  const started = (before: FakeWorker[] = []) =>
    vi.waitFor(() => {
      const worker = workers.find(w => w.program !== undefined && !before.includes(w));
      expect(worker).toBeDefined();
      return worker!;
    });

  const directory = () => store.getState().languageDirectory;

  return {
    connection,
    directory,
    sideContentManager,
    started,
    sentToDevice,
    RemoteExecutionActions,
    LanguageDirectoryActions,
    languageId: languageId!,
    evaluatorId: evaluatorId!,
    shows,
    store,
    workers,
    workspace,
    repl,
    run,
    replLine,
    stop,
    WorkspaceActions,
    SessionActions,
  };
}

export const idle = (
  app: Awaited<ReturnType<typeof setUp>>,
  location?: 'playground' | 'assessment',
) => vi.waitFor(() => expect(app.workspace(location).isRunning).toBe(false));

/** Serves the evaluator, so that a worker can be made. */
export function serveEvaluators() {
  // The store saves folder mode and the open tabs, which the next test's store would read.
  localStorage.clear();
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('// evaluator'));
  URL.createObjectURL = vi.fn(() => 'blob:evaluator');
  URL.revokeObjectURL = vi.fn();
}
