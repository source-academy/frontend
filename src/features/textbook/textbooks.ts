import { languages as bundledLanguages } from '@sourceacademy/language-directory';
import type { ILanguageDefinition } from '@sourceacademy/language-directory/dist/types';
import Constants from 'src/commons/utils/Constants';

import { normalizeAceModeId } from '../conductor/autocompleteModeStore';

// TODO(#4798): take `chatbot` from the directory's type once the frontend depends on a tag with it
export type Textbook = NonNullable<ILanguageDefinition['textbook']> & {
  readonly chatbot?: boolean;
};

/**
 * Where the content of a textbook is: the directory's `url`, moved to the local server that
 * `REACT_APP_SICPJS_BACKEND_URL` names, if any.
 */
export const textbookContentUrl = (textbook: Textbook): string =>
  textbook.url.replace('https://sicp.sourceacademy.org/', Constants.sicpBackendUrl);

/** The routes of the textbooks that the directory has: where a language's `textbook` is. */
export function textbookRoutes(languages: readonly ILanguageDefinition[]): string[] {
  const routes = languages.flatMap(language =>
    language.textbook ? [language.textbook.route] : [],
  );
  return [...new Set(routes)];
}

/** Whether `pathname` is a page of one of the textbooks of the directory. */
export function isTextbookPath(
  languages: readonly ILanguageDefinition[],
  pathname: string,
): boolean {
  return textbookRoutes(languages).some(
    route => pathname === route || pathname.startsWith(`${route}/`),
  );
}

/** The first language of the directory that the textbook at `route` is in (its cover, its code). */
export function textbookLanguageAt(
  languages: readonly ILanguageDefinition[],
  route: string,
): ILanguageDefinition | undefined {
  return languages.find(language => language.textbook?.route === route);
}

/**
 * The name that the syntax highlighter knows the code of the textbook at `route` by: the directory's
 * Ace mode of its language (`javascript`, `python`), which is also the highlighter's name for it.
 * None while the directory is not loaded, or for a language without one: the code is shown plain.
 */
export function textbookHighlightLanguage(
  languages: readonly ILanguageDefinition[],
  route: string,
): string | undefined {
  const aceMode = (
    textbookLanguageAt(languages, route)?.editorConfig as { aceMode?: unknown } | undefined
  )?.aceMode;
  return typeof aceMode === 'string'
    ? normalizeAceModeId(aceMode).replace('ace/mode/', '')
    : undefined;
}

/** The textbook at `route`. What it is like is the same for every language that it is in. */
export const textbookAt = (
  languages: readonly ILanguageDefinition[],
  route: string,
): Textbook | undefined => textbookLanguageAt(languages, route)?.textbook;

/**
 * The languages to look a textbook up in: the bundled directory stands in until one has loaded, so
 * that an address can be told from a textbook's at once.
 */
export const orBundled = (languages: readonly ILanguageDefinition[]) =>
  languages.length > 0 ? languages : bundledLanguages;
