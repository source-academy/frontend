import { isEmpty } from 'lodash-es';
import { apiClient, coursePath } from 'src/commons/api/apiClient';
import { ApiError, SessionExpiredError } from 'src/commons/api/errors';
import { showApiError } from 'src/commons/api/showApiError';

import { createEmptySaveState } from './GameSaveHelper';
import type { FullSaveState } from './GameSaveTypes';

/**
 * This function saves data to the backend under user's game state.
 *
 * @param fullSaveState - the entire game data that needs to be saved, including game state and userstate
 */
export async function saveData(fullSaveState: FullSaveState) {
  await apiClient
    .putForStatus(coursePath('user/game_states'), { gameStates: fullSaveState })
    .catch(error => {
      // The game carries on when a save is refused
      if (!(error instanceof ApiError || error instanceof SessionExpiredError)) {
        throw error;
      }
    });
}

/**
 * This function fetches data from the backend. A failure is thrown, so that it is not taken for an
 * empty save, which the next save would keep.
 */
export async function loadData(): Promise<FullSaveState> {
  const user = await apiClient
    .get<{ courseRegistration?: { gameStates?: FullSaveState } }>('user')
    .catch(error => {
      showApiError(error);
      throw error;
    });
  const gameStates = user.courseRegistration?.gameStates;
  return !gameStates || isEmpty(gameStates) ? createEmptySaveState() : gameStates;
}
