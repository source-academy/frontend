import { RunnerStatus } from '@sourceacademy/conductor/types';
import { describe, expect, it, vi } from 'vitest';

import type { BrowserHostPlugin } from '../../../../../conductor/BrowserHostPlugin';
import { createRoomScriptLink, toRoomScriptError } from '../createRoomScriptLink';
import type { GameHostPlugin } from '../GameHostPlugin';

function setUp(lineOffset?: number) {
  const hostPlugin = {
    startEvaluator: vi.fn(),
  } as unknown as BrowserHostPlugin;
  const onError = vi.fn();
  const link = createRoomScriptLink(hostPlugin, {} as GameHostPlugin, { onError, lineOffset });
  return { hostPlugin, link, onError };
}

describe(createRoomScriptLink, () => {
  it('starts when the evaluator is ready', async () => {
    const { hostPlugin, link } = setUp();

    const started = link.start('/room.js');
    hostPlugin.receiveStatusUpdate?.(RunnerStatus.EVAL_READY, true, 0);

    await expect(started).resolves.toBeUndefined();
  });

  it('fails to start with the error that the program reported while it started', async () => {
    const { hostPlugin, link, onError } = setUp();

    const started = link.start('/room.js');
    hostPlugin.receiveError?.({
      message: 'SyntaxError at line 15, column 1: invalid syntax',
    } as never);
    hostPlugin.receiveStatusUpdate?.(RunnerStatus.EVAL_READY, true, 0);

    await expect(started).rejects.toThrow('SyntaxError at line 15, column 1: invalid syntax');
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('reports an error at its line in the program of the student', async () => {
    const { hostPlugin, link } = setUp(1);

    const started = link.start('/room.js');
    hostPlugin.receiveError?.({
      line: 2,
      message: 'SyntaxError at line 2, column 1: invalid syntax',
    } as never);
    hostPlugin.receiveStatusUpdate?.(RunnerStatus.EVAL_READY, true, 0);

    await expect(started).rejects.toThrow('SyntaxError at line 1, column 1: invalid syntax');
  });

  it('names the line when the text of the error does not', async () => {
    const { hostPlugin, link } = setUp(1);

    const started = link.start('/room.js');
    hostPlugin.receiveError?.({
      line: 3,
      message: '3:0: NameError: x',
      rawMessage: 'NameError: x',
    } as never);
    hostPlugin.receiveStatusUpdate?.(RunnerStatus.EVAL_READY, true, 0);

    await expect(started).rejects.toThrow('Line 2: NameError: x');
  });

  it('waits for the messages that the runner counted before it settles the start', async () => {
    const { hostPlugin, link } = setUp();

    const started = link.start('/room.js');
    hostPlugin.receiveStatusUpdate?.(RunnerStatus.EVAL_READY, true, 1);
    hostPlugin.receiveError?.({ message: 'late' } as never);

    await expect(started).rejects.toThrow('late');
  });

  it('does not count an error after the start against the start', async () => {
    const { hostPlugin, link } = setUp();

    const started = link.start('/room.js');
    hostPlugin.receiveStatusUpdate?.(RunnerStatus.EVAL_READY, true, 0);
    await started;
    hostPlugin.receiveError?.({ message: 'later' } as never);

    const again = link.start('/room.js');
    hostPlugin.receiveStatusUpdate?.(RunnerStatus.EVAL_READY, true, 0);
    await expect(again).resolves.toBeUndefined();
  });
});

describe('toRoomScriptError', () => {
  it('counts the line without the lines put in front of the program', () => {
    expect(toRoomScriptError({ message: 'boom', line: 4 }, 1).message).toBe('Line 3: boom');
  });

  it('leaves a message without a line as it is', () => {
    expect(toRoomScriptError({ message: 'boom' }, 1).message).toBe('boom');
  });
});
