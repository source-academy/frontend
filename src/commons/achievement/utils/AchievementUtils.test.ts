import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { EventType, GoalType } from '../../../features/achievement/AchievementTypes';
import { isWithinTimeRange, prettifyDate, prettifyDeadline, prettifyTime } from './DateHelper';
import { goalIncludesEvents } from './EventHandler';

// DateHelper reads the clock when it is imported, so the clock is set before that
vi.hoisted(() => {
  vi.useFakeTimers({ now: new Date('2030-01-01T12:00:00') });
});

const at = (time: string) => new Date(`2030-01-01T${time}:00`);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(at('12:00'));
});
afterEach(() => vi.useRealTimers());

describe('DateHelper', () => {
  test.each([
    [undefined, undefined, true],
    ['11:00', undefined, true],
    ['13:00', undefined, false],
    [undefined, '11:00', false],
    ['11:00', '13:00', true],
    ['13:00', '14:00', false],
    ['23:00', '13:00', true],
    ['13:00', '11:00', false],
  ])('is noon between %s and %s: %s', (from, to, expected) => {
    expect(isWithinTimeRange(from ? at(from) : undefined, to ? at(to) : undefined)).toBe(expected);
  });

  test.each([
    [undefined, 'Unlimited'],
    [new Date('2000-01-01'), 'Expired'],
    [new Date('2030-01-20T12:00:00'), '3 Weeks'],
    [new Date('2030-01-04T12:00:00'), '3 Days'],
    [at('15:00'), '3 Hours'],
    [at('12:30'), '1 Hour'],
  ])('describes the deadline %s as %s', (deadline, expected) => {
    expect(prettifyDeadline(deadline)).toBe(expected);
  });

  test('formats dates and times, and leaves out missing ones', () => {
    expect([prettifyDate(at('15:05')), prettifyTime(at('15:05'))]).toEqual([
      '1 January 2030 15:05',
      '15:05',
    ]);
    expect([prettifyDate(), prettifyTime()]).toEqual(['', '']);
  });
});

test.each([
  [{}, true],
  [{ deadline: new Date('2000-01-01') }, false],
  [{ release: new Date('2999-01-01') }, false],
  [{ observeFrom: at('13:00') }, false],
])('an event goal with %o counts an event: %s', (limits, expected) => {
  const goal = {
    meta: { type: GoalType.EVENT, eventNames: [EventType.ERROR], targetCount: 1, ...limits },
  } as any;
  expect(goalIncludesEvents(goal, [EventType.ERROR])).toBe(expected);
});
