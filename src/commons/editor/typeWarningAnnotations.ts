import type { Ace } from 'ace-builds';

import type { TypeWarnings } from '../../features/conductor/typeWarningsStore';

/**
 * The gutter annotations for the type warnings of a program, while the editor still holds that
 * program: the lines of a warning are lines of the checked text, so an edit (or another file) shows
 * none. A trailing newline is not a difference.
 */
export function typeWarningAnnotations(
  published: TypeWarnings | undefined,
  code: string,
): Ace.Annotation[] {
  if (!published || published.source.trimEnd() !== code.trimEnd()) {
    return [];
  }
  return published.warnings.map(warning => ({
    row: warning.line - 1,
    column: warning.column,
    text: warning.message,
    type: 'warning',
  }));
}
