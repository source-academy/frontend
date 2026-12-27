import { expect, test } from 'vitest';

import { SourceTheme } from './SourceTheme';

function luminance(color: string) {
  const hex = color === 'white' ? 'ffffff' : color.replace('#', '');
  const channels = hex.match(/../g)!.map(channel => {
    const value = parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

test.each(Object.entries(SourceTheme).filter(([, style]) => style.color))(
  '%s has readable contrast against the textbook code background',
  (_token, style) => {
    const foreground = luminance(style.color as string);
    const background = luminance(SourceTheme['pre[class*="language-"]'].background as string);
    const contrast =
      (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
    expect(contrast).toBeGreaterThanOrEqual(4.5);
  },
);
