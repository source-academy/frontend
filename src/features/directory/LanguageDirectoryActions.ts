import type { ILanguageDefinition } from '@sourceacademy/language-directory/dist/types';

import { createActions } from '../../commons/redux/utils';

const LanguageDirectoryActions = createActions('directory/languages', {
  /** Fetch languages (saga) */
  fetchLanguages: null,
  /** Set languages list */
  setLanguages: (languages: ILanguageDefinition[]) => ({ languages }),
  /**
   * Set selected language; evaluatorId optional (defaults to first available).
   *
   * `isDefault` marks the selection as a default that a later default may replace (see
   * `LanguageDirectoryState.isDefaultSelection`). Callers acting on a deliberate choice — the
   * language dropdown, a share link, a textbook route, an assessment — leave it unset.
   */
  setSelectedLanguage: (
    languageId: string,
    evaluatorId?: string,
    isDefault: boolean = false,
    isMenuSelection: boolean = false,
  ) => ({
    languageId,
    evaluatorId,
    isDefault,
    isMenuSelection,
  }),
  /** Records a choice from the language menu; `setSelectedLanguage` then selects the language. */
  chooseFromMenu: (groupId: string, languageId: string) => ({ groupId, languageId }),
  /** Set selected evaluator explicitly */
  setSelectedEvaluator: (evaluatorId: string) => ({ evaluatorId }),
  /** Clear the selected language and evaluator, leaving both unset */
  clearSelectedLanguage: null,
});

export default LanguageDirectoryActions;
