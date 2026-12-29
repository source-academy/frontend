import type { Reducer } from '@reduxjs/toolkit';
import { createReducer } from '@reduxjs/toolkit';
import { castDraft } from 'immer';

import { defaultPlayground } from '../../commons/application/ApplicationTypes';
import type { SourceActionType } from '../../commons/utils/ActionsHelper';
import {
  changeQueryString,
  detachProgram,
  playgroundUpdateGitHubSaveInfo,
  playgroundUpdatePersistenceFile,
  resetShareLink,
  saveProgram,
  setProgramKey,
  shortenURL,
  updateShareLink,
} from './PlaygroundActions';
import type { PlaygroundState } from './PlaygroundTypes';

export const PlaygroundReducer: Reducer<PlaygroundState, SourceActionType> = createReducer(
  defaultPlayground,
  builder => {
    builder
      .addCase(changeQueryString, (state, action) => {
        state.queryString = action.payload;
      })
      .addCase(detachProgram, state => {
        state.programRevision += 1;
        state.persistenceFile = undefined;
        state.githubSaveInfo = { repoName: '', filePath: '' };
      })
      .addCase(setProgramKey, (state, action) => {
        state.programKey = action.payload.key;
        state.programLanguageId = action.payload.languageId;
      })
      .addCase(saveProgram, (state, action) => {
        state.savedPrograms[action.payload.key] = castDraft(action.payload.program);
      })
      .addCase(resetShareLink, state => {
        state.shareLink = { status: 'idle' };
      })
      .addCase(shortenURL, state => {
        state.shareLink = { status: 'generating' };
      })
      .addCase(updateShareLink, (state, action) => {
        // Resetting the share dialog abandons its in-flight result.
        if (state.shareLink.status === 'generating') {
          state.shareLink = action.payload;
        }
      })
      .addCase(playgroundUpdateGitHubSaveInfo, (state, action) => {
        state.githubSaveInfo = action.payload;
      })
      .addCase(playgroundUpdatePersistenceFile, (state, action) => {
        state.persistenceFile = action.payload;
      });
  },
);
