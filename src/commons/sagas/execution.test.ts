/**
 * What running a program does, seen from outside: actions go in, and the store's state and the
 * messages to the worker come out. Only the worker is fake, so these tests do not depend on how the
 * run is organised in between.
 */
import { RunnerStatus } from '@sourceacademy/conductor/types';
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('../../features/conductor/createConductor', () => ({ createConductor: vi.fn() }));
vi.mock('../utils/DialogHelper', async importOriginal => ({
  ...(await importOriginal<typeof import('../utils/DialogHelper')>()),
  showSimplePromptDialog: vi.fn(async () => ({ buttonResponse: true, value: 'typed by the user' })),
}));

// Each test loads the application anew, which on a cold start takes longer than the default.
vi.setConfig({ testTimeout: 30_000 });

class FakeWorker {
  program?: string;
  files: Record<string, string> = {};
  chunks: string[] = [];
  inputs: string[] = [];
  terminated = false;
  private sent = 0;

  constructor(private readonly requestFile: (name: string) => Promise<string | undefined>) {}

  hostPlugin: any = {
    startEvaluator: async (entryPoint: string) => {
      this.files['/__run_config__'] = (await this.requestFile('/__run_config__'))!;
      this.program = await this.requestFile(entryPoint);
    },
    sendChunk: (chunk: string) => this.chunks.push(chunk),
    sendInput: (input: string) => this.inputs.push(input),
  };

  conduit: any = {
    ready: Promise.resolve(),
    onConnectionError: () => () => {},
    terminate: () => {
      this.terminated = true;
    },
    lookupPlugin: () => {
      throw new Error('no plugins in this worker');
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
async function setUp() {
  vi.resetModules();
  const [
    { createConductor },
    { createStore },
    { default: WorkspaceSaga },
    { default: LanguageDirectorySaga },
    { all, fork },
  ] = await Promise.all([
    import('../../features/conductor/createConductor'),
    import('../application/store'),
    import('./WorkspaceSaga'),
    import('./LanguageDirectorySaga'),
    import('redux-saga/effects'),
  ]);
  const [
    { default: WorkspaceActions },
    { default: InterpreterActions },
    { default: SessionActions },
  ] = await Promise.all([
    import('../workspace/WorkspaceActions'),
    import('../application/actions/InterpreterActions'),
    import('../application/actions/SessionActions'),
  ]);

  const workers: FakeWorker[] = [];
  vi.mocked(createConductor).mockImplementation((_url, requestFile) => {
    const worker = new FakeWorker(requestFile);
    workers.push(worker);
    return {
      hostPlugin: worker.hostPlugin,
      conduit: worker.conduit,
      moduleLoaderPlugin: { onModuleDirectoryURLChange: async () => {} } as any,
    };
  });

  const store = createStore(function* () {
    yield all([fork(LanguageDirectorySaga as any), fork(WorkspaceSaga as any)]);
  });
  // The bundled language directory is loaded and its default language selected, which prepares a worker.
  await vi.waitFor(() => expect(workers.length).toBeGreaterThan(0));
  const { selectedLanguageId: languageId, selectedEvaluatorId: evaluatorId } =
    store.getState().languageDirectory;

  const workspace = (location: 'playground' | 'assessment' | 'grading' = 'playground') =>
    store.getState().workspaces[location];
  const repl = (location?: 'playground' | 'assessment') =>
    workspace(location).output.map((entry: any) =>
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

  return {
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

const idle = (app: Awaited<ReturnType<typeof setUp>>, location?: 'playground' | 'assessment') =>
  vi.waitFor(() => expect(app.workspace(location).isRunning).toBe(false));

beforeEach(() => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('// evaluator'));
  URL.createObjectURL = vi.fn(() => 'blob:evaluator');
  URL.revokeObjectURL = vi.fn();
});

describe('Run', () => {
  test('sends the program to a worker and shows its output, then its result', async () => {
    const app = await setUp();
    const worker = await app.run('print(1)');
    expect(worker.program).toBe('print(1)');
    expect(app.workspace().isRunning).toBe(true);

    worker.print('first');
    worker.print('second');
    worker.result(42);
    worker.done();

    await app.shows(['= 42first|second']);
    await idle(app);
  });

  test('joins the prepend to the program, and reports errors by the line in the editor', async () => {
    const app = await setUp();
    app.store.dispatch(
      app.WorkspaceActions.updateWorkspace('playground', { programPrependValue: 'a = 1\nb = 2' }),
    );
    const worker = await app.run('boom');
    expect(worker.program).toBe('a = 1\nb = 2\nboom');

    worker.error({ line: 3, column: 0, message: 'no such name' });
    worker.done();

    await app.shows(['error 1: no such name']);
  });

  test('tells the worker the lines with a breakpoint', async () => {
    const app = await setUp();
    const breakpoints: string[] = [];
    breakpoints[1] = 'ace_breakpoint';
    app.store.dispatch(app.WorkspaceActions.setEditorBreakpoint('playground', 0, breakpoints));

    const worker = await app.run('x = 1\ny = 2');

    expect(JSON.parse(worker.files['/__run_config__'])).toEqual({ breakpointLines: [2] });
  });

  test('shows an error after the output that came before it', async () => {
    const app = await setUp();
    const worker = await app.run('print(1); boom');

    worker.print('printed before the error');
    worker.error({ line: 1, message: 'boom' });
    worker.done();

    await app.shows(['printed before the error|error 1: boom']);
  });

  test('waits for output that arrives after the worker has ended the run', async () => {
    const app = await setUp();
    const worker = await app.run('print(1)');

    worker.done(1);
    await new Promise(resolve => setTimeout(resolve, 100));
    worker.print('late');

    await app.shows(['late']);
  });

  test('answers a request for input with what the user types', async () => {
    const app = await setUp();
    const worker = await app.run('input()');

    worker.ask('name?');

    await vi.waitFor(() => expect(worker.inputs).toEqual(['typed by the user']));
    expect(app.workspace().isWaitingForInput).toBe(false);
  });
});

describe('REPL', () => {
  test('sends a line to the worker of the last run, so that it sees the program', async () => {
    const app = await setUp();
    const worker = await app.run('x = 20');
    worker.done();
    await idle(app);

    app.replLine('x + 1');
    await vi.waitFor(() => expect(worker.chunks).toEqual(['x + 1']));
    worker.result(21);
    worker.done();

    await app.shows(['> x + 1', '= 21']);
    await idle(app);

    // Ending a session takes a moment, so only another line shows that this one is still there.
    app.replLine('x + 2');
    await vi.waitFor(() => expect(worker.chunks).toEqual(['x + 1', 'x + 2']));
    expect(worker.terminated).toBe(false);
  });

  test('starts a worker for a line typed before any run', async () => {
    const app = await setUp();

    app.replLine('1 + 1');

    await vi.waitFor(() => expect(app.workers.some(w => w.program === '1 + 1')).toBe(true));
  });
});

describe('Stop and a new Run', () => {
  test('Stop ends the worker and ignores what it still sends', async () => {
    const app = await setUp();
    const worker = await app.run('while True: pass');
    worker.print('before');
    await vi.waitFor(() => expect(app.repl()).toEqual(['before']));

    app.stop();

    await vi.waitFor(() => expect(worker.terminated).toBe(true));
    await idle(app);
    worker.print('after');
    await new Promise(resolve => setTimeout(resolve, 100));
    expect(app.repl()).toEqual(['before']);
  });

  test('a new run ends the old worker and shows only its own output', async () => {
    const app = await setUp();
    const old = await app.run('old');
    old.print('old output');

    const next = await app.run('new');
    await vi.waitFor(() => expect(old.terminated).toBe(true));
    old.print('late');
    next.print('new output');
    next.done();

    await app.shows(['new output']);
  });

  test('a run in one workspace leaves the worker of another', async () => {
    const app = await setUp();
    const assessment = await app.run('in the assessment', 'assessment');
    assessment.done();
    await idle(app, 'assessment');

    await app.run('in the playground');

    expect(assessment.terminated).toBe(false);
  });

  test('a run in one workspace leaves the REPL of another showing its output', async () => {
    const app = await setUp();
    const worker = await app.run('in the playground');
    worker.done();
    await idle(app);
    await app.run('in the assessment', 'assessment');

    app.replLine('print(1)');
    await vi.waitFor(() => expect(worker.chunks).toEqual(['print(1)']));
    worker.print('1');
    worker.done();

    await app.shows(['> print(1)', '1']);
    await idle(app);
  });

  test('releases the worker of a session that has been stopped, at the next run', async () => {
    const app = await setUp();
    const stopped = await app.run('in the assessment', 'assessment');
    app.stop('assessment');
    await idle(app, 'assessment');
    vi.mocked(URL.revokeObjectURL).mockClear();

    await app.run('in the playground');

    expect(stopped.terminated).toBe(true);
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });
});

describe('a test case', () => {
  test('runs with the program, and records what it prints', async () => {
    const app = await setUp();
    app.store.dispatch(
      app.SessionActions.updateAssessment({
        id: 1,
        questions: [
          { library: { chapter: 1, language: app.languageId, evaluator: app.evaluatorId } },
        ],
      } as any),
    );
    app.store.dispatch(app.WorkspaceActions.updateCurrentAssessmentId(1, 0));
    app.store.dispatch(
      app.WorkspaceActions.updateWorkspace('assessment', {
        editorTestcases: [{ program: 'print(f(1))', answer: '2', score: 1, type: 'public' } as any],
      }),
    );
    app.store.dispatch(
      app.WorkspaceActions.updateEditorValue('assessment', 0, 'def f(n): return n * 2'),
    );

    app.store.dispatch(app.WorkspaceActions.evalTestcase('assessment', 0));
    const worker = await vi.waitFor(() => {
      const started = app.workers.find(w => w.program !== undefined);
      expect(started).toBeDefined();
      return started!;
    });
    expect(worker.program).toContain('def f(n): return n * 2');
    expect(worker.program).toContain('print(f(1))');
    worker.print('2');
    worker.done();

    await vi.waitFor(() =>
      expect((app.workspace('assessment').editorTestcases[0] as any).result).toBe('2'),
    );
  });
});
