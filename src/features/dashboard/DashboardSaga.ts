import { call, put } from 'redux-saga/effects';
import { showApiError } from 'src/commons/api/showApiError';
import { combineSagaHandlers } from 'src/commons/redux/utils';
import { actions } from 'src/commons/utils/ActionsHelper';

import { getGradingSummary } from './api';
import DashboardActions from './DashboardActions';
import type { GradingSummary } from './DashboardTypes';

const DashboardSaga = combineSagaHandlers({
  [DashboardActions.fetchGroupGradingSummary.type]: function* () {
    const groupOverviews: GradingSummary | null = yield call(() =>
      getGradingSummary().catch(showApiError),
    );
    if (groupOverviews) {
      yield put(actions.updateGroupGradingSummary(groupOverviews));
    }
  },
});

export default DashboardSaga;
