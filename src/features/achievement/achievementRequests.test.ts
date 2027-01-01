import {
  answer,
  dispatch,
  resetBackend,
  sent,
  store,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import {
  type ChangeCase,
  type FetchCase,
  testChanges,
  testFetches,
} from 'src/commons/sagas/__fixtures__/requestCases';
import { actions } from 'src/commons/utils/ActionsHelper';
import { beforeEach, expect, test, vi } from 'vitest';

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
