import { call, put } from 'redux-saga/effects';
import type { Tokens } from 'src/commons/application/types/SessionTypes';
import { combineSagaHandlers } from 'src/commons/redux/utils';
import { selectTokens } from 'src/commons/sagas/BackendSaga';
import { getGradingSummary } from 'src/commons/sagas/RequestsSaga';
import { actions } from 'src/commons/utils/ActionsHelper';

import DashboardActions from './DashboardActions';
import type { GradingSummary } from './DashboardTypes';

const DashboardSaga = combineSagaHandlers({
  [DashboardActions.fetchGroupGradingSummary.type]: function* () {
    const tokens: Tokens = yield selectTokens();

    const groupOverviews: GradingSummary | null = yield call(getGradingSummary, tokens);
    if (groupOverviews) {
      yield put(actions.updateGroupGradingSummary(groupOverviews));
    }
  },
});

export default DashboardSaga;
