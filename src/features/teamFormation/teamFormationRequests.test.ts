import { Role } from 'src/commons/application/ApplicationTypes';
import {
  answer,
  dispatch,
  resetBackend,
  sent,
  store,
  successes,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { actions } from 'src/commons/utils/ActionsHelper';
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

beforeEach(resetBackend);

const assessment = { id: 2 } as any;
const teams = [[{ label: 'Ann', value: { userId: 1 } }]] as any;
const file = () => new File(['ann\n'], 'teams.csv');
const refused = 'Error while communicating with backend: 400 ';
const LIST = 'GET courses/1/admin/teams';

test.each([
  ['the students', actions.fetchStudents()],
  ['the teams', actions.fetchTeamFormationOverviews(false)],
])('a student does not request %s', async (_, action) => {
  store.dispatch(actions.setCourseRegistration({ role: Role.Student }));
  await dispatch(action);

  expect(sent()).toEqual([]);
});

describe.each([
  ['creating teams', actions.createTeam(assessment, teams), 'POST courses/1/admin/teams'],
  ['changing a team', actions.updateTeam(4, assessment, teams), 'PUT courses/1/admin/teams/4'],
  ['deleting a team', actions.deleteTeam(4), 'DELETE courses/1/admin/teams/4'],
  ['uploading teams', actions.bulkUploadTeam(assessment, file(), []), 'POST courses/1/admin/teams'],
])('%s', (name, action, request) => {
  // The file of an upload is read before anything is sent
  const done = async () => {
    await dispatch(action);
    await vi.waitFor(() => expect(successes().length + warnings().length).toBeGreaterThan(0));
    await dispatch({ type: 'nothing' });
  };

  test.each([
    [400, '', [refused, "Couldn't reach our servers. Are you online?"]],
    [409, 'Taken', ['Taken']],
  ])('answered with %i says so, and nothing else happens', async (status, text, messages) => {
    answer(request, { status, text });
    await done();

    expect(sent()).toEqual([request]);
    expect(warnings()).toEqual(messages);
    expect(successes()).toEqual([]);
  });

  test('is said to have happened even if the teams cannot be fetched again', async () => {
    const before = [{ teamId: 4 }] as any;
    store.dispatch(actions.updateTeamFormationOverviews(before));
    answer(LIST, { status: 400 });
    await done();

    expect(sent()).toEqual([request, LIST]);
    expect(successes()).toHaveLength(1);
    expect(warnings()).toEqual([refused]);
    expect(store.getState().session.teamFormationOverviews).toEqual(before);
  });
});
