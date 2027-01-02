import { act, fireEvent, screen, within } from '@testing-library/react';
import { Role } from 'src/commons/application/ApplicationTypes';
import {
  answerOverviews,
  haveOverviews,
  OVERVIEWS,
} from 'src/commons/assessment/__fixtures__/overviewBackend';
import {
  answer,
  resetBackend,
  sent,
  sentRequests,
  settle,
  store,
  successes,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { renderWithBackend } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import { actions } from 'src/commons/utils/ActionsHelper';
import LanguageDirectoryActions from 'src/features/directory/LanguageDirectoryActions';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { Component as GroundControl } from './ground-control';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});
vi.mock('ag-grid-react', async () => ({
  AgGridReact: (await import('src/commons/utils/__fixtures__/AgGridRows')).default,
}));

const CONFIG = 'GET courses/1/config';
const ASSESSMENT = 'courses/1/admin/assessments/5';
const GRADING = 'POST courses/1/admin/grading/5';

const mission = {
  id: 5,
  title: 'Mission One',
  openAt: '2020-01-01T00:00:00.000Z',
  closeAt: '2021-01-01T00:00:00.000Z',
  maxTeamSize: 2,
  isPublished: false,
  isAutosaveEnabled: false,
};

beforeEach(() => {
  resetBackend();
  store.dispatch(actions.setCourseRegistration({ role: Role.Admin }));
  store.dispatch(actions.setCourseConfiguration({ sourceChapter: 1 }));
  store.dispatch(
    actions.setAssessmentConfigurations([{ assessmentConfigId: 3, type: 'Missions' } as any]),
  );
  store.dispatch(
    LanguageDirectoryActions.setLanguages([
      { id: 'source1', name: 'Source §1', evaluators: [] },
      { id: 'source2', name: 'Source §2', evaluators: [] },
    ] as any),
  );
  answer(CONFIG, { json: { config: { sourceChapter: 1 } } });
  haveOverviews(mission);
});

const open = async () => {
  const view = renderWithBackend(<GroundControl />);
  await screen.findByText('Mission One');
  await act(settle);
  return view;
};

/** The button that shows only the given icon. */
const icon = (name: string, scope: ParentNode = document) =>
  scope.querySelector(`[data-icon="${name}"]`)!.closest('button')!;
const press = (element: Element) => act(async () => fireEvent.click(element));
const confirm = () => press(screen.getByRole('button', { name: 'Confirm' }));
const fetches = () => sent().filter(request => request === OVERVIEWS);
const change = () => sentRequests().find(({ request }) => !request.startsWith('GET'));

test('the assessments and the course are fetched on opening, and the assessments on request', async () => {
  await open();
  expect([...sent()].sort()).toEqual([OVERVIEWS, CONFIG]);

  answerOverviews([{ ...mission, title: 'Mission Two' }]);
  await press(screen.getByRole('button', { name: /Refresh assessments/ }));

  expect(await screen.findByText('Mission Two')).toBeInTheDocument();
});

test('assessments that cannot be fetched again stay, and the failure is reported', async () => {
  answer(OVERVIEWS, { status: 500 });
  await open();

  expect(warnings()).toHaveLength(1);
  expect(screen.getByText('Mission One')).toBeInTheDocument();
});

type Change = {
  name: string;
  act: (container: HTMLElement) => Promise<unknown>;
  request: string;
  body?: unknown;
  message: string;
};

const changes: Change[] = [
  {
    name: 'publishing an assessment',
    act: async container => {
      await press(container.querySelector('td input[type="checkbox"]')!);
      await confirm();
    },
    request: `POST ${ASSESSMENT}`,
    body: { isPublished: true },
    message: 'Published successfully!',
  },
  {
    name: 'deleting an assessment',
    act: async () => {
      await press(icon('trash'));
      await confirm();
    },
    request: `DELETE ${ASSESSMENT}`,
    message: 'Deleted successfully!',
  },
  {
    name: 'withdrawing all grading',
    act: async () => {
      await press(icon('cross-circle'));
      await confirm();
    },
    request: `${GRADING}/unpublish_all_grades`,
    message: 'Unpublished all submissons successfully!',
  },
  {
    name: 'releasing all grading',
    act: async () => {
      await press(icon('endorsed'));
      await confirm();
    },
    request: `${GRADING}/publish_all_grades`,
    message: 'Published all graded submissons successfully!',
  },
  {
    name: 'a larger team',
    act: () => press(icon('plus')),
    request: `POST ${ASSESSMENT}`,
    body: { maxTeamSize: 3 },
    message: 'Team size updated successfully!',
  },
  {
    name: 'a smaller team',
    act: () => press(icon('minus')),
    request: `POST ${ASSESSMENT}`,
    body: { maxTeamSize: 1 },
    message: 'Team size updated successfully!',
  },
  {
    name: 'configuring an assessment',
    act: async () => {
      await press(icon('cog'));
      fireEvent.click(screen.getByRole('checkbox', { name: 'Enable autosave' }));
      fireEvent.click(screen.getByRole('checkbox', { name: 'Enable voting features' }));
      await press(screen.getByRole('button', { name: /Save/ }));
    },
    request: `POST ${ASSESSMENT}`,
    body: { hasVotingFeatures: true, hasTokenCounter: false, isAutosaveEnabled: true },
    message: 'Updated successfully!',
  },
  {
    name: 'changing the dates of an assessment',
    act: async container => {
      await press(icon('edit', container));
      await confirm();
    },
    request: `POST ${ASSESSMENT}`,
    body: { openAt: mission.openAt, closeAt: mission.closeAt },
    message: 'Updated successfully!',
  },
];

describe.each(changes)('$name', ({ act: perform, request, body, message }) => {
  test('is sent and announced, and the assessments are fetched again', async () => {
    const { container } = await open();
    await perform(container);

    await vi.waitFor(() => expect(successes()).toEqual([message]));
    await vi.waitFor(() => expect(fetches()).toHaveLength(2));
    expect(change()).toEqual({ request, token: 'access', ...(body !== undefined && { body }) });
    expect(warnings()).toEqual([]);
  });

  test('that is refused is reported, and fetches nothing', async () => {
    answer(request, { status: 409, text: 'Not now' });
    const { container } = await open();
    await perform(container);

    await vi.waitFor(() => expect(warnings()).toEqual(['Not now']));
    await act(settle);
    expect(successes()).toEqual([]);
    expect(fetches()).toHaveLength(1);
  });
});

test('a published assessment can be withdrawn', async () => {
  haveOverviews({ ...mission, isPublished: true });
  const { container } = await open();
  await press(container.querySelector('td input[type="checkbox"]')!);
  await confirm();

  await vi.waitFor(() => expect(successes()).toEqual(['Unpublished successfully!']));
  expect(change()).toMatchObject({ body: { isPublished: false } });
});

test('the entries for a voting are assigned once that is confirmed', async () => {
  haveOverviews({ ...mission, hasVotingFeatures: true });
  await open();
  await press(icon('cog'));
  await press(screen.getByRole('button', { name: /assign entries/i }));
  await press(screen.getByRole('button', { name: /yes|confirm|assign/i }));

  await vi.waitFor(() => expect(successes()).toEqual(['Updated successfully!']));
  expect(change()).toMatchObject({
    request: `POST ${ASSESSMENT}`,
    body: { assignEntriesForVoting: true },
  });
});

describe('uploading an assessment', () => {
  const file = new File(['<xml/>'], 'mission.xml', { type: 'text/xml' });

  const upload = async () => {
    const { container } = await open();
    await press(screen.getByRole('button', { name: /Upload assessment/ }));
    await act(async () => {
      fireEvent.change(container.querySelector('input[type="file"]')!, {
        target: { files: [file] },
      });
    });
    const prompt = (await screen.findByText('mission.xml')).parentElement!;
    fireEvent.click(within(prompt).getByRole('checkbox'));
    await press(screen.getByRole('button', { name: 'Yes' }));
    await press(screen.getByRole('button', { name: /Confirm Upload/ }));
  };

  test.each([
    ['OK', ['Uploaded successfully!']],
    ['Force Update OK', ['Assessment force updated successfully!']],
    ['Skipped', []],
  ])('answered with "%s" fetches the assessments again', async (text, messages) => {
    answer('POST courses/1/admin/assessments', { text });
    await upload();

    await vi.waitFor(() => expect(fetches()).toHaveLength(2));
    expect(successes()).toEqual(messages);
    const { request, body } = change()!;
    expect(request).toBe('POST courses/1/admin/assessments');
    expect(Object.fromEntries(body as FormData)).toMatchObject({
      'assessment[file]': { name: 'mission.xml' },
      forceUpdate: 'true',
      assessmentConfigId: '3',
    });
  });

  test('that is refused is reported, and fetches nothing', async () => {
    answer('POST courses/1/admin/assessments', { status: 400 });
    await upload();

    await vi.waitFor(() => expect(warnings()).not.toEqual([]));
    await act(settle);
    expect(successes()).toEqual([]);
    expect(fetches()).toHaveLength(1);
  });
});

test('the default language changes once that is confirmed', async () => {
  await open();
  await press(screen.getByRole('button', { name: /Source §1/ }));
  await press(screen.getByRole('menuitem', { name: 'Source §2' }));
  await confirm();

  await vi.waitFor(() => expect(change()).toMatchObject({ body: { sourceChapter: 2 } }));
});
