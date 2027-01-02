import { act, fireEvent, screen } from '@testing-library/react';
import { haveOverviews } from 'src/commons/assessment/__fixtures__/overviewBackend';
import {
  answer,
  resetBackend,
  sent,
  sentRequests,
  settle,
  store,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { renderWithBackend } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import WorkspaceActions from 'src/commons/workspace/WorkspaceActions';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import AssessmentWorkspace from './AssessmentWorkspace';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});
vi.mock('src/commons/workspace/Workspace', () => ({
  default: ({ controlBarProps }: any) => controlBarProps.editorButtons,
}));
vi.mock('src/commons/controlBar/AceDiffViewer', () => ({
  default: ({ versionCode }: any) => <pre>{versionCode}</pre>,
}));

// The autosave waits for 3 seconds without a change
const AUTOSAVE_TIMEOUT_MS = 5_000;

const QUESTION = 'courses/1/assessments/question/31';
const LIST = `GET ${QUESTION}/versions`;
const RENAME = `PUT ${QUESTION}/versions/1/name`;
const SAVE = `POST ${QUESTION}/answer`;

const version = (id: number, name: string | null, day = id) => ({
  id,
  name,
  inserted_at: `2030-01-0${day}T00:00:00Z`,
});
const older = version(1, 'older');
const newer = version(2, 'newer');

beforeEach(() => {
  resetBackend();
  haveOverviews({ id: 8, isAutosaveEnabled: true, maxTeamSize: 1 });
  answer('GET courses/1/assessments/8', {
    json: {
      id: 8,
      type: 'Missions',
      title: 'Runes',
      longSummary: '',
      questions: [
        {
          id: 31,
          type: 'programming',
          content: '',
          answer: 'saved;',
          solutionTemplate: '',
          library: { chapter: 1, external: { name: 'NONE', symbols: [] }, globals: {} },
          maxXp: 0,
          xp: 0,
          grader: null,
        },
      ],
    },
  });
  answer(LIST, { json: [newer, older] });
  answer(`${LIST}/1`, { json: { ...older, content: { code: 'older code' } } });
  answer(`${LIST}/2`, { json: { ...newer, content: { code: 'newer code' } } });
});

async function openHistory() {
  renderWithBackend(
    <AssessmentWorkspace
      assessmentId={8}
      questionId={0}
      needsPassword={false}
      notAttempted={false}
      canSave
      fromContestLeaderboard={false}
      assessmentConfiguration={{ type: 'Missions' } as any}
    />,
  );
  fireEvent.click(await screen.findByText('History'));
  await act(settle);
}

const entry = (name: string) =>
  screen.queryByText(name, { selector: '[role="button"] *' })?.closest('[role="button"]');
const select = async (name: string) => {
  fireEvent.click(entry(name)!);
  await act(settle);
};
const rename = async (from: string, to: string) => {
  fireEvent.focus(screen.getByText(from, { selector: '[role="button"] *' }).parentElement!);
  const input = await screen.findByDisplayValue(from);
  fireEvent.change(input, { target: { value: to } });
  fireEvent.keyDown(input, { key: 'Enter' });
  await act(settle);
};
const restoreButton = () => screen.getByRole('button', { name: 'Restore this version' });

test('the newest version is shown first, and another one when it is chosen', async () => {
  await openHistory();
  expect(entry('newer')).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('newer code')).toBeInTheDocument();

  await select('older');
  expect(entry('older')).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('older code')).toBeInTheDocument();
});

test('opening the history does not send an answer that is saved already', async () => {
  await openHistory();

  expect(screen.getByText('Saved')).toBeInTheDocument();
  expect(sent()).not.toContain(SAVE);
});

test('a changed answer is saved when the history is opened, and becomes a version', async () => {
  await openHistory();
  fireEvent.click(screen.getByLabelText('Close'));
  act(() => {
    store.dispatch(WorkspaceActions.updateEditorValue('assessment', 0, 'changed;'));
  });
  answer(LIST, { json: [version(3, 'newest'), newer, older] });
  fireEvent.click(screen.getByText('History'));

  await vi.waitFor(() => expect(entry('newest')).toBeTruthy());
  expect(sentRequests()).toContainEqual(
    expect.objectContaining({ request: SAVE, body: { answer: 'changed;' } }),
  );
});

test('a version whose saving is under way when the history is opened is listed once it is there', async () => {
  await openHistory();
  fireEvent.click(screen.getByLabelText('Close'));
  const saved = Promise.withResolvers<void>();
  answer(SAVE, { after: saved.promise });
  act(() => {
    store.dispatch(WorkspaceActions.updateEditorValue('assessment', 0, 'changed;'));
  });
  await vi.waitFor(() => expect(sent()).toContain(SAVE), AUTOSAVE_TIMEOUT_MS);
  const fetched = sent().filter(request => request === LIST).length;
  fireEvent.click(screen.getByText('History'));
  await vi.waitFor(() =>
    expect(sent().filter(request => request === LIST)).toHaveLength(fetched + 1),
  );
  answer(LIST, { json: [version(3, 'newest'), newer, older] });
  saved.resolve();

  await vi.waitFor(() => expect(entry('newest')).toBeTruthy());
}, 10_000);

test('entries without an id or a date are left out', async () => {
  answer(LIST, { json: [newer, { id: null, inserted_at: null }, { ...older, inserted_at: null }] });
  await openHistory();

  expect(entry('newer')).toBeTruthy();
  expect(entry('older')).toBeFalsy();
});

test('versions that cannot be fetched are reported', async () => {
  answer(LIST, { status: 500 });
  await openHistory();

  expect(screen.getByText(/No versions found/)).toBeInTheDocument();
  expect(warnings()).not.toEqual([]);
});

test.each([
  ['cannot be fetched', { status: 500 }],
  ['comes without code', { json: { ...newer, content: {} } }],
])('a version that %s is reported, and cannot be restored', async (_, reply) => {
  answer(`${LIST}/2`, reply);
  await openHistory();

  expect(warnings()).not.toEqual([]);
  expect(restoreButton()).toBeDisabled();
});

describe('a new name', () => {
  test('is sent and shown', async () => {
    await openHistory();
    answer(LIST, { json: [newer, { ...older, name: 'first try' }] });
    await rename('older', 'first try');

    expect(sentRequests()).toContainEqual({
      request: RENAME,
      token: 'access',
      body: { name: 'first try' },
    });
    expect(entry('first try')).toBeTruthy();
    expect(warnings()).toEqual([]);
  });

  test.each([400, 409])('that is refused with %i gives way to the old one', async status => {
    answer(RENAME, { status });
    await openHistory();
    await rename('older', 'first try');

    expect(entry('older')).toBeTruthy();
    expect(entry('first try')).toBeFalsy();
    expect(warnings()).toContain('Failed to rename version');
  });

  test('that is refused gives way to the old one, also if the versions cannot be fetched again', async () => {
    answer(RENAME, { status: 400 });
    await openHistory();
    answer(LIST, { status: 500 });
    await rename('older', 'first try');

    expect(entry('older')).toBeTruthy();
    expect(entry('first try')).toBeFalsy();
  });
});

describe('a restored version', () => {
  test('is saved, and the version that this makes is named after it', async () => {
    await openHistory();
    await select('older');
    answer(LIST, { json: [version(3, null), newer, older] });
    fireEvent.click(restoreButton());

    const named = `PUT ${QUESTION}/versions/3/name`;
    await vi.waitFor(() => expect(sent()).toContain(named));
    expect(sentRequests()).toContainEqual(
      expect.objectContaining({ request: SAVE, body: { answer: 'older code' } }),
    );
    expect(sentRequests().find(({ request }) => request === named)?.body).toEqual({
      name: 'older-restored',
    });
    const { editorTabs, hasUnsavedChanges } = store.getState().workspaces.assessment;
    expect(editorTabs[0].value).toBe('older code');
    expect(hasUnsavedChanges).toBe(false);
  });

  test('is not confused with the newest version from before it was saved', async () => {
    await openHistory();
    fireEvent.click(screen.getByLabelText('Close'));
    const late = Promise.withResolvers<void>();
    answer(
      LIST,
      { json: [newer, older], after: late.promise },
      { json: [version(3, null), newer, older] },
    );
    fireEvent.click(screen.getByText('History'));
    fireEvent.click(await screen.findByRole('button', { name: 'Restore this version' }));
    await vi.waitFor(() => expect(sent()).toContain(SAVE));
    await act(async () => void setTimeout(late.resolve, 50));

    await vi.waitFor(() => expect(sent().some(request => request.endsWith('/name'))).toBe(true));
    expect(sent().filter(request => request.endsWith('/name'))).toEqual([
      `PUT ${QUESTION}/versions/3/name`,
    ]);
  });

  test('that equals the saved answer makes no version', async () => {
    answer(`${LIST}/2`, { json: { ...newer, content: { code: 'saved;' } } });
    await openHistory();
    fireEvent.click(restoreButton());
    await act(settle);

    expect(sent()).not.toContain(SAVE);
    expect(store.getState().workspaces.assessment.hasUnsavedChanges).toBe(false);
  });

  test.each([
    ['of a team', { maxTeamSize: 2 }],
    ['without autosave', { isAutosaveEnabled: false }],
  ])('%s is left to be saved by hand', async (_, overview) => {
    haveOverviews({ id: 8, isAutosaveEnabled: true, maxTeamSize: 1, ...overview });
    await openHistory();
    fireEvent.click(restoreButton());
    await act(settle);

    const { editorTabs, hasUnsavedChanges } = store.getState().workspaces.assessment;
    expect(editorTabs[0].value).toBe('newer code');
    expect(hasUnsavedChanges).toBe(true);
    expect(sent()).not.toContain(SAVE);
  });

  test('that cannot be saved stays unsaved, and is not named', async () => {
    answer(SAVE, { status: 400 });
    await openHistory();
    fireEvent.click(restoreButton());
    await act(settle);

    expect(store.getState().workspaces.assessment).toMatchObject({
      hasUnsavedChanges: true,
      saveStatus: 'saveFailed',
    });
    expect(sent().filter(request => request.endsWith('/name'))).toEqual([]);
  });
});
