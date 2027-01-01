/**
 * The version history of the pages that have one, used as a user does, with real stores and sagas
 * and only the worker and the server faked.
 */
import { act, cleanup, fireEvent } from '@testing-library/react';
import { serveEvaluators, setUp } from 'src/commons/sagas/__fixtures__/executionApp';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { renderPage } from './__fixtures__/workspacePages';

vi.mock('../features/conductor/createConductor', () => ({ createConductor: vi.fn() }));
vi.mock('@blueprintjs/core', async importOriginal => ({
  ...(await importOriginal()),
  // Its first state gives CSS that the test environment rejects.
  Slider: () => null,
}));

vi.setConfig({ testTimeout: 30_000 });

beforeEach(serveEvaluators);
afterEach(cleanup);

const versions = [
  { id: 2, name: 'newer', inserted_at: '2030-01-02T00:00:00Z', content: { code: 'newer code' } },
  { id: 1, name: 'older', inserted_at: '2030-01-01T00:00:00Z', content: { code: 'older code' } },
];

/** Answers the requests for versions, and notes what was renamed. */
function serveVersions() {
  const renames: { path: string; name: string }[] = [];
  const serveEvaluator = vi.mocked(globalThis.fetch).getMockImplementation()!;
  vi.mocked(globalThis.fetch).mockImplementation(async (input, init) => {
    const path = String(input);
    if (!path.includes('/versions')) {
      return serveEvaluator(input, init);
    }
    if (path.endsWith('/name')) {
      renames.push({ path, name: JSON.parse(String(init?.body)).name });
      return new Response('{}');
    }
    const one = versions.find(version => path.endsWith(`/versions/${version.id}`));
    return new Response(JSON.stringify(one ?? versions));
  });
  return renames;
}

async function open(page: 'assessment' | 'grading') {
  const app = await setUp();
  const renames = serveVersions();
  const [{ store: requestStore }, { default: SessionActions }] = await Promise.all([
    import('src/commons/application/store'),
    import('src/commons/application/actions/SessionActions'),
  ]);
  // The requests take the course and the tokens from the application's own store.
  for (const store of [requestStore, app.store]) {
    store.dispatch(SessionActions.setCourseRegistration({ courseId: 7 }));
    store.dispatch(SessionActions.setTokens({ accessToken: 'a', refreshToken: 'r' }));
  }
  const view = await renderPage(app, page);

  const code = () =>
    (view.container.querySelector('.ace_editor') as any).env.editor.getValue() as string;
  const click = (text: string) => act(async () => fireEvent.click(view.getByText(text)));
  /** The entry of a version in the panel. */
  const entry = (name: string) =>
    view.queryByText(name, { selector: '[role="button"] *' })?.closest('[role="button"]');
  const restore = () => view.getByText('Restore this version').closest('button')!;

  const showHistory = async () => {
    fireEvent.click(await view.findByText('History'));
    await vi.waitFor(() => expect(entry('newer')).toBeTruthy());
  };

  return { ...app, view, renames, code, click, entry, restore, showHistory };
}

describe.each(['assessment', 'grading'] as const)('the version history of the %s page', page => {
  test('lists the versions of the question, with the newest selected', async () => {
    const app = await open(page);

    await app.showHistory();

    expect(app.entry('older')).toBeTruthy();
    await vi.waitFor(() => expect(app.entry('newer')!.getAttribute('aria-pressed')).toBe('true'));
  });

  test('puts the chosen version in the editor on Restore, and closes', async () => {
    const app = await open(page);
    await app.showHistory();

    fireEvent.click(app.entry('older')!);
    await vi.waitFor(() => expect(app.restore().disabled).toBe(false));
    expect(app.entry('older')!.getAttribute('aria-pressed')).toBe('true');
    await app.click('Restore this version');

    await vi.waitFor(() => expect(app.code()).toBe('older code'));
    await vi.waitFor(() => expect(app.view.queryByText('Restore this version')).toBeNull());
  });

  test('renames a version', async () => {
    const app = await open(page);
    await app.showHistory();

    // The name is edited in place, from the moment that it has the focus.
    fireEvent.focus(app.view.getByText('older').parentElement!);
    const input = await app.view.findByDisplayValue('older');
    fireEvent.change(input, { target: { value: 'first try' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await vi.waitFor(() =>
      expect(app.renames).toEqual([
        {
          path: expect.stringContaining('/courses/7/assessments/question/'),
          name: 'first try',
        },
      ]),
    );
    expect(app.entry('first try')).toBeTruthy();
  });

  test('is closed by its close button', async () => {
    const app = await open(page);
    await app.showHistory();

    fireEvent.click(app.view.getByLabelText('Close'));

    await vi.waitFor(() => expect(app.entry('newer')).toBeFalsy());
  });
});

test('the assessment page loads the versions of a question as it opens it', async () => {
  await open('assessment');

  await vi.waitFor(() =>
    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/versions'),
      expect.anything(),
    ),
  );
});
