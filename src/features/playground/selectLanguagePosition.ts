import type { OverallState } from 'src/commons/application/ApplicationTypes';

/** The selected language's 1-based position in the language directory (0 if none). */
export const selectLanguagePosition = ({ languageDirectory }: OverallState) =>
  languageDirectory.languages.findIndex(
    language => language.id === languageDirectory.selectedLanguageId,
  ) + 1;
