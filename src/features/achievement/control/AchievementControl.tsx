import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import NavigationPrompt from 'src/commons/navigation/NavigationPrompt';
import classes from 'src/styles/AchievementControl.module.scss';

import { AchievementContext } from '../AchievementConstants';
import { AchievementDraftContext } from '../AchievementDraftContext';
import type { AchievementGoal, AchievementItem } from '../AchievementTypes';
import { usePublishAchievements } from '../hooks/useAchievementMutations';
import { useAchievementsQuery, useGoalsQuery } from '../hooks/useAchievementQueries';
import { useAchievementDraft } from '../useAchievementDraft';
import AchievementEditor from './AchievementEditor';
import AchievementPreview from './AchievementPreview';
import GoalEditor from './GoalEditor';

// Constants, because the draft starts anew from every other value
const noAchievements: AchievementItem[] = [];
const noGoals: AchievementGoal[] = [];

function AchievementControl() {
  const { data: achievements = noAchievements } = useAchievementsQuery();
  const { data: goals = noGoals } = useGoalsQuery();
  const { mutate: publish, isPending: isPublishing } = usePublishAchievements();
  const courseId = useAppSelector(state => state.session.courseId);
  const [draft, snapshot] = useAchievementDraft(achievements, goals, courseId);
  const { inferencer, isDirty, deletedAchievementUuids, deletedGoalUuids } = snapshot;

  function publishChanges() {
    const { done, failed } = draft.beginPublication();
    publish(
      {
        courseId,
        goals: inferencer.getAllGoals(),
        achievements: inferencer.getAllAchievements(),
        deletedGoalUuids,
        deletedAchievementUuids,
      },
      { onSuccess: done, onError: failed },
    );
  }

  return (
    <AchievementDraftContext.Provider value={draft}>
      <AchievementContext.Provider value={inferencer}>
        <NavigationPrompt
          message="You have unpublished changes. Are you sure you want to leave?"
          when={isDirty}
        />
        <div className={classes['AchievementControl']}>
          <AchievementPreview
            key={courseId}
            // One at a time: the draft has to know which of its changes an answer is about
            awaitPublish={isDirty && !isPublishing}
            publishChanges={publishChanges}
          />
          <AchievementEditor key={courseId} />
          <GoalEditor key={courseId} />
        </div>
      </AchievementContext.Provider>
    </AchievementDraftContext.Provider>
  );
}

export default AchievementControl;
