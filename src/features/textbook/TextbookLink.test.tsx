import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import TextbookLink from './TextbookLink';
import { TextbookNavigationContext } from './TextbookNavigationContext';

test.each([false, true])(
  'embedded link enabled=%s never exposes a browser destination',
  enabled => {
    const navigate = vi.fn();
    render(
      <TextbookNavigationContext.Provider value={{ canNavigate: () => enabled, navigate }}>
        <TextbookLink href={enabled ? '/sicpy/2#target' : 'https://external.example'}>
          Destination
        </TextbookLink>
      </TextbookNavigationContext.Provider>,
    );
    const link = screen.getByRole('link', { name: 'Destination' });
    expect(link.hasAttribute('href')).toBe(false);
    expect(link.hasAttribute('target')).toBe(false);
    fireEvent(link, new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true }));
    expect(navigate).not.toHaveBeenCalled();
    fireEvent.click(link, { ctrlKey: true });
    fireEvent.keyDown(link, { key: 'Enter' });
    if (enabled) {
      expect(navigate).toHaveBeenCalledTimes(2);
      expect(navigate).toHaveBeenLastCalledWith('/sicpy/2#target');
    } else {
      expect(link.getAttribute('aria-disabled')).toBe('true');
      expect(navigate).not.toHaveBeenCalled();
    }
  },
);

test('standalone links retain normal browser destinations', () => {
  render(<TextbookLink href="https://external.example">Reference</TextbookLink>);
  expect(screen.getByRole('link').getAttribute('href')).toBe('https://external.example');
});
