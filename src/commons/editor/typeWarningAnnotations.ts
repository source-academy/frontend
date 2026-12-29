import type { Ace } from 'ace-builds';

import type { TypeWarning, TypeWarnings } from '../../features/conductor/typeWarningsStore';

/**
 * The type warnings of a program that the editor shows, while the editor still holds that
 * program: the lines of a warning are lines of the checked text, so an edit (or another file) shows
 * none. A trailing newline is not a difference.
 *
 * A run may put `prepend` before the editor's text (the prepend of an assessment, joined with a
 * newline): the checked text is then `prepend`, a newline and the editor's text, and the warnings in
 * the lines of the prepend are not shown. Their lines are lines of the editor's text.
 */
/** The text that a run checks for the editor's `code`: with the prepend of the run before it. */
export function checkedText(code: string, prepend = ''): string {
  return prepend === '' ? code : `${prepend}\n${code}`;
}

function shownTypeWarnings(
  published: TypeWarnings | undefined,
  code: string,
  prepend = '',
): TypeWarning[] {
  if (!published) {
    return [];
  }
  if (published.source.trimEnd() !== checkedText(code, prepend).trimEnd()) {
    return [];
  }
  const skipped = prepend === '' ? 0 : prepend.split('\n').length;
  return published.warnings
    .filter(warning => warning.line > skipped)
    .map(warning => ({
      ...warning,
      line: warning.line - skipped,
      endLine: warning.endLine - skipped,
    }));
}

/** The gutter annotations of the shown warnings. */
export function typeWarningAnnotations(
  published: TypeWarnings | undefined,
  code: string,
  prepend = '',
): Ace.Annotation[] {
  return shownTypeWarnings(published, code, prepend).map(warning => ({
    row: warning.line - 1,
    column: warning.column,
    text: warning.message,
    type: 'warning',
  }));
}

/**
 * The ranges to underline for the shown warnings (rows and columns count from 0). A finding that
 * covers nothing, or that ends before the line it starts on, covers one character.
 */
export function typeWarningRanges(
  published: TypeWarnings | undefined,
  code: string,
  prepend = '',
): { startRow: number; startColumn: number; endRow: number; endColumn: number }[] {
  return shownTypeWarnings(published, code, prepend).map(warning => {
    const covers =
      warning.endLine > warning.line ||
      (warning.endLine === warning.line && warning.endColumn > warning.column);
    return {
      startRow: warning.line - 1,
      startColumn: warning.column,
      endRow: covers ? warning.endLine - 1 : warning.line - 1,
      endColumn: covers ? warning.endColumn : warning.column + 1,
    };
  });
}
