import { call, put, select } from 'redux-saga/effects';

import { showApiError } from '../api/showApiError';
import { toResponse } from '../api/toResponse';
import SessionActions from '../application/actions/SessionActions';
import type { OverallState } from '../application/ApplicationTypes';
import { combineSagaHandlers } from '../redux/utils';
import { handleResponseError } from '../sagas/handleResponseError';
import { actions } from '../utils/ActionsHelper';
import { acknowledgeNotifications, getNotifications } from './api';
import type { Notification, NotificationFilterFunction } from './NotificationTypes';

const NotificationSaga = combineSagaHandlers({
  [SessionActions.fetchNotifications.type]: function* (action) {
    const notifications: Notification[] | null = yield call(() =>
      getNotifications().catch(showApiError),
    );

    yield put(actions.updateNotifications(notifications ?? []));
  },
  [SessionActions.acknowledgeNotifications.type]: function* (action) {
    const notificationFilter: NotificationFilterFunction | undefined = action.payload.withFilter;
    const notifications: Notification[] = yield select(
      (state: OverallState) => state.session.notifications,
    );

    let notificationsToAcknowledge = notifications;

    if (notificationFilter) {
      notificationsToAcknowledge = notificationFilter(notifications);
    }

    if (notificationsToAcknowledge.length === 0) {
      return;
    }

    const ids = notificationsToAcknowledge.map(n => n.id);
    const newNotifications: Notification[] = notifications.filter(
      notification => !ids.includes(notification.id),
    );

    yield put(actions.updateNotifications(newNotifications));

    const resp: Response | null = yield call(() => toResponse(acknowledgeNotifications(ids)));
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }
  },
});

export default NotificationSaga;
