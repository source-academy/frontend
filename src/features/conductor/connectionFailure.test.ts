import { ConductorConnectionError } from '@sourceacademy/conductor/common';
import { describe, expect, test } from 'vitest';

import { describeConnectionFailure, isLasting } from './connectionFailure';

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
