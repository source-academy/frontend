import { languages } from '@sourceacademy/language-directory';
import type {
  IEvaluatorDefinition,
  ILanguageDefinition,
} from '@sourceacademy/language-directory/dist/types';
import { getEvaluatorDefinition } from '@sourceacademy/language-directory/dist/util';
import { call, fork, put, select } from 'redux-saga/effects';
import {
  flagDirectoryLanguageUrl,
  selectDirectoryLanguageUrl,
} from 'src/features/directory/flagDirectoryLanguageUrl';

import { deriveLanguageFromChapter } from '../../features/directory/chapterLanguage';
import {
  courseEvaluatorId,
  offersLanguage,
  offersNoLanguage,
} from '../../features/directory/courseLanguages';
import LanguageDirectoryActions from '../../features/directory/LanguageDirectoryActions';
import type { LanguageDirectoryState } from '../../features/directory/LanguageDirectoryTypes';
import { type LanguageConfig, resolveLanguageMenu } from '../../features/directory/languageMenu';
import { resolveLegacyIds } from '../../features/directory/legacyLanguageIds';
import { programKey } from '../../features/directory/programKey';
import PlaygroundActions from '../../features/playground/PlaygroundActions';
import type { PlaygroundState } from '../../features/playground/PlaygroundTypes';
import SessionActions from '../application/actions/SessionActions';
import type { OverallState } from '../application/ApplicationTypes';
import { defaultEditorValue, getDefaultFilePath } from '../application/ApplicationTypes';
import { combineSagaHandlers } from '../redux/utils';
import WorkspaceActions from '../workspace/WorkspaceActions';
import { preloadConductorEvaluatorSaga } from './helpers/conductorEvaluatorCache';

function* getLanguageDefinitionSaga() {
  const directory: LanguageDirectoryState = yield select(
    (state: OverallState) => state.languageDirectory,
  );
  if (!directory.selectedLanguageId) {
    return undefined;
  }
  return directory.languageMap[directory.selectedLanguageId];
}

export function* getEvaluatorDefinitionSaga() {
  const directory: LanguageDirectoryState = yield select(
    (state: OverallState) => state.languageDirectory,
  );
  if (!directory.selectedEvaluatorId) {
    return undefined;
  }
  const language: ILanguageDefinition = yield call(getLanguageDefinitionSaga);
  if (!language) {
    return undefined;
  }
  return getEvaluatorDefinition(language, directory.selectedEvaluatorId);
}

const selectLanguageConfig = (state: OverallState) => state.session.languageConfig;

export function* releaseProgramSaga() {
  yield put(PlaygroundActions.detachProgram());
  const { programKey: key }: PlaygroundState = yield select(
    (state: OverallState) => state.playground,
  );
  if (key === undefined) {
    return;
  }
  const { editorTabs, activeEditorTabIndex } = yield select(
    (state: OverallState) => state.workspaces.playground,
  );
  yield put(PlaygroundActions.saveProgram(key, { editorTabs, activeEditorTabIndex }));
  yield put(PlaygroundActions.setProgramKey(undefined));
}

/** Puts the program of the selection's menu group into the Playground editor. */
function* switchProgramSaga(language: ILanguageDefinition) {
  const {
    languages,
    selectedGroupId,
    isDefaultSelection,
    isMenuSelection,
  }: LanguageDirectoryState = yield select((state: OverallState) => state.languageDirectory);
  const config: LanguageConfig | null | undefined = yield select(selectLanguageConfig);
  const menu = resolveLanguageMenu(languages, config);
  const key = programKey(menu, selectedGroupId, language.id);
  const playground: PlaygroundState = yield select((state: OverallState) => state.playground);
  if (playground.programKey === key) {
    if (playground.programLanguageId !== language.id) {
      yield put(PlaygroundActions.setProgramKey(key, language.id));
    }
    return;
  }
  const { editorSessionId } = yield select((state: OverallState) => state.workspaces.playground);
  // A program that no key holds yet, and one shared in a live session, stay in the editor.
  if (playground.programKey === undefined || editorSessionId !== '') {
    yield put(PlaygroundActions.setProgramKey(key, language.id));
    return;
  }

  // The group that held this program is gone from the menu, because the course's groups arrived or
  // changed, and the language is still the same. The program stays in the editor if its new place is empty, or if a link or the like
  // brought it, as it would have had the groups been there first. A copy stays behind.
  const previous = playground.programKey;
  const isGone = !previous.startsWith('language:') && !menu.some(group => group.id === previous);
  const isSameLanguage = (playground.programLanguageId ?? language.id) === language.id;
  const isBrought = !isDefaultSelection && !isMenuSelection;
  if (isGone && isSameLanguage && (isBrought || playground.savedPrograms[key] === undefined)) {
    const { editorTabs, activeEditorTabIndex } = yield select(
      (state: OverallState) => state.workspaces.playground,
    );
    yield put(PlaygroundActions.saveProgram(previous, { editorTabs, activeEditorTabIndex }));
    yield put(PlaygroundActions.setProgramKey(key, language.id));
    return;
  }

  yield call(releaseProgramSaga);
  const { savedPrograms }: PlaygroundState = yield select(
    (state: OverallState) => state.playground,
  );
  const program = savedPrograms[key] ?? {
    editorTabs: [
      {
        filePath: getDefaultFilePath('playground'),
        value: language.defaultProgram ?? defaultEditorValue,
        highlightedLines: [],
        breakpoints: [],
      },
    ],
    activeEditorTabIndex: 0,
  };
  yield put(WorkspaceActions.updateWorkspace('playground', program));
  // Sharing reads the files, which follow edits of the editor only.
  for (const [index, { value }] of program.editorTabs.entries()) {
    yield put(WorkspaceActions.updateEditorValue('playground', index, value));
  }
  yield put(PlaygroundActions.setProgramKey(key, language.id));
}

/**
 * The language the current course configures as its default, or `undefined` when there is no course
 * (logged out), or its `sourceChapter` doesn't name a directory entry.
 *
 * Course config stores this as `sourceChapter`, which is a 1-based index into the
 * directory rather than a Source chapter — see `deriveLanguageFromChapter`. Admins set it through
 * Ground Control's "Default language" selector.
 */
function* getCourseDefaultSelectionSaga() {
  const languages: ILanguageDefinition[] = yield select(
    (state: OverallState) => state.languageDirectory.languages,
  );
  const sourceChapter: number | undefined = yield select(
    (state: OverallState) => state.session.sourceChapter,
  );
  return deriveLanguageFromChapter(languages, sourceChapter);
}

/**
 * Applies the default selection for `directory`: the course's configured language if the course
 * offers it, otherwise the first language of the menu. A course without languages has no selection.
 * Callers must ensure `directory.languages` is non-empty.
 *
 * Always dispatches - including when there's no course default - so that a course whose
 * `sourceChapter` doesn't resolve to a directory entry (no course, or a stale/out-of-range value)
 * still lands on a valid selection instead of leaving a previous course's language selected.
 */
function* applyDefaultSelectionSaga(directory: Pick<LanguageDirectoryState, 'languages'>) {
  const config: LanguageConfig | null | undefined = yield select(selectLanguageConfig);
  const courseDefault: { languageId: string; evaluatorId: string } | undefined = yield call(
    getCourseDefaultSelectionSaga,
  );
  const offeredDefault =
    courseDefault && offersLanguage(courseDefault.languageId, config) ? courseDefault : undefined;
  const languageId =
    offeredDefault?.languageId ??
    (config
      ? resolveLanguageMenu(directory.languages, config)[0]?.languages[0].id
      : directory.languages[0].id);
  if (languageId === undefined) {
    yield put(LanguageDirectoryActions.clearSelectedLanguage());
    return;
  }
  const evaluatorId =
    courseEvaluatorId(languageId, directory.languages, config) ?? offeredDefault?.evaluatorId;
  yield put(LanguageDirectoryActions.setSelectedLanguage(languageId, evaluatorId, true));
}

/**
 * Whether the selection was made from the menu, and the course no longer lets it be made:
 * remembered from another course, say. A language named by a link or an assessment stays.
 */
function isWithdrawnMenuChoice(
  { isMenuSelection, selectedLanguageId }: LanguageDirectoryState,
  config: LanguageConfig | null | undefined,
): boolean {
  return (
    isMenuSelection && selectedLanguageId !== null && !offersLanguage(selectedLanguageId, config)
  );
}

export const languageDirectoryHandlers = combineSagaHandlers({
  [PlaygroundActions.releaseProgram.type]: releaseProgramSaga,
  [LanguageDirectoryActions.setLanguages.type]: function* () {
    const directory: LanguageDirectoryState = yield select(
      (state: OverallState) => state.languageDirectory,
    );
    if (directory.languages.length === 0) {
      return;
    }
    // Something (e.g. a share link's handleHash) may have already requested a language
    // before the directory finished loading; at that point languageMap was still empty, so
    // the setSelectedLanguage handler below couldn't resolve it and bailed out early. Re-run
    // that same selection now that the directory is populated, instead of unconditionally
    // overwriting it with the first language.
    // A remembered selection may name a language that the directory no longer has.
    const { selectedLanguageId } = directory;
    const isAvailable =
      selectedLanguageId !== null &&
      directory.languages.some(
        ({ id }) => id === resolveLegacyIds(directory.languages, selectedLanguageId).languageId,
      );
    const config: LanguageConfig | null | undefined = yield select(selectLanguageConfig);
    if (isAvailable && !directory.isDefaultSelection && !isWithdrawnMenuChoice(directory, config)) {
      const { isMenuSelection } = directory;
      yield put(
        LanguageDirectoryActions.setSelectedLanguage(
          selectedLanguageId,
          directory.selectedEvaluatorId ??
            (isMenuSelection
              ? courseEvaluatorId(selectedLanguageId, directory.languages, config)
              : undefined),
          false,
          isMenuSelection,
        ),
      );
      return;
    }
    // No deliberate selection is pending, so (re-)apply the default: the current course's
    // configured language if one exists and the session has already loaded, otherwise the first
    // directory entry. If the course config arrives later, its handler below re-applies this -
    // `isDefaultSelection` stays true until something deliberate overrides it.
    yield call(applyDefaultSelectionSaga, directory);
  },
  [SessionActions.setCourseConfiguration.type]: function* () {
    const directory: LanguageDirectoryState = yield select(
      (state: OverallState) => state.languageDirectory,
    );
    // The directory may not have loaded yet (setLanguages will apply the course default itself
    // once it does), and a deliberate selection - the dropdown, a share link, an assessment - must
    // never be clobbered by a course config that happens to arrive afterwards.
    if (directory.languages.length === 0) {
      return;
    }
    const config: LanguageConfig | null | undefined = yield select(selectLanguageConfig);
    if (!directory.isDefaultSelection && !isWithdrawnMenuChoice(directory, config)) {
      // The course's groups decide where the program of the selection is kept.
      const language: ILanguageDefinition | undefined = yield call(getLanguageDefinitionSaga);
      if (language && !offersNoLanguage(config)) {
        yield call(switchProgramSaga, language);
      }
      return;
    }
    // Re-apply the default even if the new course has no valid configured language (a stale or
    // out-of-range sourceChapter): otherwise the previous course's language would stay selected,
    // even though it's still marked as a default rather than something the user chose here.
    yield call(applyDefaultSelectionSaga, directory);
  },
  [LanguageDirectoryActions.fetchLanguages.type]: function* () {
    const url: string = yield select(selectDirectoryLanguageUrl);
    let result: ILanguageDefinition[];
    if (url === flagDirectoryLanguageUrl.defaultValue) {
      result = yield call(() => Promise.resolve(languages));
    } else {
      const response = yield call(fetch, url);
      if (!response.ok) {
        throw new Error(`Can't retrieve language directory: ${response.status}`);
      }
      result = yield call([response, 'json']);
    }
    yield put(LanguageDirectoryActions.setLanguages(result));
  },
  [LanguageDirectoryActions.setSelectedEvaluator.type]: function* () {
    const evaluator = yield call(getEvaluatorDefinitionSaga);
    const language: ILanguageDefinition = yield call(getLanguageDefinitionSaga);

    // Set the language's default editor program when switching evaluators, but only while the
    // editor still holds an untouched default (never clobber code the user has written).
    //
    // "An untouched default" means the pristine `defaultEditorValue` *or* any language's own
    // defaultProgram. Comparing against `defaultEditorValue` alone made the swap one-shot: the
    // first switch replaced it with, say, Python's `# Type your program in here!`, and every
    // later switch then failed the comparison and silently left the previous language's comment
    // in place — so a student moving from Python to Source saw a `#` comment in a JavaScript
    // editor.
    if (language?.defaultProgram != null) {
      const playground = yield select((state: OverallState) => state.workspaces.playground);
      const activeTabIndex: number = playground.activeEditorTabIndex ?? 0;
      const editorValue: string = playground.editorTabs[activeTabIndex]?.value ?? '';
      const languages: ILanguageDefinition[] = yield select(
        (state: OverallState) => state.languageDirectory.languages,
      );
      const untouchedDefaults = new Set<string>([
        defaultEditorValue,
        ...languages.flatMap(l => (l.defaultProgram != null ? [l.defaultProgram] : [])),
      ]);
      if (untouchedDefaults.has(editorValue)) {
        yield put(
          WorkspaceActions.updateEditorValue('playground', activeTabIndex, language.defaultProgram),
        );
      }
    }

    // Preload the conductor for the *newly selected* evaluator, so a subsequent Run uses this
    // evaluator (not the language default). Without this, picking e.g. the Stepper evaluator would
    // never update the prepared conductor — the run would keep using the default evaluator, so
    // `hostLoadPlugin("stepper")` would never fire and the Stepper tab would never appear.
    if (!evaluator?.path) {
      return;
    }

    try {
      yield call(preloadConductorEvaluatorSaga, evaluator.path);
    } catch (error) {
      console.error('Failed to preload:', error);
    }
  },
  [LanguageDirectoryActions.setSelectedLanguage.type]: function* (
    action: ReturnType<typeof LanguageDirectoryActions.setSelectedLanguage>,
  ) {
    // Selecting a language defaults its evaluator to the course's first one, else the directory's,
    // unless a specific evaluator was requested (e.g. restoring a share link) and it's valid for this language. The actual
    // conductor preload happens in the setSelectedEvaluator handler above (this dispatch triggers
    // it), so switching evaluators afterwards re-preloads the correct one.
    const language = yield call(getLanguageDefinitionSaga);
    if (!language) {
      return;
    }
    // The reducer selected the language by its current id; the evaluator that was requested may
    // still carry the id that it had before a rename.
    const directory: LanguageDirectoryState = yield select(
      (state: OverallState) => state.languageDirectory,
    );
    yield call(switchProgramSaga, language);
    const { evaluatorId: requestedEvaluatorId } = resolveLegacyIds(
      directory.languages,
      action.payload.languageId,
      action.payload.evaluatorId,
    );
    const evaluatorId = language.evaluators.some(
      (e: IEvaluatorDefinition) => e.id === requestedEvaluatorId,
    )
      ? requestedEvaluatorId
      : (courseEvaluatorId(language.id, directory.languages, yield select(selectLanguageConfig)) ??
        language.evaluators[0]?.id);
    if (evaluatorId) {
      yield put(LanguageDirectoryActions.setSelectedEvaluator(evaluatorId));
    }
  },
});

function* LanguageDirectorySaga() {
  yield fork(languageDirectoryHandlers);
  yield put(LanguageDirectoryActions.fetchLanguages());
}

export default LanguageDirectorySaga;
