import { createActions } from 'src/commons/redux/utils';

import type { PersistenceFile } from '../persistence/PersistenceTypes';
import type { SavedProgram, ShareLinkState } from './PlaygroundTypes';

const PlaygroundActions = createActions('playground', {
  generateLzString: () => ({}),
  setProgramKey: (key?: string, languageId?: string) => ({ key, languageId }),
  saveProgram: (key: string, program: SavedProgram) => ({ key, program }),
  /** Keeps the program in the editor, which is about to be replaced by one from outside. */
  releaseProgram: null,
  /** The editor's program is being replaced: it takes no save target with it. */
  detachProgram: null,
  shortenURL: (keyword: string) => keyword,
  resetShareLink: undefined,
  updateShareLink: (result: Extract<ShareLinkState, { status: 'ready' | 'failed' }>) => result,
  changeQueryString: (queryString: string) => queryString,
  playgroundUpdatePersistenceFile: (file?: PersistenceFile) => file,
  playgroundUpdateGitHubSaveInfo: (repoName: string, filePath: string, lastSaved: Date) => ({
    repoName,
    filePath,
    lastSaved,
  }),
});

// For compatibility with existing code (reducer)
export const {
  generateLzString,
  setProgramKey,
  saveProgram,
  detachProgram,
  shortenURL,
  updateShareLink,
  resetShareLink,
  changeQueryString,
  playgroundUpdatePersistenceFile,
  playgroundUpdateGitHubSaveInfo,
} = PlaygroundActions;

// For compatibility with existing code (actions helper)
export default PlaygroundActions;
