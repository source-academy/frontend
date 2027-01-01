import { call, put, select } from 'redux-saga/effects';
import SessionActions from 'src/commons/application/actions/SessionActions';
import type { OverallState, Role } from 'src/commons/application/ApplicationTypes';
import type { Tokens, User } from 'src/commons/application/types/SessionTypes';
import { permissionsFor } from 'src/commons/permissions/permissions';
import { combineSagaHandlers } from 'src/commons/redux/utils';
import { selectTokens } from 'src/commons/sagas/BackendSaga';
import {
  deleteTeam,
  getStudents,
  getTeamFormationOverview,
  getTeamFormationOverviews,
  handleResponseError,
  postTeams,
  postUploadTeams,
  putTeams,
} from 'src/commons/sagas/RequestsSaga';
import { actions } from 'src/commons/utils/ActionsHelper';
import { HTTP_STATUS } from 'src/commons/utils/httpStatus';
import { BRIEF_NOTIFICATION_TIMEOUT_MS } from 'src/commons/utils/notifications/notificationConstants';
import {
  showSuccessMessage,
  showWarningMessage,
} from 'src/commons/utils/notifications/NotificationsHelper';

import type { TeamFormationOverview } from './TeamFormationTypes';

const TeamFormationSaga = combineSagaHandlers({
  [SessionActions.fetchTeamFormationOverview.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const { assessmentId } = action.payload;

    const teamFormationOverview: TeamFormationOverview | null = yield call(
      getTeamFormationOverview,
      assessmentId,
      tokens,
    );
    if (teamFormationOverview) {
      yield put(actions.updateTeamFormationOverview(teamFormationOverview));
    }
  },
  [SessionActions.fetchTeamFormationOverviews.type]: function* () {
    const tokens: Tokens = yield selectTokens();

    const role: Role = yield select((state: OverallState) => state.session.role!);
    if (!permissionsFor(role).canManageTeams) {
      return;
    }

    const teamFormationOverviews: TeamFormationOverview[] | null = yield call(
      getTeamFormationOverviews,
      tokens,
    );
    if (teamFormationOverviews) {
      yield put(actions.updateTeamFormationOverviews(teamFormationOverviews));
    }
  },
  [SessionActions.fetchStudents.type]: function* () {
    const tokens: Tokens = yield selectTokens();
    const role: Role = yield select((state: OverallState) => state.session.role!);
    if (!permissionsFor(role).canManageTeams) {
      return;
    }
    const students: User[] | null = yield call(getStudents, tokens);
    if (students) {
      yield put(actions.updateStudents(students));
    }
  },
  [SessionActions.createTeam.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const { assessment, teams } = action.payload;

    const resp: Response | null = yield call(postTeams, assessment.id, teams, tokens);
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }
    const teamFormationOverviews: TeamFormationOverview[] | null = yield call(
      getTeamFormationOverviews,
      tokens,
    );
    if (teamFormationOverviews) {
      yield put(actions.updateTeamFormationOverviews(teamFormationOverviews));
    }
    yield call(showSuccessMessage, 'Team created successfully', BRIEF_NOTIFICATION_TIMEOUT_MS);
    if (resp && resp.status === HTTP_STATUS.CONFLICT) {
      return yield call(showWarningMessage, resp.statusText);
    }
  },
  [SessionActions.bulkUploadTeam.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const { assessment, file, students } = action.payload;

    const resp: Response | null = yield call(
      postUploadTeams,
      assessment.id,
      file,
      students,
      tokens,
    );
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }
    const teamFormationOverviews: TeamFormationOverview[] | null = yield call(
      getTeamFormationOverviews,
      tokens,
    );

    yield call(showSuccessMessage, 'Team created successfully', BRIEF_NOTIFICATION_TIMEOUT_MS);
    if (teamFormationOverviews) {
      yield put(actions.updateTeamFormationOverviews(teamFormationOverviews));
    }
  },
  [SessionActions.updateTeam.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const { teamId, assessment, teams } = action.payload;
    const resp: Response | null = yield call(putTeams, assessment.id, teamId, teams, tokens);
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }
    const teamFormationOverviews: TeamFormationOverview[] | null = yield call(
      getTeamFormationOverviews,
      tokens,
    );

    yield call(showSuccessMessage, 'Team updated successfully', BRIEF_NOTIFICATION_TIMEOUT_MS);
    if (teamFormationOverviews) {
      yield put(actions.updateTeamFormationOverviews(teamFormationOverviews));
    }
  },
  [SessionActions.deleteTeam.type]: function* (action) {
    const tokens: Tokens = yield selectTokens();
    const { teamId } = action.payload;

    const resp: Response | null = yield call(deleteTeam, teamId, tokens);
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }
    const teamFormationOverviews: TeamFormationOverview[] | null = yield call(
      getTeamFormationOverviews,
      tokens,
    );

    yield call(showSuccessMessage, 'Team deleted successfully', BRIEF_NOTIFICATION_TIMEOUT_MS);
    if (teamFormationOverviews) {
      yield put(actions.updateTeamFormationOverviews(teamFormationOverviews));
    }
  },
});

export default TeamFormationSaga;
