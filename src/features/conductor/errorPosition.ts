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
  // Evaluators also quote the line in the text. Only the number that agrees with `line` is
  // changed, so that no other number is mistaken for a position.
  const quoted = new RegExp(`\\b(line )${line}\\b`, 'gi');
  return { line: corrected, column, message: text.replace(quoted, `$1${corrected}`) };
}
