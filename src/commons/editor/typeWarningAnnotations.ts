import type { Ace } from 'ace-builds';

import type { TypeWarnings } from '../../features/conductor/typeWarningsStore';

/**
 * The gutter annotations for the type warnings of a program, while the editor still holds that
 * program: the lines of a warning are lines of the checked text, so an edit (or another file) shows
 * none. A trailing newline is not a difference.
 *
 * The checked text may start with lines that are not in the editor (the prepend of an assessment):
 * the editor's text is then the end of it, from a line start, and the warnings in those lines are
 * not shown.
 */
export function typeWarningAnnotations(
  published: TypeWarnings | undefined,
  code: string,
): Ace.Annotation[] {
  if (!published) {
    return [];
  }
  const checked = published.source.trimEnd();
  const shown = code.trimEnd();
  if (!checked.endsWith(shown)) {
    return [];
  }
  const prefix = checked.slice(0, checked.length - shown.length);
  if (prefix !== '' && !prefix.endsWith('\n')) {
    return [];
  }
  const skipped = prefix.split('\n').length - 1;
  return published.warnings
    .filter(warning => warning.line > skipped)
    .map(warning => ({
      row: warning.line - 1 - skipped,
      column: warning.column,
      text: warning.message,
      type: 'warning',
    }));
}
