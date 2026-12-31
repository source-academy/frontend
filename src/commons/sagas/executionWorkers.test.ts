/**
 * Which worker does what, seen from outside: workers prepared ahead of use, the tool tabs and other
 * plugins that they ask for, and what is left when one is given up. Only the worker is fake.
 */
import { ConductorConnectionError } from '@sourceacademy/conductor/common';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { idle, serveEvaluators, setUp } from './__fixtures__/executionApp';

vi.mock('../../features/conductor/createConductor', () => ({ createConductor: vi.fn() }));
// A plugin from the directory, which puts up a tool tab that says which worker it belongs to.
vi.mock('../../features/conductor/importExternalWebPlugin', () => ({
  importAndRegisterWebPlugin: vi.fn(async (hostPlugin: any, url: string, tabService: any) => {
    hostPlugin.toolTab(url.split('/').pop()!.replace('.js', ''), tabService);
  }),
}));

vi.setConfig({ testTimeout: 30_000 });

beforeEach(serveEvaluators);

type App = Awaited<ReturnType<typeof setUp>>;

/** Makes every worker able to put up a tool tab, and gives the labels of the tabs on screen. */
async function withToolTabs() {
  const app = await setUp();
  const askForTool = async (worker: App['workers'][number], id = 'tool') => {
    worker.hostPlugin.toolTab = (tabId: string, tabService: any) => {
      tabService.registerTab({ id: tabId, label: `worker ${worker.number}`, iconName: 'code' });
      tabService.revealTab(tabId);
    };
    await worker.requestPlugin(id);
  };
  const tabs = () => app.sideContentManager.getTabs('playground').map(tab => tab.label);
  return { ...app, askForTool, tabs };
}

const otherEvaluator = (app: App) =>
  app
    .directory()
    .languageMap[app.languageId].evaluators.find(evaluator => evaluator.id !== app.evaluatorId)!;

const otherLanguage = (app: App) =>
  app.directory().languages.find(language => language.id !== app.languageId)!;

const finish = async (app: App, code: string) => {
  const worker = await app.run(code);
  worker.done();
  await idle(app);
  return worker;
};

/** The newest worker, once there are more than `count`. */
const newWorker = (app: App, count: number) =>
  vi.waitFor(() => {
    expect(app.workers.length).toBeGreaterThan(count);
    return app.workers[app.workers.length - 1];
  });

describe('a worker prepared ahead of use', () => {
  test('is made for the selected evaluator, and the first run uses it', async () => {
    const app = await setUp();

    const worker = await app.run('x = 1');

    expect(worker).toBe(app.workers[0]);
  });

  test('is made after a run, and the next run uses it', async () => {
    const app = await setUp();
    await finish(app, 'x = 1');
    const spare = await newWorker(app, 1);
    expect(spare.program).toBeUndefined();

    const next = await app.run('x = 2');

    expect(next).toBe(spare);
  });

  test('is made anew for another evaluator, while the old one is kept for a change back', async () => {
    const app = await setUp();
    const first = app.workers[0];

    app.store.dispatch(app.LanguageDirectoryActions.setSelectedEvaluator(otherEvaluator(app).id));
    await newWorker(app, 1);
    app.store.dispatch(app.LanguageDirectoryActions.setSelectedEvaluator(app.evaluatorId));
    await new Promise(resolve => setTimeout(resolve, 100));

    expect(app.workers).toHaveLength(2);
    expect(await app.run('x = 1')).toBe(first);
  });

  test('is given up when another language is selected', async () => {
    const app = await setUp();
    const first = app.workers[0];

    app.store.dispatch(app.LanguageDirectoryActions.setSelectedLanguage(otherLanguage(app).id));

    await vi.waitFor(() => expect(first.terminated).toBe(true));
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });
});

describe('a worker that is still being made', () => {
  test('is discarded if another language is selected meanwhile', async () => {
    const app = await setUp();
    let serveSlowOne = () => {};
    vi.mocked(fetch).mockImplementationOnce(
      () =>
        new Promise<Response>(resolve => {
          serveSlowOne = () => resolve(new Response('// evaluator'));
        }),
    );
    app.store.dispatch(app.LanguageDirectoryActions.setSelectedEvaluator(otherEvaluator(app).id));
    app.store.dispatch(app.LanguageDirectoryActions.setSelectedLanguage(otherLanguage(app).id));
    const current = await newWorker(app, 1);

    serveSlowOne();

    const late = await newWorker(app, app.workers.indexOf(current) + 1);
    await vi.waitFor(() => expect(late.terminated).toBe(true));
    expect(current.terminated).toBe(false);
  });
});

describe('a tool tab', () => {
  test('of the selected evaluator is shown', async () => {
    const app = await withToolTabs();

    await app.askForTool(app.workers[0]);

    await vi.waitFor(() => expect(app.tabs()).toEqual(['worker 1']));
  });

  test('of a spare worker does not replace that of the worker that ran', async () => {
    const app = await withToolTabs();
    await app.askForTool(app.workers[0]);
    await finish(app, 'x = 1');

    await app.askForTool(await newWorker(app, 1));

    expect(app.tabs()).toEqual(['worker 1']);
  });

  test('passes to the worker of the next run, and the old worker is given up', async () => {
    const app = await withToolTabs();
    await app.askForTool(app.workers[0]);
    await finish(app, 'x = 1');
    await app.askForTool(await newWorker(app, 1));

    vi.mocked(URL.revokeObjectURL).mockClear();

    await finish(app, 'x = 2');

    expect(app.tabs()).toEqual(['worker 2']);
    // The first worker owns no tab any more, so that run releases it.
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
  });

  test('stays when another evaluator of the language, without one, is selected', async () => {
    const app = await withToolTabs();
    await app.askForTool(app.workers[0]);

    app.store.dispatch(app.LanguageDirectoryActions.setSelectedEvaluator(otherEvaluator(app).id));
    await newWorker(app, 1);
    await finish(app, 'x = 1');

    expect(app.tabs()).toEqual(['worker 1']);
  });

  test('of an evaluator no longer selected does not replace that of the selected one', async () => {
    const app = await withToolTabs();
    app.store.dispatch(app.LanguageDirectoryActions.setSelectedEvaluator(otherEvaluator(app).id));
    await app.askForTool(await newWorker(app, 1));
    await vi.waitFor(() => expect(app.tabs()).toEqual(['worker 2']));

    await app.askForTool(app.workers[0]);

    expect(app.tabs()).toEqual(['worker 2']);
  });

  test('goes even if its worker is already terminated', async () => {
    const app = await withToolTabs();
    await app.askForTool(app.workers[0]);
    await vi.waitFor(() => expect(app.tabs()).toHaveLength(1));
    app.workers[0].conduit.terminate = () => {
      throw new Error('already terminated');
    };

    app.store.dispatch(app.LanguageDirectoryActions.setSelectedLanguage(otherLanguage(app).id));

    await vi.waitFor(() => expect(app.tabs()).toEqual([]));
  });

  test('appears once an evaluator that failed to load is selected again', async () => {
    const app = await withToolTabs();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(fetch).mockImplementationOnce(async () => new Response('', { status: 404 }));
    const select = (id: string) =>
      app.store.dispatch(app.LanguageDirectoryActions.setSelectedEvaluator(id));

    select(otherEvaluator(app).id);
    await new Promise(resolve => setTimeout(resolve, 100));
    select(otherEvaluator(app).id);
    await app.askForTool(await newWorker(app, 1));

    await vi.waitFor(() => expect(app.tabs()).toEqual(['worker 2']));
  });

  test('goes when another language is selected', async () => {
    const app = await withToolTabs();
    await app.askForTool(app.workers[0]);
    await vi.waitFor(() => expect(app.tabs()).toHaveLength(1));

    app.store.dispatch(app.LanguageDirectoryActions.setSelectedLanguage(otherLanguage(app).id));

    await vi.waitFor(() => expect(app.tabs()).toEqual([]));
  });

  test('is that of the evaluator selected last, even if another arrives later', async () => {
    const app = await withToolTabs();
    let serveSlowOne = () => {};
    vi.mocked(fetch).mockImplementationOnce(
      () =>
        new Promise<Response>(resolve => {
          serveSlowOne = () => resolve(new Response('// evaluator'));
        }),
    );

    app.store.dispatch(app.LanguageDirectoryActions.setSelectedEvaluator(otherEvaluator(app).id));
    app.store.dispatch(app.LanguageDirectoryActions.setSelectedEvaluator(app.evaluatorId));
    await app.askForTool(app.workers[0]);
    serveSlowOne();
    await app.askForTool(await newWorker(app, 1), 'other-tool');

    await new Promise(resolve => setTimeout(resolve, 100));
    expect(app.tabs()).toEqual(['worker 1']);
  });
});

describe('autocomplete', () => {
  test('asks a worker that has run nothing, counting the lines of the prepend', async () => {
    const app = await setUp();
    const { eventChannel } = await import('redux-saga');
    const spare = app.workers[0];
    await spare.requestPlugin('__autocomplete_plugin_web');
    spare.plugins.get('__autocomplete_plugin_web').complete.mockImplementation(() =>
      eventChannel(emit => {
        setTimeout(() => emit([{ name: 'secret', meta: 'const', score: 0 }]), 0);
        return () => {};
      }),
    );
    app.store.dispatch(
      app.WorkspaceActions.updateWorkspace('playground', { programPrependValue: 'a = 1\nb = 2' }),
    );
    app.store.dispatch(app.WorkspaceActions.updateEditorValue('playground', 0, 'se'));
    const callback = vi.fn();

    app.store.dispatch(app.WorkspaceActions.promptAutocomplete('playground', 0, 2, callback));

    await vi.waitFor(() => expect(callback).toHaveBeenCalled());
    expect(spare.plugins.get('__autocomplete_plugin_web').complete).toHaveBeenCalledWith(
      'a = 1\nb = 2\nse',
      2,
      2,
    );
    expect(callback.mock.calls[0][1].map((entry: any) => entry.value)).toEqual(['secret']);
    // The worker is still the one that the first run takes.
    expect(await app.run('x = 1')).toBe(spare);
  });

  test('and the other built-in plugins are released with their worker', async () => {
    const app = await setUp();
    const worker = app.workers[0];
    await worker.requestPlugin('__autocomplete_plugin_web');
    await worker.requestPlugin('__editor_commands_plugin_web');

    app.store.dispatch(app.LanguageDirectoryActions.setSelectedLanguage(otherLanguage(app).id));

    await vi.waitFor(() => expect(worker.terminated).toBe(true));
    expect(worker.plugins.get('__autocomplete_plugin_web').dispose).toHaveBeenCalled();
    expect(worker.plugins.get('__editor_commands_plugin_web').dispose).toHaveBeenCalled();
  });
});

describe('a connection that fails', () => {
  const failure = (code: 'CONDUCTOR_PROTOCOL_MISMATCH' | 'CONDUCTOR_HANDSHAKE_TIMEOUT') =>
    new ConductorConnectionError(code, code, {
      localRole: 'host',
      localVersion: 2,
      localMinVersion: 2,
    });

  /**
   * Selects an evaluator whose workers cannot connect, and enters two REPL lines. Gives the number
   * of workers made by each line too.
   */
  async function enterTwoLines(code: Parameters<typeof failure>[0]) {
    const app = await setUp();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    app.connection.next = () => Promise.reject(failure(code));
    app.store.dispatch(app.LanguageDirectoryActions.setSelectedEvaluator(otherEvaluator(app).id));
    await newWorker(app, 1);
    const made: number[] = [];
    for (const line of ['x', 'y']) {
      await new Promise(resolve => setTimeout(resolve, 100));
      const before = app.workers.length;
      app.replLine(line);
      await idle(app);
      await new Promise(resolve => setTimeout(resolve, 100));
      made.push(app.workers.length - before);
    }
    return { ...app, made };
  }

  test('for good is not tried again', async () => {
    const app = await enterTwoLines('CONDUCTOR_PROTOCOL_MISMATCH');

    expect(app.made).toEqual([0, 0]);
    expect(app.workers[1].terminated).toBe(true);
  });

  test('by a timeout is tried again', async () => {
    const app = await enterTwoLines('CONDUCTOR_HANDSHAKE_TIMEOUT');

    expect(app.made).toEqual([1, 1]);
  });

  test('after the handshake releases the worker, and the next run takes another', async () => {
    const app = await setUp();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const first = app.workers[0];
    await vi.waitFor(() => expect(first.conduit).toBeDefined());
    await new Promise(resolve => setTimeout(resolve, 100));

    first.disconnect(failure('CONDUCTOR_HANDSHAKE_TIMEOUT'));

    expect(first.terminated).toBe(true);
    expect(await app.run('x = 1')).not.toBe(first);
  });
});
