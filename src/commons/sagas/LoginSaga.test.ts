import { setUser } from '@sentry/react';
import { expectSaga } from 'redux-saga-test-plan';
import { sendToWebview } from 'src/features/vscode/messages';
import { queryClient } from 'src/queryClient';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import CommonsActions from '../application/actions/CommonsActions';
import SessionActions from '../application/actions/SessionActions';
import { computeEndpointUrl } from '../utils/AuthHelper';
import { showWarningMessage } from '../utils/notifications/NotificationsHelper';
import LoginSaga from './LoginSaga';

vi.mock('@sentry/react', () => ({ setUser: vi.fn() }));
vi.mock('src/features/vscode/messages', () => ({
  default: { LoginWithBrowser: (url: string) => ({ url }) },
  sendToWebview: vi.fn(),
}));
vi.mock('../utils/AuthHelper', () => ({ computeEndpointUrl: vi.fn() }));
vi.mock('../utils/notifications/NotificationsHelper', () => ({ showWarningMessage: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(computeEndpointUrl).mockReturnValue('https://login.example/');
});

const login = (isVscode: boolean) =>
  expectSaga(LoginSaga)
    .withState({ vscode: { isVscode } })
    .dispatch(SessionActions.login('provider'))
    .silentRun();

describe('signing in and out', () => {
  test('goes to the page of the provider', async () => {
    const location = window.location;
    Object.defineProperty(window, 'location', { value: { href: '' }, configurable: true });
    try {
      await login(false);

      expect(window.location.href).toBe('https://login.example/');
    } finally {
      Object.defineProperty(window, 'location', { value: location, configurable: true });
    }
  });

  test('asks VS Code to open the browser', async () => {
    await login(true);

    expect(sendToWebview).toHaveBeenCalledWith({ url: 'https://login.example/' });
  });

  test('warns of a provider that does not exist', async () => {
    vi.mocked(computeEndpointUrl).mockReturnValue(undefined);
    await login(false);

    expect(showWarningMessage).toHaveBeenCalledWith(
      'Could not log in; invalid provider name provided.',
    );
    expect(sendToWebview).not.toHaveBeenCalled();
  });

  test('tells the error reports who the user is', async () => {
    await expectSaga(LoginSaga)
      .dispatch(SessionActions.setUser({ userId: 3 } as any))
      .silentRun();

    expect(setUser).toHaveBeenCalledWith({ id: '3' });
  });

  test('forgets what was fetched for the user who leaves', async () => {
    const clear = vi.spyOn(queryClient, 'clear');
    await expectSaga(LoginSaga).dispatch(CommonsActions.logOut()).silentRun();

    expect(clear).toHaveBeenCalled();
    expect(setUser).toHaveBeenCalledWith(null);
  });
});
