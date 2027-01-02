import type { SagaIterator } from 'redux-saga';
import { all, fork } from 'redux-saga/effects';
import AdminPanelSaga from 'src/features/adminPanel/AdminPanelSaga';
import AssessmentsSaga from 'src/features/assessments/AssessmentsSaga';
import DashboardSaga from 'src/features/dashboard/DashboardSaga';
import GradingSaga from 'src/features/grading/GradingSaga';
import GroundControlSaga from 'src/features/groundControl/GroundControlSaga';
import LeaderboardSaga from 'src/features/leaderboard/LeaderboardSaga';
import RemoteExecutionSaga from 'src/features/remoteExecution/RemoteExecutionSaga';
import RemoteExecutionConductorSaga from 'src/features/remoteExecutionConductor/RemoteExecutionConductorSaga';
import TeamFormationSaga from 'src/features/teamFormation/TeamFormationSaga';

import AchievementSaga from '../../features/achievement/AchievementSaga';
import SessionSaga from '../auth/SessionSaga';
import { mockBackendSaga } from '../mocks/BackendMocks';
import NotificationSaga from '../notifications/NotificationSaga';
import XpSaga from '../profile/XpSaga';
import Constants from '../utils/Constants';
import FeatureFlagSaga from './FeatureFlagSaga';
import GitHubPersistenceSaga from './GitHubPersistenceSaga';
import LanguageDirectorySaga from './LanguageDirectorySaga';
import LoginSaga from './LoginSaga';
import PersistenceSaga from './PersistenceSaga';
import PlaygroundSaga from './PlaygroundSaga';
import PluginDirectorySaga from './PluginDirectorySaga';
import WorkspaceSaga from './WorkspaceSaga';
import { watchAutoSave, watchSavingStatus } from './WorkspaceSaga/helpers/versionHistory';

export default function* MainSaga(): SagaIterator {
  yield all([
    fork(Constants.useBackend ? SessionSaga : mockBackendSaga),
    // Without a backend, the mock saga stands in for some of these, and the other actions do nothing
    ...(Constants.useBackend
      ? [
          fork(AdminPanelSaga),
          fork(AssessmentsSaga),
          fork(DashboardSaga),
          fork(GradingSaga),
          fork(GroundControlSaga),
          fork(NotificationSaga),
          fork(TeamFormationSaga),
          fork(XpSaga),
        ]
      : []),
    fork(WorkspaceSaga),
    fork(LoginSaga),
    fork(PlaygroundSaga),
    fork(AchievementSaga),
    fork(LeaderboardSaga),
    fork(PersistenceSaga),
    fork(GitHubPersistenceSaga),
    fork(RemoteExecutionSaga),
    fork(RemoteExecutionConductorSaga),
    fork(FeatureFlagSaga),
    fork(LanguageDirectorySaga),
    fork(PluginDirectorySaga),
    fork(watchAutoSave),
    fork(watchSavingStatus),
  ]);
}
