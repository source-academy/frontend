import { expectSaga } from 'redux-saga-test-plan';
import * as matchers from 'redux-saga-test-plan/matchers';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import SessionActions from '../application/actions/SessionActions';
import { Role } from '../application/ApplicationTypes';
import { showWarningMessage } from '../utils/notifications/NotificationsHelper';
import BackendSaga from './BackendSaga';
import { getStudents, getTeamFormationOverviews, postGrading } from './RequestsSaga';

const navigate = vi.hoisted(() => vi.fn());
vi.mock('../utils/notifications/NotificationsHelper', () => ({
  showSuccessMessage: vi.fn(),
  showWarningMessage: vi.fn(),
}));

const session = { accessToken: 'access', refreshToken: 'refresh', courseId: 7 };
const stateWithRole = (role: Role) => ({
  session: { ...session, role },
  workspaces: { grading: { currentQuestion: 1 } },
  router: { navigate },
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

  test('cannot submit a grade', async () => {
    await expectSaga(BackendSaga)
      .withState(stateWithRole(Role.Student))
      .provide([[matchers.call.fn(postGrading), null]])
      .call(showWarningMessage, 'Only staff can submit answers.')
      .dispatch(SessionActions.submitGrading(3, 1, 0, ''))
      .silentRun();
  });
});

test('grading and continuing leads to the next question', async () => {
  await expectSaga(BackendSaga)
    .withState(stateWithRole(Role.Student))
    .dispatch(SessionActions.submitGradingAndContinue(3, 1, 0, ''))
    .silentRun();
  expect(navigate).toHaveBeenCalledExactlyOnceWith('/courses/7/grading/3/2');
});
