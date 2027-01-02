import { call, put, select } from 'redux-saga/effects';

import SessionActions from '../application/actions/SessionActions';
import type { OverallState } from '../application/ApplicationTypes';
import type { Tokens } from '../application/types/SessionTypes';
import { combineSagaHandlers } from '../redux/utils';
import { selectTokens } from '../sagas/BackendSaga';
import {
  getNotifications,
  handleResponseError,
  postAcknowledgeNotifications,
} from '../sagas/RequestsSaga';
import { actions } from '../utils/ActionsHelper';
import type { Notification, NotificationFilterFunction } from './NotificationTypes';

const NotificationSaga = combineSagaHandlers({
  [SessionActions.fetchNotifications.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const notifications: Notification[] = yield call(getNotifications, tokens);

    yield put(actions.updateNotifications(notifications));
  },
  [SessionActions.acknowledgeNotifications.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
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

    const resp: Response | null = yield call(postAcknowledgeNotifications, tokens, ids);
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }
  },
});

export default NotificationSaga;
