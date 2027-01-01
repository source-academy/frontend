import { Button } from '@blueprintjs/core';
import { store } from 'src/commons/application/store';
import { assessmentFullPathRegex } from 'src/features/academy/AcademyTypes';

import { actions } from '../utils/ActionsHelper';
import { dismiss, showWarningMessage } from '../utils/notifications/NotificationsHelper';

export const userSessionExpiredNotificationKey = 'userSessionExpired';
export const autoLogoutMessage = 'Please login again';
export const promptReloginMessage = (
  <div>
    User session expired. Please copy your work and{' '}
    <Button
      onClick={() => {
        store.dispatch(actions.logOut());
        dismiss(userSessionExpiredNotificationKey);
      }}
    >
      Relogin
    </Button>
  </div>
);

/** Logs the user out, except in an assessment, where that would lose their work. */
export function expireSession() {
  if (window.location.pathname.match(assessmentFullPathRegex)) {
    showWarningMessage(
      promptReloginMessage,
      -1, // force toast to not timeout
      userSessionExpiredNotificationKey,
    );
  } else {
    store.dispatch(actions.logOut());
    showWarningMessage(autoLogoutMessage, undefined, userSessionExpiredNotificationKey);
  }
}
