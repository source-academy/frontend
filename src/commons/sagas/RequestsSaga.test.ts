import { beforeEach, describe, expect, test, vi } from 'vitest';

import SessionActions from '../application/actions/SessionActions';
import { store } from '../application/store';
import { postGenerateComments } from './RequestsSaga';

const mocks = vi.hoisted(() => ({ request: vi.fn(), showWarningMessage: vi.fn() }));

vi.mock('../utils/RequestHelper', async importOriginal => ({
  ...(await importOriginal<typeof import('../utils/RequestHelper')>()),
  request: mocks.request,
}));
vi.mock('../utils/notifications/NotificationsHelper', async importOriginal => ({
  ...(await importOriginal<typeof import('../utils/notifications/NotificationsHelper')>()),
  showWarningMessage: mocks.showWarningMessage,
}));

const tokens = { accessToken: 'access', refreshToken: 'refresh' };

describe('postGenerateComments', () => {
  beforeEach(() => {
    store.dispatch(SessionActions.setCourseRegistration({ courseId: 1 }));
    mocks.request.mockReset();
    mocks.showWarningMessage.mockReset();
  });

  test('returns the generated comments and their revision', async () => {
    const body = { comments: ['A', 'B'], responseRevision: 'rev-1' };
    mocks.request.mockResolvedValue(Response.json(body));

    expect(await postGenerateComments(tokens, 1)).toEqual(body);
    expect(mocks.showWarningMessage).not.toHaveBeenCalled();
  });

  test('tells the grader why generation conflicted', async () => {
    mocks.request.mockResolvedValue(new Response('Submission was unsubmitted', { status: 409 }));

    expect(await postGenerateComments(tokens, 1)).toBeNull();
    expect(mocks.showWarningMessage).toHaveBeenCalledWith('Submission was unsubmitted');
  });

  test('falls back to a generic warning when conflict response has no body', async () => {
    mocks.request.mockResolvedValue(new Response('', { status: 409 }));

    expect(await postGenerateComments(tokens, 1)).toBeNull();
    expect(mocks.showWarningMessage).toHaveBeenCalledWith(
      'Could not generate comments due to a conflict.',
    );
  });
});
