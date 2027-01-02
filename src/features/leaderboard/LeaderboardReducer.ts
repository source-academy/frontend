import type { Reducer } from '@reduxjs/toolkit';
import { createReducer } from '@reduxjs/toolkit';
import type { SourceActionType } from 'src/commons/utils/ActionsHelper';

import { defaultLeaderboard } from '../../commons/application/ApplicationTypes';
import LeaderboardActions from './LeaderboardActions';
import type { LeaderboardState } from './LeaderboardTypes';

export const LeaderboardReducer: Reducer<LeaderboardState, SourceActionType> = createReducer(
  defaultLeaderboard,
  builder => {
    builder
      .addCase(LeaderboardActions.saveCode, (state, action) => {
        state.code = action.payload;
      })
      .addCase(LeaderboardActions.clearCode, (state, action) => {
        state.code = '';
      })
      .addCase(LeaderboardActions.setWorkspaceInitialRun, (state, action) => {
        state.initialRun[action.payload] = true;
      });
  },
);
