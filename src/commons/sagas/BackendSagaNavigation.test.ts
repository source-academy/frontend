import { expectSaga } from 'redux-saga-test-plan';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import SessionActions from '../application/actions/SessionActions';
import { Role } from '../application/ApplicationTypes';
import BackendSaga from './BackendSaga';
import { getStudents, getTeamFormationOverviews } from './RequestsSaga';

const session = { accessToken: 'access', refreshToken: 'refresh', courseId: 7 };
const stateWithRole = (role: Role) => ({
  session: { ...session, role },
});

beforeEach(() => vi.clearAllMocks());

describe('a student', () => {
  test.each([
    ['students', SessionActions.fetchStudents(), getStudents],
    ['teams', SessionActions.fetchTeamFormationOverviews(false), getTeamFormationOverviews],
  ])('does not request the %s', async (_, action, request) => {
    const { effects } = await expectSaga(BackendSaga)
      .withState(stateWithRole(Role.Student))
      .dispatch(action)
      .silentRun();
    expect(effects.call?.some(effect => effect.payload.fn === request)).toBeFalsy();
  });
});
