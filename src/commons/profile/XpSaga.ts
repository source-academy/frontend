import { call, put } from 'redux-saga/effects';

import { showApiError } from '../api/showApiError';
import SessionActions from '../application/actions/SessionActions';
import { combineSagaHandlers } from '../redux/utils';
import { actions } from '../utils/ActionsHelper';
import { getTotalXp } from './api';

const XpSaga = combineSagaHandlers({
  [SessionActions.fetchTotalXp.type]: function* () {
    const res: { totalXp: number } | null = yield call(() => getTotalXp().catch(showApiError));
    if (res) {
      yield put(actions.updateTotalXp(res.totalXp));
    }
  },
  [SessionActions.fetchTotalXpAdmin.type]: function* (action) {
    const courseRegId = action.payload;

    const res: { totalXp: number } | null = yield call(() =>
      getTotalXp(courseRegId).catch(showApiError),
    );
    if (res) {
      yield put(actions.updateTotalXp(res.totalXp));
    }
  },
});

export default XpSaga;
