import { expect, test } from 'vitest';

import { keyBindings } from './EditorHotkeys';

test('every editor hotkey has its own key on each platform', () => {
  for (const platform of ['win', 'mac'] as const) {
    const keys = Object.values(keyBindings).map(binding => binding[platform]);
    expect(new Set(keys).size).toBe(keys.length);
  }
});

test('share uses Ctrl-Shift-S, or Command-Shift-S on a Mac', () => {
  expect(keyBindings.share).toEqual({ win: 'Ctrl-Shift-S', mac: 'Command-Shift-S' });
});
