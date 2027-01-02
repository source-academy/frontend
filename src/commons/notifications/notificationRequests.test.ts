import {
  answer,
  dispatch,
  resetBackend,
  sent,
  store,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { actions } from 'src/commons/utils/ActionsHelper';
import { beforeEach, expect, test, vi } from 'vitest';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

beforeEach(resetBackend);

const LIST = 'GET courses/1/notifications';
const ACKNOWLEDGE = 'POST courses/1/notifications/acknowledge';

test('notifications are stored with what their assessment says of them', async () => {
  answer(LIST, {
    json: [
      { id: 1, type: 'new', assessment_id: 2, assessment: { type: 'Quests', title: 'One' } },
      { id: 3, type: 'new', assessment_id: null, submission_id: 4 },
    ],
  });
  await dispatch(actions.fetchNotifications());

  expect(store.getState().session.notifications).toEqual([
    { id: 1, type: 'new', assessment_id: 2, assessment_type: 'Quests', assessment_title: 'One' },
    { id: 3, type: 'new', submission_id: 4 },
  ]);
});

test('notifications that cannot be fetched leave the list empty', async () => {
  store.dispatch(actions.updateNotifications([{ id: 1 } as any]));
  answer(LIST, { status: 500 });
  await dispatch(actions.fetchNotifications());

  expect(store.getState().session.notifications).toEqual([]);
  expect(warnings()).not.toEqual([]);
});

test('a refused acknowledgement is reported, and the notification stays dismissed', async () => {
  store.dispatch(actions.updateNotifications([{ id: 1 } as any]));
  answer(ACKNOWLEDGE, { status: 400 });
  await dispatch(actions.acknowledgeNotifications());

  expect(warnings()).not.toEqual([]);
  expect(store.getState().session.notifications).toEqual([]);
});

test('nothing is sent when there is nothing to acknowledge', async () => {
  await dispatch(actions.acknowledgeNotifications());

  expect(sent()).toEqual([]);
});
