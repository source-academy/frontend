import { act, fireEvent, screen, within } from '@testing-library/react';
import { Role } from 'src/commons/application/ApplicationTypes';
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
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { Component as AdminPanel } from './admin-panel';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});
vi.mock('ag-grid-react', async () => ({
  AgGridReact: (await import('src/commons/utils/__fixtures__/AgGridRows')).default,
}));
vi.mock('src/features/adminPanel/subcomponents/AddUserPanel', () => ({
  default: ({ handleAddNewUsersToCourse }: any) => (
    <button
      onClick={() => handleAddNewUsersToCourse([{ username: 'e3', role: 'student' }], 'nusnet')}
    >
      Add
    </button>
  ),
}));

const LIST = 'GET courses/1/admin/users';

const user = (courseRegId: number, name: string | null, role: Role) => ({
  courseRegId,
  course_id: 1,
  name,
  provider: 'nusnet',
  username: `e${courseRegId}`,
  role,
  group: null,
});
const ann = user(5, 'Ann', Role.Admin);
const bob = user(2, 'Bob', Role.Student);

async function openTab(name: string) {
  renderWithBackend(<AdminPanel />);
  await vi.waitFor(() => expect(sent()).toContain(LIST));
  await act(settle);
  await act(async () => fireEvent.click(screen.getByRole('tab', { name })));
}

const row = (text: string) => screen.getByText(text).closest('tr')!;
const roleOf = (text: string) => within(row(text)).getByRole<HTMLSelectElement>('combobox');
const fetches = () => sent().filter(request => request === LIST);
const change = () => sentRequests().find(({ request }) => !request.startsWith('GET'));

beforeEach(() => {
  resetBackend();
  store.dispatch(actions.setCourseRegistration({ role: Role.Admin }));
  answer('GET courses/1/config', { json: { config: {} } });
  answer('GET courses/1/admin/config/assessment_configs', { json: [] });
  answer(LIST, { json: [ann, bob, user(3, null, Role.Staff)] });
});

test('the users are listed with their roles, also before they have logged in', async () => {
  await openTab('Users');

  expect(roleOf('Ann').value).toBe(Role.Admin);
  expect(roleOf('Ann')).toBeDisabled();
  expect(roleOf('Bob').value).toBe(Role.Student);
  expect(row('e3')).toHaveTextContent('(user has yet to log in)');
});

test('a list that cannot be fetched is reported', async () => {
  answer(LIST, { status: 500 });
  await openTab('Users');

  expect(warnings()).toHaveLength(1);
  expect(screen.queryByText('Bob')).toBeNull();
});

describe('a change', () => {
  const promote = () => fireEvent.change(roleOf('Bob'), { target: { value: Role.Staff } });

  test('of a role is sent and shown', async () => {
    answer(LIST, { json: [ann, bob] }, { json: [ann, { ...bob, role: Role.Staff }] });
    await openTab('Users');
    promote();

    await vi.waitFor(() => expect(roleOf('Bob').value).toBe(Role.Staff));
    expect(change()).toMatchObject({
      request: 'PUT courses/1/admin/users/2/role',
      body: { role: Role.Staff },
    });
    expect(successes()).toEqual(['Role updated!']);
  });

  test('that is refused is reported, and fetches nothing', async () => {
    answer('PUT courses/1/admin/users/2/role', { status: 400 });
    await openTab('Users');
    promote();

    await vi.waitFor(() => expect(warnings()).not.toEqual([]));
    await act(settle);
    expect(fetches()).toHaveLength(1);
    expect(successes()).toEqual([]);
    expect(roleOf('Bob').value).toBe(Role.Student);
  });

  test('that removes a user takes them off the list', async () => {
    answer(LIST, { json: [ann, bob] }, { json: [ann] });
    await openTab('Users');
    fireEvent.click(within(row('Bob')).getByRole('button', { name: 'Delete User' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await vi.waitFor(() => expect(screen.queryByText('e2')).toBeNull());
    expect(change()).toMatchObject({ request: 'DELETE courses/1/admin/users/2' });
    expect(successes()).toEqual(['User deleted!']);
  });

  test('that adds users sends them, and fetches the list again', async () => {
    await openTab('Add Users');
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    await vi.waitFor(() => expect(fetches()).toHaveLength(2));
    expect(change()).toMatchObject({
      request: 'PUT courses/1/admin/users',
      body: { users: [{ username: 'e3', role: 'student' }], provider: 'nusnet' },
    });
    await vi.waitFor(() => expect(successes()).toEqual(['Users added!']));
  });

  test('that conflicts is told in the words of the backend', async () => {
    answer('PUT courses/1/admin/users', { status: 409, text: 'Already enrolled' });
    await openTab('Add Users');
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    await vi.waitFor(() => expect(warnings()).toEqual(['Already enrolled']));
    expect(fetches()).toHaveLength(1);
  });
});
