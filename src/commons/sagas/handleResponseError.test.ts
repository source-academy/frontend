import { expectSaga } from 'redux-saga-test-plan';
import { describe, test, vi } from 'vitest';

import { showWarningMessage } from '../utils/notifications/NotificationsHelper';
import { handleResponseError } from './handleResponseError';

vi.mock('../utils/notifications/NotificationsHelper', () => ({ showWarningMessage: vi.fn() }));

const long = 'x'.repeat(101);

describe('a failed request is reported', () => {
  test.each([
    ['without a reply', null, "Couldn't reach our servers. Are you online?"],
    ['in the words of the backend', new Response('Locked', { status: 409 }), 'Locked'],
    [
      'by its status when the reply is long',
      new Response(long, { status: 500 }),
      'Something went wrong (got 500 response)',
    ],
  ])('%s', async (_, response, message) => {
    await expectSaga(handleResponseError, response).call(showWarningMessage, message).run();
  });
});
