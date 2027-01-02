import { fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { failedChangeMessage } from 'src/commons/api/showApiError';
import { Role } from 'src/commons/application/ApplicationTypes';
import { haveOverviews } from 'src/commons/assessment/__fixtures__/overviewBackend';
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
import { backendWrapper } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import { actions } from 'src/commons/utils/ActionsHelper';
import { showSimpleConfirmDialog } from 'src/commons/utils/DialogHelper';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { Component as CourseLayout } from '../_layout';
import { Component as Teams } from '.';
import { Component as CreateTeam } from './create';
import { Component as EditTeam } from './edit';
import { Component as ImportTeams } from './import';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});
vi.mock('src/commons/utils/DialogHelper', () => ({ showSimpleConfirmDialog: vi.fn() }));
// A button for each option, and what is chosen in words
vi.mock('react-select', () => ({
  default: ({ id, options = [], value, onChange, isMulti }: any) => (
    <div>
      <output data-testid={id}>
        {[value]
          .flat()
          .map((option: any) => option?.label)
          .join()}
      </output>
      {options.map((option: any) => (
        <button
          key={option.label}
          onClick={() => onChange(isMulti ? [...value, option] : option)}
        >{`Choose ${option.label}`}</button>
      ))}
    </div>
  ),
}));
vi.mock('react-drag-drop-files', () => ({
  FileUploader: ({ handleChange }: any) => (
    <button onClick={() => handleChange(new File(['ann,bob,nobody\n'], 'teams.csv'))}>
      Choose file
    </button>
  ),
}));

const LIST = 'GET courses/1/admin/teams';
const STUDENTS = 'GET courses/1/admin/users/teamformation';
const TEAMS_URL = '/courses/1/teamformation';

const team = (teamId: number, name: string, studentIds: number[]) => ({
  teamId,
  assessmentId: 2,
  assessmentName: name,
  assessmentType: 'Missions',
  studentIds,
  studentNames: studentIds.map(id => `Student ${id}`),
});
const ann = { userId: 1, name: 'Ann', username: 'ann' };
const bob = { userId: 2, name: 'Bob', username: 'bob' };

function open(url: string) {
  const router = createMemoryRouter(
    [
      {
        path: '/courses/:courseId',
        element: <CourseLayout />,
        children: [
          { path: 'teamformation', element: <Teams /> },
          { path: 'teamformation/create', element: <CreateTeam /> },
          { path: 'teamformation/edit/:teamId?', element: <EditTeam /> },
          { path: 'teamformation/import', element: <ImportTeams /> },
        ],
      },
    ],
    { initialEntries: [url] },
  );
  render(<RouterProvider router={router} />, { wrapper: backendWrapper() });
  return router;
}

const button = (name: string) => screen.getByRole('button', { name });
const click = async (text: string) => fireEvent.click(await screen.findByText(text));

beforeEach(() => {
  resetBackend();
  vi.mocked(showSimpleConfirmDialog).mockResolvedValue(true);
  haveOverviews({ id: 2, title: 'Runes', maxTeamSize: 2 });
  answer(STUDENTS, { json: [ann, bob] });
  answer('GET courses/1/notifications', { json: [] });
  answer(
    LIST,
    { json: [team(4, 'Before', [1])] },
    { json: [team(4, 'Before', [1]), team(5, 'After', [1, 2])] },
  );
});

const change = () => sentRequests().find(({ request }) => !request.startsWith('GET'));

test('lists the teams', async () => {
  open(TEAMS_URL);

  expect(await screen.findByText('Before')).toBeInTheDocument();
  expect(screen.getByText('Student 1')).toBeInTheDocument();
});

test('a list that cannot be fetched is reported', async () => {
  answer(LIST, { status: 500 });
  open(TEAMS_URL);

  await vi.waitFor(() => expect(warnings()).toHaveLength(1));
});

test('a student requests neither the teams nor the students', async () => {
  store.dispatch(actions.setCourseRegistration({ role: Role.Student }));
  open(TEAMS_URL);
  await settle();

  expect(sent()).not.toContain(LIST);
  expect(sent()).not.toContain(STUDENTS);
});

test.each(['create', 'edit/4', 'import'])('"Back" in %s leads back to the teams', async page => {
  const router = open(`${TEAMS_URL}/${page}`);
  await click('Back');

  expect(router.state.location.pathname).toBe(TEAMS_URL);
});

test.each(['create', 'edit/4', 'import'])(
  '%s cannot be submitted before the students are known',
  async page => {
    answer(STUDENTS, { status: 500 });
    open(`${TEAMS_URL}/${page}`);
    await vi.waitFor(() => expect(warnings()).toHaveLength(1));
    await settle();

    expect(button('Submit')).toBeDisabled();
  },
);

describe('a change', () => {
  const create = async () => {
    const router = open(TEAMS_URL);
    await screen.findByText('Before');
    await click('Create Team');
    await click('Choose Runes');
    await click('Choose Ann');
    await click('Choose Bob');
    await click('Submit');
    return router;
  };

  test('creating a team sends its students, and lists it', async () => {
    const router = await create();

    expect(await screen.findByText('After')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(TEAMS_URL);
    expect(change()).toMatchObject({
      request: 'POST courses/1/admin/teams',
      body: { team: { assessment_id: 2, student_ids: [[ann, bob]] } },
    });
    expect(successes()).toEqual(['Team created successfully']);
  });

  test('editing a team starts with what it is', async () => {
    open(`${TEAMS_URL}/edit/4`);
    await vi.waitFor(() => expect(screen.getByTestId('team-0')).toHaveTextContent('Ann'));
    expect(screen.getByTestId('assessment')).toHaveTextContent('Runes');
    await click('Choose Bob');
    await click('Submit');

    expect(await screen.findByText('After')).toBeInTheDocument();
    expect(change()).toMatchObject({
      request: 'PUT courses/1/admin/teams/4',
      body: { teamId: 4, assessmentId: 2, student_ids: [[ann, bob]] },
    });
    expect(successes()).toEqual(['Team updated successfully']);
  });

  test('deleting a team takes it off the list', async () => {
    answer(LIST, { json: [team(4, 'Before', [1])] }, { json: [] });
    open(TEAMS_URL);
    await screen.findByText('Before');
    fireEvent.click(document.querySelector('[data-icon="trash"]')!.closest('button')!);

    await vi.waitFor(() => expect(screen.queryByText('Before')).toBeNull());
    expect(change()).toMatchObject({ request: 'DELETE courses/1/admin/teams/4' });
    expect(successes()).toEqual(['Team deleted successfully']);
  });

  test('a team is not deleted without confirmation', async () => {
    vi.mocked(showSimpleConfirmDialog).mockResolvedValue(false);
    open(TEAMS_URL);
    await screen.findByText('Before');
    fireEvent.click(document.querySelector('[data-icon="trash"]')!.closest('button')!);
    await settle();

    expect(change()).toBeUndefined();
  });

  test('importing a file sends the students that it names', async () => {
    const router = open(`${TEAMS_URL}/import`);
    await vi.waitFor(() => expect(sent()).toContain(STUDENTS));
    await settle();
    await click('Choose Runes');
    await click('Choose file');
    await click('Submit');

    expect(await screen.findByText('After')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(TEAMS_URL);
    expect(change()).toMatchObject({
      request: 'POST courses/1/admin/teams',
      body: { team: { assessment_id: 2, student_ids: [[ann, bob]] } },
    });
  });

  test('a file that cannot be read is reported', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(Blob.prototype, 'arrayBuffer').mockRejectedValueOnce(new Error('Unreadable'));
    open(`${TEAMS_URL}/import`);
    await vi.waitFor(() => expect(button('Submit')).toBeEnabled());
    await click('Choose Runes');
    await click('Choose file');
    await click('Submit');

    await vi.waitFor(() => expect(warnings()).toEqual([failedChangeMessage]));
    expect(change()).toBeUndefined();
  });

  test('a conflict is told in the words of the backend, and changes nothing', async () => {
    answer('POST courses/1/admin/teams', { status: 409, text: 'Already in a team' });
    await create();

    await vi.waitFor(() => expect(warnings()).toEqual(['Already in a team']));
    await settle();
    expect(successes()).toEqual([]);
    expect(screen.getByText('Before')).toBeInTheDocument();
    expect(screen.queryByText('After')).toBeNull();
  });

  test('keeps the list when it cannot be fetched again', async () => {
    answer(LIST, { json: [team(4, 'Before', [1])] }, { status: 500 });
    await create();

    await vi.waitFor(() => expect(successes()).toHaveLength(1));
    await vi.waitFor(() => expect(warnings()).toHaveLength(1));
    expect(screen.getByText('Before')).toBeInTheDocument();
  });
});
