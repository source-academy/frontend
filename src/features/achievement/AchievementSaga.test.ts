import { expectSaga } from 'redux-saga-test-plan';
import { describe, test } from 'vitest';

import { Role } from '../../commons/application/ApplicationTypes';
import { actions } from '../../commons/utils/ActionsHelper';
import AchievementActions from './AchievementActions';
import AchievementSaga from './AchievementSaga';
import { EventType } from './AchievementTypes';

const state = { session: { role: Role.Student, enableAchievements: true } };

describe('AchievementSaga', () => {
  test('gathers events into one batch for the goals', () => {
    return expectSaga(AchievementSaga)
      .withState(state)
      .put(actions.handleEvent([[EventType.RUN_CODE]]))
      .dispatch(AchievementActions.addEvent([EventType.RUN_CODE]))
      .silentRun(3500);
  });

  test('ignores events when achievements are off', () => {
    return expectSaga(AchievementSaga)
      .withState({ session: { ...state.session, enableAchievements: false } })
      .not.put.actionType(actions.handleEvent.type)
      .dispatch(AchievementActions.addEvent([EventType.RUN_CODE]))
      .silentRun(3500);
  });
});
