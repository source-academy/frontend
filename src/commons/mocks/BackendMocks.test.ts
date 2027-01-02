import { expectSaga } from 'redux-saga-test-plan';
import { describe, expect, test, vi } from 'vitest';

import SessionActions from '../application/actions/SessionActions';
import { defaultState } from '../application/ApplicationTypes';
import rootReducer from '../application/reducers/RootReducer';
import { mockBackendSaga } from './BackendMocks';

vi.mock('../utils/notifications/NotificationsHelper', () => ({
  showSuccessMessage: vi.fn(),
  showWarningMessage: vi.fn(),
}));

const run = (...actions: { type: string }[]) => {
  let saga = expectSaga(mockBackendSaga).withReducer(rootReducer, defaultState);
  for (const action of actions) {
    saga = saga.dispatch(action);
  }
  return saga.silentRun();
};

describe('mock backend with a frozen store', () => {
  test('still has a saved grade when the grading is fetched again', async () => {
    const { storeState } = await run(
      SessionActions.fetchGrading(1),
      SessionActions.submitGrading(1, 0, 123, 'kept'),
      SessionActions.fetchGrading(1),
    );

    const answer = storeState.session.gradings[1].answers.find((a: any) => a.question.id === 0);
    expect(answer.grade.comments).toBe('kept');
  });
});
