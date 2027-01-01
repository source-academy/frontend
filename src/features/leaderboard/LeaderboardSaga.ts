import { call, put } from 'redux-saga/effects';
import { showApiError } from 'src/commons/api/showApiError';
import { combineSagaHandlers } from 'src/commons/redux/utils';
import { actions } from 'src/commons/utils/ActionsHelper';

import {
  getAllContests,
  getContestPopularVoteLeaderboard,
  getContestScoreLeaderboard,
  getOverallLeaderboardXP,
} from './api';
import LeaderboardActions from './LeaderboardActions';

const LeaderboardSaga = combineSagaHandlers({
  [LeaderboardActions.getOverallLeaderboardXP.type]: function* (action) {
    const { page, pageSize } = action.payload;

    const paginatedUsersXp = yield call(() =>
      getOverallLeaderboardXP(page, pageSize).catch(showApiError),
    );

    if (paginatedUsersXp) {
      yield put(actions.saveOverallLeaderboardXP(paginatedUsersXp));
    }
  },

  [LeaderboardActions.getAllContestScores.type]: function* (action) {
    const { assessmentId, visibleEntries } = action.payload;

    const contestScores = yield call(() =>
      getContestScoreLeaderboard(assessmentId, visibleEntries).catch(showApiError),
    );

    if (contestScores) {
      yield put(actions.saveAllContestScores(contestScores));
    }
  },

  [LeaderboardActions.getAllContestPopularVotes.type]: function* (action) {
    const { assessmentId, visibleEntries } = action.payload;

    const contestPopularVotes = yield call(() =>
      getContestPopularVoteLeaderboard(assessmentId, visibleEntries).catch(showApiError),
    );
    if (contestPopularVotes) {
      yield put(actions.saveAllContestPopularVotes(contestPopularVotes));
    }
  },

  [LeaderboardActions.getContests.type]: function* () {
    const contests = yield call(() => getAllContests().catch(showApiError));

    if (contests) {
      yield put(actions.saveContests(contests));
    }
  },
});

export default LeaderboardSaga;
