import { call } from 'redux-saga/effects';
import { expectSaga } from 'redux-saga-test-plan';
import { describe, expect, test } from 'vitest';

import AchievementActions from '../../features/achievement/AchievementActions';
import { EventType, GoalType } from '../../features/achievement/AchievementTypes';
import { Role } from '../application/ApplicationTypes';
import { actions } from '../utils/ActionsHelper';
import AchievementSaga from './AchievementSaga';
import * as requests from './RequestsSaga';

const tokens = { accessToken: 'access', refreshToken: 'refresh' };
const state = { session: { ...tokens, role: Role.Student, enableAchievements: true } };

const run = (action: { type: string }, provide: [ReturnType<typeof call>, unknown][] = []) =>
  expectSaga(AchievementSaga).withState(state).provide(provide).dispatch(action);

describe('AchievementSaga', () => {
  const list = [{ uuid: 'a' }] as any[];

  test.each([
    [AchievementActions.getAchievements(), requests.getAchievements, [tokens], 'saveAchievements'],
    [AchievementActions.getOwnGoals(), requests.getOwnGoals, [tokens], 'saveGoals'],
    [AchievementActions.getGoals(2), requests.getGoals, [tokens, 2], 'saveGoals'],
    [AchievementActions.getUsers(), requests.getAllUsers, [tokens], 'saveUsers'],
    [
      AchievementActions.getUserAssessmentOverviews(2),
      requests.getUserAssessmentOverviews,
      [2, tokens],
      'saveUserAssessmentOverviews',
    ],
  ] as const)('stores what %o fetches', async (action, request, args, save) => {
    await run(action, [[call(request as any, ...args), list]])
      .put((AchievementActions as any)[save](list))
      .silentRun();
  });

  test.each([
    [AchievementActions.bulkUpdateAchievements(list), requests.bulkUpdateAchievements, list],
    [AchievementActions.bulkUpdateGoals(list), requests.bulkUpdateGoals, list],
    [AchievementActions.removeAchievement('a'), requests.removeAchievement, 'a'],
    [AchievementActions.removeGoal('g'), requests.removeGoal, 'g'],
    [AchievementActions.updateOwnGoalProgress(list[0]), requests.updateOwnGoalProgress, list[0]],
  ] as const)('sends %o to the backend', async (action, request, payload) => {
    const sent = call(request as any, payload, tokens);
    await run(action, [[sent, { ok: true }]])
      .call(request as any, payload, tokens)
      .silentRun();
  });

  test('refetches the goals of a student after setting their progress', () => {
    const progress = { uuid: 'g', count: 1, targetCount: 1, completed: true };
    return run(AchievementActions.updateGoalProgress(2, progress), [
      [call(requests.updateGoalProgress, 2, progress, tokens), { ok: true }],
    ])
      .put(actions.getGoals(2))
      .silentRun();
  });

  test('gathers events into one batch for the goals', () => {
    return expectSaga(AchievementSaga)
      .withState(state)
      .put(actions.handleEvent([[EventType.RUN_CODE]]))
      .dispatch(AchievementActions.addEvent([EventType.RUN_CODE]))
      .silentRun(3500);
  });

  test('counts an event towards the goals that wait for it', async () => {
    const goal = {
      uuid: 'g',
      text: 'Run',
      achievementUuids: [],
      meta: { type: GoalType.EVENT, eventNames: [EventType.RUN_CODE], targetCount: 2 },
      count: 0,
      targetCount: 2,
      completed: false,
    };
    const { effects } = await expectSaga(AchievementSaga)
      .withState({ ...state, achievement: { achievements: [], goals: [goal] } })
      .provide([
        [call(requests.getAchievements, tokens), []],
        [call(requests.getOwnGoals, tokens), [goal]],
        {
          call(effect, next) {
            return effect.fn === requests.updateOwnGoalProgress ? { ok: true } : next();
          },
        },
      ])
      .dispatch(AchievementActions.handleEvent([[EventType.RUN_CODE], [EventType.ERROR]]))
      .silentRun();

    const sent = effects.call.find(e => e.payload.fn === requests.updateOwnGoalProgress)!;
    expect(sent.payload.args[0]).toMatchObject({ uuid: 'g', count: 1, completed: false });
  });
});
