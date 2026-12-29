import type { ILanguageDefinition } from '@sourceacademy/language-directory/dist/types';

export type LanguageDirectoryState = {
  readonly selectedLanguageId: string | null;
  readonly selectedEvaluatorId: string | null;
  /** The group of the language menu that the user last chose from. */
  readonly selectedGroupId: string | null;
  /** The last choice made in the language menu, which outlives the visit. */
  readonly menuChoice?: { readonly groupId: string; readonly languageId: string };
  /**
   * Whether the current selection was applied as a *default* (the course's configured language, or
   * the first directory entry when there is no course) rather than chosen deliberately — by the
   * language dropdown, a share link, a textbook route, or an assessment.
   *
   * Only a default may be replaced by another default. Without this, a course configuration
   * arriving after the directory has loaded — a slow `fetchUserAndCourse`, or an admin changing the
   * course default in Ground Control — would overwrite a language the user had just picked.
   */
  readonly isDefaultSelection: boolean;
  /** Whether the selection was made from the menu, not named by a link or an assessment. */
  readonly isMenuSelection: boolean;
  readonly languages: ILanguageDefinition[];
  readonly languageMap: Record<string, ILanguageDefinition>;
};

/**
 * `defaultFileExtension` (e.g. "py" for Python) for the given language,
 * falling back to "js" — matching every language predating this field.
 */
function getDefaultFileExtension(lang: ILanguageDefinition | undefined): string {
  return lang?.defaultFileExtension ?? 'js';
}

/** `getDefaultFileExtension` for the currently selected language in `state.languageDirectory`. */
export function selectDefaultFileExtension(state: LanguageDirectoryState): string {
  const { selectedLanguageId: langId, languageMap } = state;
  return getDefaultFileExtension(langId ? languageMap[langId] : undefined);
}
