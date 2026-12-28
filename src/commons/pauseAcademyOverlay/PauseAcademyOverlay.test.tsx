import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { expect, test, vi } from 'vitest';

import { mockInitialStore } from '../mocks/StoreMocks';
import PauseAcademyOverlay from './PauseAcademyOverlay';

test('resume controls stay disabled until pause confirmation', () => {
  const onSubmit = vi.fn();
  const store = mockInitialStore();
  const view = render(<PauseAcademyOverlay awaitingPause onSubmit={onSubmit} />, {
    wrapper: ({ children }) => <Provider store={store}>{children}</Provider>,
  });
  const input = () => screen.getByLabelText('Course Resume Code');
  expect(input()).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'Retry pause' })).toBeNull();
  view.rerender(<PauseAcademyOverlay awaitingPause={false} onSubmit={onSubmit} />);
  expect(input()).toBeEnabled();
  fireEvent.change(input(), { target: { value: '0012' } });
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  expect(onSubmit).toHaveBeenCalledWith('0012');
});
