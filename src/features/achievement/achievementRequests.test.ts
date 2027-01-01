import {
  answer,
  dispatch,
  resetBackend,
  sent,
  sentRequests,
  store,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import {
  type ChangeCase,
  type FetchCase,
  testChanges,
  testFetches,
} from 'src/commons/sagas/__fixtures__/requestCases';
import { actions } from 'src/commons/utils/ActionsHelper';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { EventType, GoalType } from './AchievementTypes';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

const state = () => store.getState();

beforeEach(resetBackend);

const progress = { uuid: 'g', count: 1, targetCount: 1, completed: true };

const fetched: FetchCase[] = [
  {
    name: 'the users of the achievement pages',
    action: actions.getUsers(),
    request: 'GET courses/1/admin/users',
    json: [{ name: 'Ann', courseRegId: 2, group: 'A', username: 'e1', role: 'student' }],
    stored: () => state().achievement.users,
    expected: [{ name: 'Ann', courseRegId: 2, group: 'A', username: 'e1' }],
  },
  {
    name: 'the assessments of a student',
    action: actions.getUserAssessmentOverviews(2),
    request: 'GET courses/1/admin/users/2/assessments',
    json: [{ id: 1, gradedCount: 1, questionCount: 2 }],
    stored: () => state().achievement.assessmentOverviews,
    expected: [{ id: 1 }],
  },
];

const silent: ChangeCase[] = [
  {
    name: 'saving goal progress',
    action: actions.updateOwnGoalProgress(progress),
    request: 'POST courses/1/self/goals/g/progress',
    body: { progress },
  },
  {
    name: 'saving achievements',
    action: actions.bulkUpdateAchievements([]),
    request: 'PUT courses/1/admin/achievements',
    body: { achievements: [] },
  },
  {
    name: 'saving goals',
    action: actions.bulkUpdateGoals([
      { uuid: 'g', text: 'G', meta: { type: 'Manual', targetCount: 2 } } as any,
    ]),
    request: 'PUT courses/1/admin/goals',
    body: {
      goals: [
        {
          uuid: 'g',
          text: 'G',
          type: 'Manual',
          targetCount: 2,
          meta: { type: 'Manual', targetCount: 2 },
        },
      ],
    },
  },
  {
    name: 'removing an achievement',
    action: actions.removeAchievement('a'),
    request: 'DELETE courses/1/admin/achievements/a',
    body: { uuid: 'a' },
  },
  {
    name: 'removing a goal',
    action: actions.removeGoal('g'),
    request: 'DELETE courses/1/admin/goals/g',
    body: { uuid: 'g' },
  },
];

testFetches(fetched);
testChanges([], silent);

test('achievements are stored with their dates read', async () => {
  answer('GET courses/1/achievements', {
    json: [{ uuid: 'a', release: '2027-01-02T00:00:00Z', deadline: null, view: {} }],
  });
  await dispatch(actions.getAchievements());
  expect(state().achievement.achievements).toMatchObject([
    {
      uuid: 'a',
      title: '',
      release: new Date('2027-01-02T00:00:00Z'),
      deadline: undefined,
      view: { coverImage: '', completionText: '', description: '' },
    },
  ]);
});

test.each([
  ['the user', actions.getOwnGoals(), 'GET courses/1/self/goals', 'own'],
  ['a student', actions.getGoals(2), 'GET courses/1/admin/users/2/goals', 'theirs'],
])(
  'the goals of %s are stored with their completion worked out',
  async (_, action, request, uuid) => {
    answer(request, { json: [{ uuid, meta: { type: 'Manual' }, count: 2, targetCount: 2 }] });
    await dispatch(action);
    expect(sent()).toEqual([request]);
    expect(state().achievement.goals).toMatchObject([{ uuid, text: '', completed: true }]);
  },
);

test('setting the progress of a student fetches their goals again', async () => {
  await dispatch(actions.updateGoalProgress(2, progress));
  expect(sent()).toEqual([
    'POST courses/1/admin/users/2/goals/g/progress',
    'GET courses/1/admin/users/2/goals',
  ]);
});

test.each([
  ['the achievements', actions.getAchievements(), 'GET courses/1/achievements'],
  ['the goals of the user', actions.getOwnGoals(), 'GET courses/1/self/goals'],
  ['the goals of a student', actions.getGoals(2), 'GET courses/1/admin/users/2/goals'],
])('%s stay as they were when the backend fails', async (_, action, request) => {
  const before = state().achievement;
  answer(request, { status: 500 });
  await dispatch(action);
  expect(sent()).toEqual([request]);
  expect(state().achievement).toEqual(before);
  expect(warnings()).toHaveLength(1);
});

test('refused progress of a student is reported, and their goals are not fetched', async () => {
  answer('POST courses/1/admin/users/2/goals/g/progress', { status: 400 });
  await dispatch(actions.updateGoalProgress(2, progress));
  expect(sent()).toEqual(['POST courses/1/admin/users/2/goals/g/progress']);
  expect(warnings()).toHaveLength(1);
});

const eventGoal = (uuid: string) => ({
  uuid,
  text: uuid,
  meta: { type: GoalType.EVENT, eventNames: [EventType.RUN_CODE], targetCount: 2 },
  count: 0,
  targetCount: 2,
});
const ran = actions.handleEvent([[EventType.RUN_CODE], [EventType.ERROR]]);
const fetches = ['GET courses/1/achievements', 'GET courses/1/self/goals'];
const counted = (uuid: string) => ({
  request: `POST courses/1/self/goals/${uuid}/progress`,
  token: 'access',
  // The whole goal goes as its progress
  body: { progress: { ...eventGoal(uuid), achievementUuids: [], count: 1, completed: false } },
});

describe('events', () => {
  beforeEach(() => {
    answer('GET courses/1/achievements', { json: [] });
    answer('GET courses/1/self/goals', { json: [eventGoal('g'), eventGoal('h')] });
  });

  test('are counted towards the goals that wait for them', async () => {
    await dispatch(ran);
    expect(sent().slice(0, 2)).toEqual(fetches);
    expect(sentRequests().slice(2)).toEqual([counted('g'), counted('h')]);
    expect(warnings()).toEqual([]);
  });

  test('are still counted when the achievements cannot be fetched', async () => {
    answer('GET courses/1/achievements', { status: 500 });
    await dispatch(ran);
    expect(sentRequests().slice(2)).toEqual([counted('g'), counted('h')]);
  });

  test('are dropped when the goals cannot be fetched', async () => {
    answer('GET courses/1/self/goals', { status: 500 });
    await dispatch(ran);
    expect(sent()).toEqual(fetches);
  });

  test('stop being sent when the backend refuses one', async () => {
    answer('POST courses/1/self/goals/g/progress', { status: 400 });
    await dispatch(ran);
    expect(sentRequests().slice(2)).toEqual([counted('g')]);
    expect(warnings()).toHaveLength(1);
  });
});

test('an assessment goal is saved with a target of one', async () => {
  const meta = { type: GoalType.ASSESSMENT, assessmentNumber: 'M1', requiredCompletionFrac: 0.5 };
  await dispatch(actions.bulkUpdateGoals([{ uuid: 'g', text: 'G', meta } as any]));
  expect(sentRequests()[0].body.goals).toEqual([
    { uuid: 'g', text: 'G', type: GoalType.ASSESSMENT, targetCount: 1, meta },
  ]);
});

test('an achievement is saved with its dates, or null where it has none', async () => {
  await dispatch(
    actions.bulkUpdateAchievements([{ uuid: 'a', release: new Date('2027-01-02') } as any]),
  );
  expect(sentRequests()[0].body.achievements).toEqual([
    { uuid: 'a', release: '2027-01-02T00:00:00.000Z', deadline: null },
  ]);
});

test('the dates of an event goal are read', async () => {
  const dates = ['release', 'deadline', 'observeFrom', 'observeTo'];
  const meta = Object.fromEntries(dates.map(date => [date, '2027-01-02T00:00:00Z']));
  answer('GET courses/1/self/goals', {
    json: [{ uuid: 'g', meta: { type: GoalType.EVENT, ...meta } }],
  });
  await dispatch(actions.getOwnGoals());
  const read = state().achievement.goals[0].meta;
  expect(read).toMatchObject(
    Object.fromEntries(dates.map(date => [date, new Date('2027-01-02T00:00:00Z')])),
  );
});
