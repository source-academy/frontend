import { ConductorConnectionError } from '@sourceacademy/conductor/common';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { dismiss, showDangerMessage } from '../../commons/utils/notifications/NotificationsHelper';
import {
  clearConnectionFailureReport,
  describeConnectionFailure,
  isLasting,
  reportConnectionFailure,
} from './connectionFailure';

vi.mock('../../commons/utils/notifications/NotificationsHelper', () => ({
  dismiss: vi.fn(),
  showDangerMessage: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  clearConnectionFailureReport();
  vi.mocked(dismiss).mockClear();
});

const failure = (
  code: ConductorConnectionError['code'],
  details: Partial<ConductorConnectionError['details']> = {},
) =>
  new ConductorConnectionError(code, code, {
    localRole: 'host',
    localVersion: 1,
    localMinVersion: 1,
    ...details,
  });

describe('describeConnectionFailure', () => {
  test('says that the evaluator is out of date when its protocol is older than the page needs', () => {
    const message = describeConnectionFailure(
      failure('CONDUCTOR_PROTOCOL_MISMATCH', { remoteVersion: 0, remoteMinVersion: 0 }),
    );
    expect(message).toContain('evaluator is out of date');
    expect(message).toContain('protocol 0');
  });

  test('says that the page is out of date, and to reload, when the evaluator needs a newer protocol', () => {
    const message = describeConnectionFailure(
      failure('CONDUCTOR_PROTOCOL_MISMATCH', { remoteVersion: 3, remoteMinVersion: 2 }),
    );
    expect(message).toContain('page is out of date');
    expect(message).toContain('2 or later');
    expect(message).toContain('Reload');
  });

  test('a timeout says that the evaluator did not answer, and to reload', () => {
    const message = describeConnectionFailure(failure('CONDUCTOR_HANDSHAKE_TIMEOUT'));
    expect(message).toContain('did not answer');
    expect(message).toContain('Reload');
  });

  test('any other failure names its code', () => {
    expect(describeConnectionFailure(failure('CONDUCTOR_TRANSPORT_ERROR'))).toContain(
      'CONDUCTOR_TRANSPORT_ERROR',
    );
  });
});

describe('isLasting', () => {
  test('a mismatch and an invalid handshake are, a timeout is not', () => {
    expect(isLasting(failure('CONDUCTOR_PROTOCOL_MISMATCH'))).toBe(true);
    expect(isLasting(failure('CONDUCTOR_INVALID_HANDSHAKE'))).toBe(true);
    expect(isLasting(failure('CONDUCTOR_HANDSHAKE_TIMEOUT'))).toBe(false);
  });
});

describe('the report of a failure', () => {
  const lasting = () => failure('CONDUCTOR_PROTOCOL_MISMATCH');

  test('is dismissed once it has been shown, and not again', () => {
    reportConnectionFailure(lasting());
    clearConnectionFailureReport();
    clearConnectionFailureReport();
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(dismiss).toHaveBeenCalledWith('conductor-connection-failure');
  });

  test('is not dismissed when none was shown, as before the toaster exists', () => {
    clearConnectionFailureReport();
    expect(dismiss).not.toHaveBeenCalled();
  });

  test('that cannot be shown does not throw, and is not dismissed later', () => {
    vi.mocked(showDangerMessage).mockImplementationOnce(() => {
      throw new TypeError("Cannot read properties of undefined (reading 'show')");
    });
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => reportConnectionFailure(lasting())).not.toThrow();
    clearConnectionFailureReport();
    expect(dismiss).not.toHaveBeenCalled();
    expect(logged).toHaveBeenCalled();
  });
});
