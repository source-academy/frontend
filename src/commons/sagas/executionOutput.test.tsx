/**
 * What depends on a program's output, seen as the user sees it: the REPL of the Playground on
 * screen, and the verdicts on test cases. Only the worker and the device are fake, so these tests
 * do not depend on where the output is kept on its way there. The one exception is the REPL of the
 * assessment workspace, which is read through the fixture.
 */
import { cleanup, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { idle, serveEvaluators } from './__fixtures__/executionApp';
import { setUpWithPlayground } from './__fixtures__/executionPages';

vi.mock('../../features/conductor/createConductor', () => ({ createConductor: vi.fn() }));
const device = vi.hoisted(() => ({
  listeners: new Map<string, (...args: unknown[]) => void>(),
}));
vi.mock('@sourceacademy/sling-client', () => ({
  SlingClient: class {
    on(event: string, listener: (...args: unknown[]) => void) {
      device.listeners.set(event, listener);
    }
    once() {}
    connect() {}
    disconnect() {}
  },
}));
vi.mock('../../features/remoteExecution/api', async importOriginal => ({
  ...(await importOriginal<object>()),
  getDeviceWSEndpoint: () => ({ clientNamePrefix: 'c', thingName: 't', endpoint: 'wss://e.test' }),
}));
vi.mock('@blueprintjs/core', async importOriginal => ({
  ...(await importOriginal()),
  // Its first state gives CSS that the test environment rejects.
  Slider: () => null,
}));

vi.setConfig({ testTimeout: 30_000 });

beforeEach(serveEvaluators);
afterEach(cleanup);

type App = Awaited<ReturnType<typeof setUpWithPlayground>>;

async function printing(app: App, ...lines: string[]) {
  const worker = await app.run('program');
  lines.forEach(line => worker.print(line));
  worker.done();
  await idle(app);
  return worker;
}

describe('the REPL', () => {
  test('shows output, then the result, then the output and result of a REPL line', async () => {
    const app = await setUpWithPlayground();
    const worker = await app.run('program');
    worker.print('first');
    worker.print('second');
    worker.result(42);
    worker.done();
    await app.screenShows(['first\nsecond|42']);

    app.replLine('more');
    await vi.waitFor(() => expect(worker.chunks).toEqual(['more']));
    worker.print('third');
    worker.result(43);
    worker.done();

    await app.screenShows(['first\nsecond|42', 'more', 'third|43']);
  });

  test('shows an error below the output that came before it', async () => {
    const app = await setUpWithPlayground();
    const worker = await app.run('program');

    worker.print('before');
    worker.error({ line: 1, column: 0, message: 'boom' });
    worker.done();

    await app.screenShows(['before|Line 1: boom']);
  });

  test('shows many lines, all of them and in order', async () => {
    const app = await setUpWithPlayground();
    const lines = Array.from({ length: 25_000 }, (_, i) => `line ${i}`);

    await printing(app, ...lines);

    await vi.waitFor(() => expect(app.screen().join('\n')).toBe(lines.join('\n')));
  });

  test('keeps what a stopped program printed', async () => {
    const app = await setUpWithPlayground();
    const worker = await app.run('program');
    worker.print('before');
    await app.screenShows(['before']);

    app.stop();
    await idle(app);
    worker.print('after');

    await new Promise(resolve => setTimeout(resolve, 100));
    expect(app.screen()).toEqual(['before']);
  });

  test('is emptied by the next run', async () => {
    const app = await setUpWithPlayground();
    await printing(app, 'old');
    await app.screenShows(['old']);

    await printing(app, 'new');

    await app.screenShows(['new']);
  });

  test('is emptied by its Clear button, and shows what comes after', async () => {
    const app = await setUpWithPlayground();
    const worker = await printing(app, 'old');
    await app.screenShows(['old']);

    fireEvent.click(app.view.getByText('Clear'));
    await app.screenShows([]);

    app.replLine('more');
    await vi.waitFor(() => expect(worker.chunks).toEqual(['more']));
    worker.print('new');
    worker.done();
    await app.screenShows(['more', 'new']);
  });

  test('has what it had when the user comes back to the page', async () => {
    const app = await setUpWithPlayground();
    await printing(app, 'kept');
    await app.screenShows(['kept']);

    await app.goTo('/elsewhere');
    expect(app.screen()).toEqual([]);
    await app.goTo('/playground');

    await app.screenShows(['kept']);
  });

  test('has what a program printed while the user was on another page', async () => {
    const app = await setUpWithPlayground();
    const worker = await app.run('program');

    await app.goTo('/elsewhere');
    worker.print('meanwhile');
    worker.done();
    await idle(app);
    await app.goTo('/playground');

    await app.screenShows(['meanwhile']);
  });

  test('does not show what runs in another workspace', async () => {
    const app = await setUpWithPlayground();
    await printing(app, 'mine');
    await app.screenShows(['mine']);

    const other = await app.run('program', 'assessment');
    other.print('theirs');
    other.done();
    await idle(app, 'assessment');

    await new Promise(resolve => setTimeout(resolve, 100));
    expect(app.screen()).toEqual(['mine']);
  });
});

describe('output from a remote device', () => {
  test('is shown in the REPL', async () => {
    const app = await setUpWithPlayground();
    const [{ default: RemoteExecutionSaga }, { store }] = await Promise.all([
      import('../../features/remoteExecution/RemoteExecutionSaga'),
      import('../application/store'),
    ]);
    // The device's messages go to the application's one store, which here is the test's.
    vi.spyOn(store, 'dispatch').mockImplementation(app.store.dispatch);
    app.store.runSaga(RemoteExecutionSaga);
    app.store.dispatch(
      app.RemoteExecutionActions.remoteExecConnect('playground', { id: 1 } as any),
    );
    await vi.waitFor(() => expect(device.listeners.get('display')).toBeDefined());

    device.listeners.get('display')!('from the robot', 'output');
    device.listeners.get('display')!('and again', 'output');

    await app.screenShows(['from the robot\nand again']);
  });
});

async function withTestcase(app: App, type: 'public' | 'opaque') {
  const [{ default: WorkspaceActions }, { default: SessionActions }] = await Promise.all([
    import('../workspace/WorkspaceActions'),
    import('../application/actions/SessionActions'),
  ]);
  const testcase = { program: 'check()', answer: '42', score: 1, type };
  app.store.dispatch(
    SessionActions.updateAssessment({
      id: 1,
      questions: [{ library: { language: app.languageId, evaluator: app.evaluatorId } }],
    } as any),
  );
  app.store.dispatch(
    WorkspaceActions.updateWorkspace('assessment', {
      currentAssessment: 1,
      currentQuestion: 0,
      editorTestcases: [testcase],
    } as any),
  );
  app.store.dispatch(WorkspaceActions.updateEditorValue('assessment', 0, 'program'));

  const run = async () => {
    const before = app.workers.filter(worker => worker.program !== undefined);
    app.store.dispatch(WorkspaceActions.evalTestcase('assessment', 0));
    return app.started(before);
  };
  const verdict = () => app.store.getState().workspaces.assessment.editorTestcases[0];
  return { run, verdict };
}

describe('a test case', () => {
  test('has as its result the last line that was printed', async () => {
    const app = await setUpWithPlayground();
    const { run, verdict } = await withTestcase(app, 'public');
    const worker = await run();

    worker.print('debugging');
    worker.print('42 ');
    worker.done();

    await vi.waitFor(() => expect(verdict().result).toBe('42'));
    expect(verdict().errors).toBeUndefined();
  });

  test('has as its error that of the program, numbered without the prepend', async () => {
    const app = await setUpWithPlayground();
    const { run, verdict } = await withTestcase(app, 'public');
    const { default: WorkspaceActions } = await import('../workspace/WorkspaceActions');
    app.store.dispatch(
      WorkspaceActions.updateWorkspace('assessment', { programPrependValue: 'a = 1\nb = 2' }),
    );
    const worker = await run();

    worker.error({ line: 3, column: 0, message: 'boom' });
    worker.done();

    await vi.waitFor(() => expect(verdict().errors).toHaveLength(1));
    expect(verdict().errors![0].location.start.line).toBe(1);
    expect(verdict().result).toBeUndefined();
  });

  test('keeps what an opaque one printed out of the REPL', async () => {
    const app = await setUpWithPlayground();
    const before = await app.run('program', 'assessment');
    before.print('mine');
    before.result(1);
    before.done();
    await idle(app, 'assessment');
    await app.shows(['= 1mine'], 'assessment');
    const { run, verdict } = await withTestcase(app, 'opaque');
    const worker = await run();

    worker.print('secret');
    worker.done();

    await vi.waitFor(() => expect(verdict().result).toBe('secret'));
    await app.shows(['= 1mine'], 'assessment');
  });

  test('that prints nothing has no result, whatever was printed before it', async () => {
    const app = await setUpWithPlayground();
    const before = await app.run('program', 'assessment');
    before.print('left over');
    before.done();
    await idle(app, 'assessment');
    const { run, verdict } = await withTestcase(app, 'public');
    const worker = await run();

    worker.done();

    await vi.waitFor(() => expect(verdict().result).toBe(''));
    await app.shows(['left over'], 'assessment');
  });

  test('that Run interrupts fails, even if it had printed the expected value', async () => {
    const app = await setUpWithPlayground();
    const { run, verdict } = await withTestcase(app, 'public');
    const worker = await run();
    worker.print('42');
    await app.shows(['42'], 'assessment');

    app.store.dispatch(app.WorkspaceActions.evalEditor('assessment'));

    await vi.waitFor(() => expect(verdict().errors?.[0].explain()).toBe('Execution interrupted'));
    expect(verdict().result).not.toBe('42');
  });

  test('that Run interrupts during Run all test cases ends the batch', async () => {
    const app = await setUpWithPlayground();
    const { verdict } = await withTestcase(app, 'public');
    const testcase = { answer: '42', score: 1, type: 'public' };
    app.store.dispatch(
      app.WorkspaceActions.updateWorkspace('assessment', {
        editorTestcases: [
          { ...testcase, program: 'first()' },
          { ...testcase, program: 'second()' },
        ],
      } as any),
    );
    app.store.dispatch(app.WorkspaceActions.runAllTestcases('assessment'));
    const editorRun = await app.started();
    editorRun.done();
    await app.started([editorRun]);

    app.store.dispatch(app.WorkspaceActions.evalEditor('assessment'));

    await vi.waitFor(() => expect(verdict().errors).toBeDefined());
    await new Promise(resolve => setTimeout(resolve, 500));
    expect(app.workers.filter(worker => worker.program?.includes('second()'))).toEqual([]);
  });

  test('that is opaque leaves alone what an earlier run left open', async () => {
    const app = await setUpWithPlayground();
    const before = await app.run('program', 'assessment');
    before.print('mine');
    before.done();
    await idle(app, 'assessment');
    const { run, verdict } = await withTestcase(app, 'opaque');
    const worker = await run();

    worker.print('secret');
    worker.done();

    await vi.waitFor(() => expect(verdict().result).toBe('secret'));
    await app.shows(['mine'], 'assessment');
  });

  test('fails on an error that more output follows', async () => {
    const app = await setUpWithPlayground();
    const { run, verdict } = await withTestcase(app, 'public');
    const worker = await run();

    worker.error({ line: 1, column: 0, message: 'boom' });
    worker.print('late');
    worker.done();

    await vi.waitFor(() => expect(verdict().errors).toHaveLength(1));
    expect(verdict().result).toBeUndefined();
  });

  test('is not judged by what the run before it still had to show', async () => {
    const app = await setUpWithPlayground();
    const before = await app.run('program', 'assessment');
    const { run, verdict } = await withTestcase(app, 'public');

    const started = run();
    before.print('left over');
    const worker = await started;
    worker.done();

    await vi.waitFor(() => expect(verdict().result).toBe(''));
    await app.shows(['left over'], 'assessment');
  });
});
