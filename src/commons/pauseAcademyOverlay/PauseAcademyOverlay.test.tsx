import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import PauseAcademyOverlay from './PauseAcademyOverlay';

test('the code shown after a pause retry matches the submitted code', () => {
  const onSubmit = vi.fn();
  const overlay = <PauseAcademyOverlay sending={false} onSubmit={onSubmit} />;
  const view = render(overlay);
  const input = () => screen.getByLabelText('Course Resume Code');
  fireEvent.change(input(), { target: { value: '0012' } });
  view.rerender(<PauseAcademyOverlay sending={false} onSubmit={onSubmit} onRetry={vi.fn()} />);
  view.rerender(overlay);
  expect(input()).toHaveValue('0012');
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  expect(onSubmit).toHaveBeenCalledWith('0012');
});
