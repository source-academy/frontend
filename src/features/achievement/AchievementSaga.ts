import { call, delay, put, select } from 'redux-saga/effects';
import AchievementActions from 'src/features/achievement/AchievementActions';

import type { OverallState } from '../../commons/application/ApplicationTypes';
import { combineSagaHandlers } from '../../commons/redux/utils';
import { actions } from '../../commons/utils/ActionsHelper';
import Constants from '../../commons/utils/Constants';
import { EventType } from './AchievementTypes';
import { countEvents } from './countEvents';

const AchievementSaga = combineSagaHandlers({
  [AchievementActions.addEvent.type]: function* ({ payload: { eventNames, workspaceLocation } }) {
    let loggedEvents: EventType[][] = [];
    let timeoutSet: boolean = false;
    const updateInterval = 3000;

    const role = yield select((state: OverallState) => state.session.role);
    const enableAchievements = yield select(
      (state: OverallState) => state.session.enableAchievements,
    );
    if (role && enableAchievements && !Constants.playgroundOnly) {
      loggedEvents.push(eventNames);

      if (!timeoutSet && role) {
        // make sure that only one action every interval will handleEvent
        timeoutSet = true;
        yield delay(updateInterval);

        timeoutSet = false;
        yield put(actions.handleEvent(loggedEvents));
        loggedEvents = [];
      }
    }
  },
  [AchievementActions.handleEvent.type]: function* (action) {
    const courseId = yield select((state: OverallState) => state.session.courseId);
    yield call(countEvents, courseId, action.payload);
  },
});

export default AchievementSaga;
