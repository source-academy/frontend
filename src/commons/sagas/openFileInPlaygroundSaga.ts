import { call, put, select } from 'redux-saga/effects';

import LanguageDirectoryActions from '../../features/directory/LanguageDirectoryActions';
import type { PersistenceFile } from '../../features/persistence/PersistenceTypes';
import type { OverallState } from '../application/ApplicationTypes';
import { actions } from '../utils/ActionsHelper';
import { recordLegacyUsage } from '../utils/legacyUsage';
import { releaseProgramSaga } from './LanguageDirectorySaga';

/** Puts a file that was opened into the Playground, in the group of its language if it has one. */
export function* openFileInPlaygroundSaga(
  contents: string,
  file: PersistenceFile,
  appProperties?: { language?: string; evaluator?: string; chapter?: string },
) {
  const { language, evaluator, chapter = '' } = appProperties ?? {};
  // Files saved before the language directory recorded a Source chapter (their variants have no
  // directory counterpart); the directory's Source languages are named after the chapters, as in
  // legacy share links.
  const isSourceChapter = !language && /^[1-4]$/.test(chapter);
  const languageId = isSourceChapter ? `source${chapter}` : language;

  // This has to be done before the file is written, and the selection after it: the program of the
  // file's group must neither replace the file nor be replaced by it unsaved.
  if (languageId) {
    yield call(releaseProgramSaga);
  }

  const activeEditorTabIndex: number | null = yield select(
    (state: OverallState) => state.workspaces.playground.activeEditorTabIndex,
  );
  if (activeEditorTabIndex === null) {
    throw new Error('No active editor tab found.');
  }
  yield put(actions.updateEditorValue('playground', activeEditorTabIndex, contents));
  yield put(actions.playgroundUpdatePersistenceFile(file));

  if (languageId) {
    if (isSourceChapter) {
      recordLegacyUsage('drive-file-chapter');
    }
    yield put(LanguageDirectoryActions.setSelectedLanguage(languageId, evaluator));
  }
}
