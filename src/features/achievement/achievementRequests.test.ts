import {
  answer,
  dispatch,
  resetBackend,
  sent,
  sentRequests,
  settle,
  store,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { actions } from 'src/commons/utils/ActionsHelper';
import { queryClient } from 'src/queryClient';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { EventType, GoalType } from './AchievementTypes';
import {
  bulkUpdateAchievements,
  bulkUpdateGoals,
  getAchievements,
  getGoals,
  getOwnGoals,
  removeAchievement,
  removeGoal,
} from './api';
import { achievementQueries } from './queries';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

beforeEach(resetBackend);

const achievementJson = {
  uuid: 'a',
  title: 'First',
  xp: 10,
  isVariableXp: false,
  release: '2027-01-02T00:00:00Z',
  deadline: null,
  isTask: true,
  position: 1,
  prerequisiteUuids: [],
  goalUuids: ['g'],
  cardBackground: null,
  view: { coverImage: null, completionText: null, description: null },
};
const goalJson = (meta: object) => ({
  uuid: 'g',
  text: 'G',
  achievementUuids: ['a'],
  meta,
  type: 'Manual',
  count: 2,
  targetCount: 2,
});

test('achievements have their dates read, and no text where the backend has null', async () => {
  answer('GET courses/1/achievements', { json: [achievementJson] });

  expect(await getAchievements()).toMatchObject([
    {
      uuid: 'a',
      release: new Date('2027-01-02T00:00:00Z'),
      deadline: undefined,
      cardBackground: '',
      view: { coverImage: '', completionText: '', description: '' },
    },
  ]);
});

test.each([
  ['the user', getOwnGoals, 'GET courses/1/self/goals'],
  ['a student', () => getGoals(2), 'GET courses/1/admin/users/2/goals'],
])('the goals of %s have their completion worked out', async (_, get, request) => {
  answer(request, { json: [goalJson({ type: GoalType.MANUAL, targetCount: 2 })] });

  expect(await get()).toMatchObject([
    { uuid: 'g', completed: true, meta: { type: GoalType.MANUAL, targetCount: 2 } },
  ]);
  expect(sent()).toEqual([request]);
});

test('the dates of an event goal are read', async () => {
  const dates = ['release', 'deadline', 'observeFrom', 'observeTo'];
  const all = (value: unknown) => Object.fromEntries(dates.map(date => [date, value]));
  const meta = { type: GoalType.EVENT, eventNames: [EventType.RUN_CODE], targetCount: 1 };
  answer('GET courses/1/self/goals', {
    json: [goalJson({ ...meta, ...all('2027-01-02T00:00:00Z') })],
  });

  expect((await getOwnGoals())[0].meta).toEqual({
    ...meta,
    ...all(new Date('2027-01-02T00:00:00Z')),
  });
});

test.each([
  ['an achievement', () => removeAchievement('a'), 'DELETE courses/1/admin/achievements/a', 'a'],
  ['a goal', () => removeGoal('g'), 'DELETE courses/1/admin/goals/g', 'g'],
])('removing %s names it', async (_, remove, request, uuid) => {
  await remove();
  expect(sentRequests()).toMatchObject([{ request, body: { uuid } }]);
});

const eventGoal = (uuid: string) => ({
  uuid,
  text: uuid,
  achievementUuids: [],
  meta: { type: GoalType.EVENT, eventNames: [EventType.RUN_CODE], targetCount: 2 },
  count: 0,
  targetCount: 2,
});
const ran = actions.handleEvent([[EventType.RUN_CODE], [EventType.ERROR]]);
const fetches = ['GET courses/1/achievements', 'GET courses/1/self/goals'];
const counted = (uuid: string) => ({
  request: `POST courses/1/self/goals/${uuid}/progress`,
  token: 'access',
  body: { progress: { ...eventGoal(uuid), count: 1, completed: false } },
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

  test('that come while others are counted add to what those have saved', async () => {
    answer(
      'GET courses/1/self/goals',
      { json: [eventGoal('g')] },
      { json: [{ ...eventGoal('g'), count: 1 }] },
    );
    store.dispatch(actions.handleEvent([[EventType.RUN_CODE]]));
    await dispatch(actions.handleEvent([[EventType.RUN_CODE]]));
    const progress = sentRequests().filter(({ request }) => request.startsWith('POST'));
    expect(progress.map(({ body }) => body.progress.count)).toEqual([1, 2]);
  });

  test('count for the course where they happened', async () => {
    store.dispatch(ran);
    store.dispatch(actions.setCourseRegistration({ courseId: 2 }));
    await settle();
    expect(sentRequests().slice(2)).toEqual([counted('g'), counted('h')]);
  });

  describe('of one user', () => {
    const logIn = (userId: number) =>
      store.dispatch(actions.setUser({ userId, name: `User ${userId}`, courses: [] } as any));

    beforeEach(() => logIn(1));

    test('that wait do not count for the next', async () => {
      store.dispatch(ran);
      logIn(2);
      await settle();
      expect(sent()).toEqual([]);
    });

    test('that are being counted do not count for the next', async () => {
      const backend = vi.mocked(fetch).getMockImplementation()!;
      vi.mocked(fetch).mockImplementationOnce((...request) => {
        logIn(2);
        return backend(...request);
      });
      await dispatch(ran);
      expect(sent()).toEqual(fetches);
    });
  });

  test('leave behind the goals that were fetched, even if none waits for them', async () => {
    await dispatch(actions.handleEvent([[EventType.ERROR]]));
    expect(sent()).toEqual(fetches);
    expect(queryClient.getQueryData(achievementQueries.goals(1).queryKey)).toMatchObject([
      { uuid: 'g' },
      { uuid: 'h' },
    ]);
  });

  test('stop being sent when the backend refuses one', async () => {
    answer('POST courses/1/self/goals/g/progress', { status: 400 });
    await dispatch(ran);
    expect(sentRequests().slice(2)).toEqual([counted('g')]);
    expect(warnings()).toHaveLength(1);
  });
});

test.each([
  [{ type: GoalType.MANUAL, targetCount: 2 }, 2],
  [{ type: GoalType.ASSESSMENT, assessmentNumber: 1, requiredCompletionFrac: 0.5 }, 1],
] as const)('a goal is saved with its target count: %o', async (meta, targetCount) => {
  await bulkUpdateGoals([{ uuid: 'g', text: 'G', achievementUuids: [], meta }]);
  expect(sentRequests()[0]).toMatchObject({
    request: 'PUT courses/1/admin/goals',
    body: { goals: [{ uuid: 'g', text: 'G', type: meta.type, targetCount, meta }] },
  });
});

test('an achievement is saved with its dates, or null where it has none', async () => {
  await bulkUpdateAchievements([{ uuid: 'a', release: new Date('2027-01-02') } as any]);
  expect(sentRequests()[0]).toMatchObject({
    request: 'PUT courses/1/admin/achievements',
    body: { achievements: [{ uuid: 'a', release: '2027-01-02T00:00:00.000Z', deadline: null }] },
  });
});
