import { describe, expect, it } from 'vitest';

import { withoutAddedLines } from './errorPosition';

describe(withoutAddedLines, () => {
  it('corrects the position and the line that the text quotes', () => {
    const error = {
      line: 2,
      column: 5,
      message: 'SyntaxError at line 2, column 5: invalid syntax',
    };

    expect(withoutAddedLines(error, 1)).toEqual({
      line: 1,
      column: 5,
      message: 'SyntaxError at line 1, column 5: invalid syntax',
    });
  });

  it('leaves other numbers in the text alone', () => {
    const error = { line: 3, message: 'Line 3: expected 3 arguments, see line 30' };

    expect(withoutAddedLines(error, 1).message).toBe('Line 2: expected 3 arguments, see line 30');
  });

  it('leaves the text of an error without a position as it is', () => {
    expect(withoutAddedLines({ message: 'failed at line 2' }, 1)).toEqual({
      message: 'failed at line 2',
    });
  });
});
