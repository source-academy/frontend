import { call, delay, put, select } from 'redux-saga/effects';
import AchievementActions from 'src/features/achievement/AchievementActions';

import { showApiError } from '../../commons/api/showApiError';
import type { OverallState } from '../../commons/application/ApplicationTypes';
import { combineSagaHandlers } from '../../commons/redux/utils';
import { actions } from '../../commons/utils/ActionsHelper';
import Constants from '../../commons/utils/Constants';
import { updateGoalProcessed } from './achievementNotifications';
import { type AchievementGoal, EventType } from './AchievementTypes';
import {
  bulkUpdateAchievements,
  bulkUpdateGoals,
  getAchievements,
  getAllUsers,
  getGoals,
  getOwnGoals,
  getUserAssessmentOverviews,
  removeAchievement,
  removeGoal,
  updateGoalProgress,
  updateOwnGoalProgress,
} from './api';
import AchievementInferencer from './utils/AchievementInferencer';
import { goalIncludesEvents, incrementCount } from './utils/EventHandler';

const AchievementSaga = combineSagaHandlers({
  [AchievementActions.bulkUpdateAchievements.type]: function* (action) {
    const achievements = action.payload;
    yield call(() => bulkUpdateAchievements(achievements).catch(showApiError));
  },
  [AchievementActions.bulkUpdateGoals.type]: function* (action) {
    const goals = action.payload;

    yield call(() => bulkUpdateGoals(goals).catch(showApiError));
  },
  [AchievementActions.getAchievements.type]: function* () {
    const achievements = yield call(() => getAchievements().catch(showApiError));

    if (achievements) {
      yield put(actions.saveAchievements(achievements));
    }
  },
  [AchievementActions.getGoals.type]: function* (action) {
    const studentCourseRegId = action.payload;

    const goals = yield call(() => getGoals(studentCourseRegId).catch(showApiError));

    if (goals) {
      yield put(actions.saveGoals(goals));
    }
  },
  [AchievementActions.getOwnGoals.type]: function* () {
    const goals = yield call(() => getOwnGoals().catch(showApiError));

    if (goals) {
      yield put(actions.saveGoals(goals));
    }
  },
  [AchievementActions.getUsers.type]: function* () {
    const users = yield call(() => getAllUsers().catch(showApiError));

    if (users) {
      yield put(actions.saveUsers(users));
    }
  },
  [AchievementActions.removeAchievement.type]: function* (action) {
    const achievement = action.payload;

    yield call(() => removeAchievement(achievement).catch(showApiError));
  },
  [AchievementActions.removeGoal.type]: function* (action) {
    const definition = action.payload;

    yield call(() => removeGoal(definition).catch(showApiError));
  },
  [AchievementActions.updateOwnGoalProgress.type]: function* (action) {
    const progress = action.payload;

    yield call(() => updateOwnGoalProgress(progress).catch(showApiError));
  },
  [AchievementActions.updateGoalProgress.type]: function* (action) {
    const { studentCourseRegId, progress } = action.payload;

    const updated = yield call(() =>
      updateGoalProgress(studentCourseRegId, progress).catch(showApiError),
    );

    if (updated) {
      yield put(actions.getGoals(studentCourseRegId));
      yield call(updateGoalProcessed);
    }
  },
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
    // get the most recent list of achievements
    const backendAchievements = yield call(() => getAchievements().catch(showApiError));
    if (backendAchievements) {
      yield put(actions.saveAchievements(backendAchievements));
    }

    // get the goals and their progress from the backend
    const backendGoals = yield call(() => getOwnGoals().catch(showApiError));
    if (backendGoals) {
      yield put(actions.saveGoals(backendGoals));
    } else {
      // if there are no goals, handling events will do nothing
      return;
    }

    const achievements = yield select((state: OverallState) => state.achievement.achievements);
    const goals = yield select((state: OverallState) => state.achievement.goals);

    const inferencer = new AchievementInferencer(achievements, goals);
    const loggedEvents: EventType[][] = action.payload;

    const updatedGoals = new Set<string>();

    loggedEvents.forEach((events: EventType[]) => {
      const eventGoalUuids = goals
        .filter((goal: AchievementGoal) => goalIncludesEvents(goal, events))
        .map((goal: AchievementGoal) => goal.uuid);
      eventGoalUuids.forEach((uuid: string) => {
        incrementCount(uuid, inferencer);
        updatedGoals.add(uuid);
      });
    });

    for (const uuid of updatedGoals) {
      const sent = yield call(() =>
        updateOwnGoalProgress(inferencer.getGoalProgress(uuid)).catch(showApiError),
      );

      if (!sent) {
        return;
      }
    }
  },
  [AchievementActions.getUserAssessmentOverviews.type]: function* (action) {
    const assessmentOverviews = yield call(() =>
      getUserAssessmentOverviews(action.payload).catch(showApiError),
    );

    if (assessmentOverviews) {
      yield put(actions.saveUserAssessmentOverviews(assessmentOverviews));
    }
  },
});

export default AchievementSaga;
