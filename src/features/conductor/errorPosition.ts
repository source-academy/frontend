/**
 * An evaluator's error in the positions of the program as its author sees it, without the
 * `lineOffset` lines that were put in front of it.
 */
export function withoutAddedLines(
  error: unknown,
  lineOffset: number,
): { line?: number; column?: number; message: string } {
  const { line, column, rawMessage, message } = (
    typeof error === 'object' && error !== null ? error : { message: String(error) }
  ) as { line?: unknown; column?: number; rawMessage?: unknown; message?: unknown };
  const text = typeof rawMessage === 'string' ? rawMessage : String(message);
  if (typeof line !== 'number') {
    return { message: text };
  }
  const corrected = Math.max(1, line - lineOffset);
  // Evaluators also quote the line in the text: `at line 2` or `(line 2,` in py-slang, `Line 2:`
  // in js-slang. Only such a phrase with the number of `line` is changed, and only the first, so
  // that other text, which may be the student's own, stays.
  const quoted = new RegExp(`(\\bat line |\\(line |^Line )${line}\\b`);
  return { line: corrected, column, message: text.replace(quoted, `$1${corrected}`) };
}
