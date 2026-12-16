import type { Ace } from 'ace-builds';

import type { TypeWarnings } from '../../features/conductor/typeWarningsStore';

/**
 * The gutter annotations for the type warnings of a program, while the editor still holds that
 * program: the lines of a warning are lines of the checked text, so an edit (or another file) shows
 * none. A trailing newline is not a difference.
 *
 * A run may put `prepend` before the editor's text (the prepend of an assessment, joined with a
 * newline): the checked text is then `prepend`, a newline and the editor's text, and the warnings in
 * the lines of the prepend are not shown.
 */
export function typeWarningAnnotations(
  published: TypeWarnings | undefined,
  code: string,
  prepend = '',
): Ace.Annotation[] {
  if (!published) {
    return [];
  }
  const expected = prepend === '' ? code : `${prepend}\n${code}`;
  if (published.source.trimEnd() !== expected.trimEnd()) {
    return [];
  }
  const skipped = prepend === '' ? 0 : prepend.split('\n').length;
  return published.warnings
    .filter(warning => warning.line > skipped)
    .map(warning => ({
      row: warning.line - 1 - skipped,
      column: warning.column,
      text: warning.message,
      type: 'warning',
    }));
}
