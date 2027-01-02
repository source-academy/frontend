import { IconNames } from '@blueprintjs/icons';
import { useEffect, useMemo, useState } from 'react';
import SessionActions from 'src/commons/application/actions/SessionActions';
import { useCourseUsersQuery } from 'src/commons/courseUsers/useCourseUsersQuery';
import { useAppDispatch } from 'src/commons/hooks/useAppDispatch';
import { usePermissions } from 'src/commons/hooks/usePermissions';
import { useResponsive } from 'src/commons/hooks/useResponsive';
import { useSession } from 'src/commons/hooks/useSession';
import classes from 'src/styles/AchievementDashboard.module.scss';

import { AchievementContext } from '../AchievementConstants';
import type { AchievementUser } from '../AchievementTypes';
import { FilterStatus } from '../AchievementTypes';
import { useUpdateGoalProgress } from '../hooks/useAchievementMutations';
import {
  useAchievementsQuery,
  useGoalsQuery,
  useStudentAssessmentsQuery,
} from '../hooks/useAchievementQueries';
import AchievementInferencer from '../utils/AchievementInferencer';
import insertFakeAchievements from '../utils/InsertFakeAchievements';
import AchievementFilter from './AchievementFilter';
import AchievementManualEditor from './AchievementManualEditor';
import AchievementOverview from './AchievementOverview';
import AchievementView from './AchievementView';
import { generateAchievementTasks } from './generateAchievementTasks';

function AchievementDashboard() {
  // default nothing selected
  const userIdState = useState<AchievementUser | undefined>(undefined);
  const [selectedUser] = userIdState;
  const { isMobileBreakpoint } = useResponsive();

  const {
    group,
    name,
    assessmentOverviews,
    assessmentConfigurations: assessmentConfigs,
  } = useSession();

  const { canManageAchievements } = usePermissions();

  const courseRegId = selectedUser?.courseRegId;
  const { data: studentAssessments } = useStudentAssessmentsQuery(courseRegId);
  const { data: users = [] } = useCourseUsersQuery();
  const { data: achievements } = useAchievementsQuery();
  const { data: goals } = useGoalsQuery(courseRegId);
  const updateGoalProgress = useUpdateGoalProgress();
  const userAssessmentOverviews = selectedUser ? studentAssessments : assessmentOverviews;
  const inferencer = useMemo(() => {
    const value = new AchievementInferencer(achievements ?? [], goals ?? []);
    if (userAssessmentOverviews && assessmentConfigs) {
      insertFakeAchievements(userAssessmentOverviews, assessmentConfigs, value);
    }
    return value;
  }, [achievements, goals, userAssessmentOverviews, assessmentConfigs]);

  const dispatch = useAppDispatch();
  useEffect(() => {
    if (!selectedUser) {
      dispatch(SessionActions.fetchAssessmentOverviews());
    }
  }, [dispatch, selectedUser]);

  const filterState = useState<FilterStatus>(FilterStatus.ALL);
  const [filterStatus] = filterState;

  /**
   * Marks the achievement uuid that is currently on focus (selected)
   * If an achievement is focused, the cards glow and dashboard displays the AchievementView
   */
  const focusState = useState('');
  const [focusUuid, setFocusUuid] = focusState;
  const [previousUser, setPreviousUser] = useState(selectedUser);

  const hiddenState = useState(false);
  const [seeHidden] = hiddenState;

  // Resets AchievementView when the selected user changes
  if (previousUser !== selectedUser) {
    setPreviousUser(selectedUser);
    setFocusUuid('');
  }

  return (
    <AchievementContext.Provider value={inferencer}>
      <div className={classes['AchievementDashboard']}>
        <AchievementOverview
          name={selectedUser ? selectedUser.name || selectedUser.username : name || 'User'}
          userState={userIdState}
        />
        {canManageAchievements && (
          <AchievementManualEditor
            userState={userIdState}
            hiddenState={hiddenState}
            studio={group || 'Staff'}
            users={users}
            updateGoalProgress={updateGoalProgress}
          />
        )}
        <div
          className={classes[isMobileBreakpoint ? 'achievement-main-mobile' : 'achievement-main']}
        >
          <div className={classes['filter-container']}>
            <AchievementFilter
              filterState={filterState}
              icon={IconNames.GLOBE}
              ownStatus={FilterStatus.ALL}
            />
            <AchievementFilter
              filterState={filterState}
              icon={IconNames.LOCATE}
              ownStatus={FilterStatus.ACTIVE}
            />
            <AchievementFilter
              filterState={filterState}
              icon={IconNames.ENDORSED}
              ownStatus={FilterStatus.COMPLETED}
            />
          </div>

          <ul className={classes['task-container']}>
            {generateAchievementTasks(
              !canManageAchievements || !seeHidden
                ? inferencer.listSortedReleasedTaskUuids()
                : inferencer.listAllSortedAchievementUuids(),
              filterStatus,
              focusState,
            )}
          </ul>

          <div className={classes['view-container']}>
            <AchievementView focusUuid={focusUuid} userState={userIdState} />
          </div>
        </div>
      </div>
    </AchievementContext.Provider>
  );
}

export default AchievementDashboard;
