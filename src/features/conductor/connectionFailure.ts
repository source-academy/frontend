import { ConductorConnectionError } from '@sourceacademy/conductor/common';

import { dismiss, showDangerMessage } from '../../commons/utils/notifications/NotificationsHelper';

const TOAST_KEY = 'conductor-connection-failure';
const STAYS_UNTIL_DISMISSED = 0;

let reported = false;

export function isConnectionFailure(error: unknown): error is ConductorConnectionError {
  return error instanceof ConductorConnectionError;
}

/** What went wrong and what the learner can do, in a sentence or two. */
export function describeConnectionFailure(error: ConductorConnectionError): string {
  const { localVersion, localMinVersion, remoteVersion, remoteMinVersion } = error.details;
  switch (error.code) {
    case 'CONDUCTOR_PROTOCOL_MISMATCH':
      if (remoteVersion !== undefined && remoteVersion < localMinVersion) {
        return `This language's evaluator is out of date: it speaks protocol ${remoteVersion}, and Source Academy needs ${localMinVersion} or later.`;
      }
      if (remoteMinVersion !== undefined && localVersion < remoteMinVersion) {
        return `This page is out of date: the evaluator needs protocol ${remoteMinVersion} or later, and the page speaks ${localVersion}. Reload the page.`;
      }
      return 'The evaluator and Source Academy speak incompatible protocols.';
    case 'CONDUCTOR_HANDSHAKE_TIMEOUT':
      return 'The evaluator did not answer. It may be out of date, or the network slow. Reload the page to try again.';
    default:
      return `The evaluator and Source Academy could not agree on a connection (${error.code}). Reload the page to try again.`;
  }
}

/**
 * Whether trying the same evaluator again could end differently. A mismatch cannot change before a
 * reload; a timeout can.
 */
export function isLasting(error: ConductorConnectionError): boolean {
  return (
    error.code === 'CONDUCTOR_PROTOCOL_MISMATCH' || error.code === 'CONDUCTOR_INVALID_HANDSHAKE'
  );
}

export function reportConnectionFailure(error: ConductorConnectionError): void {
  const message = `Cannot start the evaluator. ${describeConnectionFailure(error)}`;
  try {
    showDangerMessage(message, STAYS_UNTIL_DISMISSED, TOAST_KEY);
    reported = true;
  } catch {
    // The toaster is created asynchronously; failing to show this must not replace the failure.
    console.error(message);
  }
}

/** The report is about the language that was selected; it goes when another is. */
export function clearConnectionFailureReport(): void {
  if (!reported) {
    return;
  }
  reported = false;
  dismiss(TOAST_KEY);
}
