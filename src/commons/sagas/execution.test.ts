/**
 * What running a program does, seen from outside: actions go in, and the store's state and the
 * messages to the worker come out. Only the worker is fake, so these tests do not depend on how the
 * run is organised in between.
 */
import { RunnerStatus } from '@sourceacademy/conductor/types';
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('../../features/conductor/createConductor', () => ({ createConductor: vi.fn() }));
// The browser file system is stood in for by a record of files.
vi.mock('../fileSystem/utils', async importOriginal => ({
  ...(await importOriginal<typeof import('../fileSystem/utils')>()),
  retrieveFilesInWorkspaceAsRecord: vi.fn(async () => ({
    '/playground/main.py': 'import helper',
    '/playground/helper.py': 'x = 1',
  })),
}));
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

  constructor(readonly requestFile: (name: string) => Promise<string | undefined>) {}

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
    { all, fork, takeEvery },
    { default: RemoteExecutionActions },
    { default: RemoteExecutionConductorActions },
    { default: LanguageDirectoryActions },
  ] = await Promise.all([
    import('../../features/conductor/createConductor'),
    import('../application/store'),
    import('./WorkspaceSaga'),
    import('./LanguageDirectorySaga'),
    import('redux-saga/effects'),
    import('../../features/remoteExecution/RemoteExecutionActions'),
    import('../../features/remoteExecutionConductor/RemoteExecutionConductorActions'),
    import('../../features/directory/LanguageDirectoryActions'),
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

  /** What would have been sent to a remote device. */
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

  /** The next worker to receive a program, after those in `before`. */
  const started = (before: FakeWorker[] = []) =>
    vi.waitFor(() => {
      const worker = workers.find(w => w.program !== undefined && !before.includes(w));
      expect(worker).toBeDefined();
      return worker!;
    });

  return {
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

/** An assessment question that runs its test cases under the selected language. */
function openQuestion(app: Awaited<ReturnType<typeof setUp>>, ...programs: string[]) {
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
      editorTestcases: programs.map(
        program => ({ program, answer: '2', score: 1, type: 'public' }) as any,
      ),
    }),
  );
  app.store.dispatch(
    app.WorkspaceActions.updateEditorValue('assessment', 0, 'def f(n): return n * 2'),
  );
}

const testcase = (app: Awaited<ReturnType<typeof setUp>>, index = 0) =>
  app.workspace('assessment').editorTestcases[index] as any;

describe('a test case', () => {
  test('runs with the program, and records what it prints', async () => {
    const app = await setUp();
    openQuestion(app, 'print(f(1))');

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

  test('records its error, by the line in the editor', async () => {
    const app = await setUp();
    openQuestion(app, 'print(f(1))');
    app.store.dispatch(
      app.WorkspaceActions.updateWorkspace('assessment', { programPrependValue: 'a = 1\nb = 2' }),
    );

    app.store.dispatch(app.WorkspaceActions.evalTestcase('assessment', 0));
    const worker = await app.started();
    worker.error({ line: 3, column: 0, message: 'no such name' });
    worker.done();

    await vi.waitFor(() => expect(testcase(app).errors?.[0].location.start.line).toBe(1));
  });
});

describe('running all test cases', () => {
  test('runs the program, then each test case in a worker of its own', async () => {
    const app = await setUp();
    openQuestion(app, 'print(f(1))', 'print(f(2))');

    app.store.dispatch(app.WorkspaceActions.runAllTestcases('assessment'));
    const program = await app.started();
    expect(program.program).toBe('def f(n): return n * 2');
    program.done();
    const first = await app.started([program]);
    expect(first.program).toContain('print(f(1))');
    first.print('2');
    first.done();
    const second = await app.started([program, first]);
    expect(second.program).toContain('print(f(2))');
    second.print('4');
    second.done();

    await vi.waitFor(() => expect(testcase(app, 1).result).toBe('4'));
    expect(testcase(app, 0).result).toBe('2');
    expect(app.store.getState().languageDirectory.selectedEvaluatorId).toBe(app.evaluatorId);
  });

  test('stops at a test case that fails to run', async () => {
    const app = await setUp();
    openQuestion(app, 'boom', 'print(f(2))');

    app.store.dispatch(app.WorkspaceActions.runAllTestcases('assessment'));
    const program = await app.started();
    program.done();
    const first = await app.started([program]);
    first.error({ line: 1, column: 0, message: 'boom' });
    first.done();

    await vi.waitFor(() => expect(testcase(app, 0).errors).toBeDefined());
    await new Promise(resolve => setTimeout(resolve, 200));
    expect(app.workers.filter(w => w.program !== undefined)).toHaveLength(2);
  });
});

describe('what else decides where a program runs', () => {
  test('in folder mode, the worker gets every file, open ones as they are in the editor', async () => {
    const app = await setUp();
    app.store.dispatch(app.WorkspaceActions.setFolderMode('playground', true));
    app.store.dispatch(
      app.WorkspaceActions.addEditorTab(
        'playground',
        '/playground/main.py',
        'import helper  # edited',
      ),
    );
    app.store.dispatch(app.WorkspaceActions.updateActiveEditorTabIndex('playground', 1));

    app.store.dispatch(app.WorkspaceActions.evalEditor('playground'));
    const worker = await app.started();

    expect(worker.program).toBe('import helper  # edited');
    expect(await worker.requestFile('/playground/helper.py')).toBe('x = 1');
  });

  test('with a remote device connected, nothing runs in the browser', async () => {
    const app = await setUp();
    app.store.dispatch(
      app.RemoteExecutionActions.remoteExecUpdateSession({ workspace: 'playground' } as any),
    );

    app.store.dispatch(app.WorkspaceActions.updateEditorValue('playground', 0, 'ev3_beep()'));
    app.store.dispatch(app.WorkspaceActions.evalEditor('playground'));
    app.replLine('ev3_stop()');

    await vi.waitFor(() => expect(app.sentToDevice).toHaveLength(2));
    expect(app.workers.filter(w => w.program !== undefined)).toEqual([]);
  });

  test('after a change of evaluator, a REPL line goes to a new worker', async () => {
    const app = await setUp();
    const worker = await app.run('x = 1');
    worker.done();
    await idle(app);
    const other = app.store
      .getState()
      .languageDirectory.languageMap[app.languageId].evaluators.find(
        e => e.id !== app.evaluatorId,
      )!;

    app.store.dispatch(app.LanguageDirectoryActions.setSelectedEvaluator(other.id));
    app.replLine('x');

    const next = await app.started([worker]);
    expect(next.program).toBe('x');
    await vi.waitFor(() => expect(worker.terminated).toBe(true));
  });

  test('an evaluator that cannot be loaded is reported, and the run ends', async () => {
    const app = await setUp();
    const worker = await app.run('x = 1');
    worker.done();
    await idle(app);
    vi.mocked(fetch).mockImplementation(async () => new Response('', { status: 404 }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const other = app.store
      .getState()
      .languageDirectory.languageMap[app.languageId].evaluators.find(
        e => e.id !== app.evaluatorId,
      )!;

    app.store.dispatch(app.LanguageDirectoryActions.setSelectedEvaluator(other.id));
    app.replLine('x');

    await vi.waitFor(() => expect(app.repl().join()).toContain("can't get evaluator"));
    await idle(app);
  });
});
