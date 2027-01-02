import { call, put } from 'redux-saga/effects';

import SessionActions from '../application/actions/SessionActions';
import type { Tokens } from '../application/types/SessionTypes';
import { combineSagaHandlers } from '../redux/utils';
import { selectTokens } from '../sagas/BackendSaga';
import { getTotalXp } from '../sagas/RequestsSaga';
import { actions } from '../utils/ActionsHelper';

const XpSaga = combineSagaHandlers({
  [SessionActions.fetchTotalXp.type]: function* () {
    const tokens: Tokens = yield selectTokens();

    const res: { totalXp: number } = yield call(getTotalXp, tokens);
    if (res) {
      yield put(actions.updateTotalXp(res.totalXp));
    }
  },
  [SessionActions.fetchTotalXpAdmin.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();

    const courseRegId = action.payload;

    const res: { totalXp: number } = yield call(getTotalXp, tokens, courseRegId);
    if (res) {
      yield put(actions.updateTotalXp(res.totalXp));
    }
  },
});

export default XpSaga;
