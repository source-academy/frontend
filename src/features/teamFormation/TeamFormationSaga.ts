import { call, put, select } from 'redux-saga/effects';
import { showApiError } from 'src/commons/api/showApiError';
import { toResponse } from 'src/commons/api/toResponse';
import SessionActions from 'src/commons/application/actions/SessionActions';
import type { OverallState, Role } from 'src/commons/application/ApplicationTypes';
import type { User } from 'src/commons/application/types/SessionTypes';
import { permissionsFor } from 'src/commons/permissions/permissions';
import { combineSagaHandlers } from 'src/commons/redux/utils';
import { handleResponseError } from 'src/commons/sagas/handleResponseError';
import { actions } from 'src/commons/utils/ActionsHelper';
import { HTTP_STATUS } from 'src/commons/utils/httpStatus';
import { BRIEF_NOTIFICATION_TIMEOUT_MS } from 'src/commons/utils/notifications/notificationConstants';
import {
  showSuccessMessage,
  showWarningMessage,
} from 'src/commons/utils/notifications/NotificationsHelper';

import {
  createTeams,
  deleteTeam,
  getStudents,
  getTeamFormationOverview,
  getTeamFormationOverviews,
  updateTeam,
  uploadTeams,
} from './api';
import type { TeamFormationOverview } from './TeamFormationTypes';

const TeamFormationSaga = combineSagaHandlers({
  [SessionActions.fetchTeamFormationOverview.type]: function* (action) {
    const { assessmentId } = action.payload;

    const teamFormationOverview: TeamFormationOverview | null = yield call(() =>
      getTeamFormationOverview(assessmentId).catch(showApiError),
    );
    if (teamFormationOverview) {
      yield put(actions.updateTeamFormationOverview(teamFormationOverview));
    }
  },
  [SessionActions.fetchTeamFormationOverviews.type]: function* () {
    const role: Role = yield select((state: OverallState) => state.session.role!);
    if (!permissionsFor(role).canManageTeams) {
      return;
    }

    const teamFormationOverviews: TeamFormationOverview[] | null = yield call(() =>
      getTeamFormationOverviews().catch(showApiError),
    );
    if (teamFormationOverviews) {
      yield put(actions.updateTeamFormationOverviews(teamFormationOverviews));
    }
  },
  [SessionActions.fetchStudents.type]: function* () {
    const role: Role = yield select((state: OverallState) => state.session.role!);
    if (!permissionsFor(role).canManageTeams) {
      return;
    }
    const students: User[] | null = yield call(() => getStudents().catch(showApiError));
    if (students) {
      yield put(actions.updateStudents(students));
    }
  },
  [SessionActions.createTeam.type]: function* (action) {
    const { assessment, teams } = action.payload;

    const resp: Response | null = yield call(() => toResponse(createTeams(assessment.id, teams)));
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }
    const teamFormationOverviews: TeamFormationOverview[] | null = yield call(() =>
      getTeamFormationOverviews().catch(showApiError),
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
    const { assessment, file, students } = action.payload;

    const resp: Response | null = yield call(() =>
      toResponse(uploadTeams(assessment.id, file, students)),
    );
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }
    const teamFormationOverviews: TeamFormationOverview[] | null = yield call(() =>
      getTeamFormationOverviews().catch(showApiError),
    );

    yield call(showSuccessMessage, 'Team created successfully', BRIEF_NOTIFICATION_TIMEOUT_MS);
    if (teamFormationOverviews) {
      yield put(actions.updateTeamFormationOverviews(teamFormationOverviews));
    }
  },
  [SessionActions.updateTeam.type]: function* (action) {
    const { teamId, assessment, teams } = action.payload;
    const resp: Response | null = yield call(() =>
      toResponse(updateTeam(assessment.id, teamId, teams)),
    );
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }
    const teamFormationOverviews: TeamFormationOverview[] | null = yield call(() =>
      getTeamFormationOverviews().catch(showApiError),
    );

    yield call(showSuccessMessage, 'Team updated successfully', BRIEF_NOTIFICATION_TIMEOUT_MS);
    if (teamFormationOverviews) {
      yield put(actions.updateTeamFormationOverviews(teamFormationOverviews));
    }
  },
  [SessionActions.deleteTeam.type]: function* (action) {
    const { teamId } = action.payload;

    const resp: Response | null = yield call(() => toResponse(deleteTeam(teamId)));
    if (!resp || !resp.ok) {
      return yield handleResponseError(resp);
    }
    const teamFormationOverviews: TeamFormationOverview[] | null = yield call(() =>
      getTeamFormationOverviews().catch(showApiError),
    );

    yield call(showSuccessMessage, 'Team deleted successfully', BRIEF_NOTIFICATION_TIMEOUT_MS);
    if (teamFormationOverviews) {
      yield put(actions.updateTeamFormationOverviews(teamFormationOverviews));
    }
  },
});

export default TeamFormationSaga;
