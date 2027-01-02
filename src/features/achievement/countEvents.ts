import { refetchChanged } from 'src/commons/api/refetchChanged';
import { showApiError } from 'src/commons/api/showApiError';
import { store } from 'src/commons/application/store';
import { queryClient } from 'src/queryClient';

import type { AchievementItem, EventType } from './AchievementTypes';
import { getAchievements, getOwnGoals, updateOwnGoalProgress } from './api';
import { achievementQueries } from './queries';
import AchievementInferencer from './utils/AchievementInferencer';
import { goalIncludesEvents, incrementCount } from './utils/EventHandler';

let counting: Promise<void> = Promise.resolve();

/**
 * Counts what the user has done towards their goals, which are fetched anew for it. One batch waits
 * for the other, because each adds to the counts that the one before has saved.
 */
export function countEvents(courseId: number | undefined, loggedEvents: EventType[][]) {
  const { userId } = store.getState().session;
  // What a user has done is not for the goals of another, who may have logged in meanwhile
  const isSameUser = () => store.getState().session.userId === userId;
  const count = async () => {
    if (isSameUser()) {
      await countBatch(courseId, loggedEvents, isSameUser);
    }
  };
  const counted = counting.then(count, count);
  counting = counted;
  return counted;
}

async function countBatch(
  courseId: number | undefined,
  loggedEvents: EventType[][],
  isSameUser: () => boolean,
) {
  const { queryKey: listKey } = achievementQueries.list(courseId);
  const { queryKey: goalsKey } = achievementQueries.goals(courseId);
  // Not through the query client, where a change elsewhere could cancel the fetch
  const [fetched, goals] = await Promise.all([
    getAchievements(courseId).catch(showApiError),
    getOwnGoals(courseId).catch(showApiError),
  ]);
  if (!isSameUser()) {
    return;
  }
  if (fetched) {
    queryClient.setQueryData(listKey, fetched);
  }
  if (!goals) {
    return;
  }
  queryClient.setQueryData(goalsKey, goals);

  const achievements = fetched ?? queryClient.getQueryData<AchievementItem[]>(listKey) ?? [];
  const inferencer = new AchievementInferencer(achievements, goals);
  const updatedGoals = new Set<string>();
  loggedEvents.forEach(events =>
    goals
      .filter(goal => goalIncludesEvents(goal, events))
      .forEach(({ uuid }) => {
        incrementCount(uuid, inferencer);
        updatedGoals.add(uuid);
      }),
  );

  for (const uuid of updatedGoals) {
    if (!isSameUser()) {
      return;
    }
    const sent = await updateOwnGoalProgress(inferencer.getGoalProgress(uuid), courseId).catch(
      showApiError,
    );
    if (!sent) {
      return;
    }
  }
  if (updatedGoals.size > 0) {
    await refetchChanged(queryClient, goalsKey);
  }
}
