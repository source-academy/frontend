import { isBackendError } from 'src/commons/api/errors';
import { refetchChanged } from 'src/commons/api/refetchChanged';
import { showApiError } from 'src/commons/api/showApiError';
import { queryClient } from 'src/queryClient';

import type { AchievementItem, EventType } from './AchievementTypes';
import { updateOwnGoalProgress } from './api';
import { achievementQueries } from './queries';
import AchievementInferencer from './utils/AchievementInferencer';
import { goalIncludesEvents, incrementCount } from './utils/EventHandler';

// The query client has told the user already
function ignoreReported(error: unknown) {
  if (!isBackendError(error)) {
    throw error;
  }
  return undefined;
}

/** Counts what the user has done towards their goals, which are fetched anew for it. */
export async function countEvents(courseId: number | undefined, loggedEvents: EventType[][]) {
  const list = achievementQueries.list(courseId);
  const own = achievementQueries.goals(courseId);
  const [fetched, goals] = await Promise.all([
    queryClient.fetchQuery({ ...list, staleTime: 0 }).catch(ignoreReported),
    queryClient.fetchQuery({ ...own, staleTime: 0 }).catch(ignoreReported),
  ]);
  if (!goals) {
    return;
  }

  const achievements = fetched ?? queryClient.getQueryData<AchievementItem[]>(list.queryKey) ?? [];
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
    const sent = await updateOwnGoalProgress(inferencer.getGoalProgress(uuid)).catch(showApiError);
    if (!sent) {
      return;
    }
  }
  if (updatedGoals.size > 0) {
    await refetchChanged(queryClient, own.queryKey);
  }
}
