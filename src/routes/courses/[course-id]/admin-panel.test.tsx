import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import SessionActions from 'src/commons/application/actions/SessionActions';
import { mockInitialStore } from 'src/commons/mocks/StoreMocks';
import Constants from 'src/commons/utils/Constants';
import { afterEach, expect, test, vi } from 'vitest';

import { Component as AdminPanel } from './admin-panel';

vi.mock('src/commons/utils/notifications/NotificationsHelper', () => ({
  showSuccessMessage: vi.fn(),
  showWarningMessage: vi.fn(),
}));

afterEach(() => localStorage.removeItem(Constants.isPreviewExamModeLocalStorageKey));

function renderAdminPanel(enableExamMode: boolean) {
  const store = mockInitialStore({
    session: { isOfficialCourse: true, enableExamMode, resumeCode: '1234' },
  });
  const dispatch = vi.spyOn(store, 'dispatch');
  render(
    <Provider store={store}>
      <MemoryRouter>
        <AdminPanel />
      </MemoryRouter>
    </Provider>,
  );

  return dispatch;
}

test.each([false, true])(
  'requires at least four resume-code characters with exam mode set to %s',
  enableExamMode => {
    const dispatch = renderAdminPanel(enableExamMode);
    const input = screen.getByLabelText('Course Resume Code');
    const save = screen.getByRole('button', { name: 'Save' });
    for (const value of ['    ', 'abc', 'e\u0301e\u0301e\u0301']) {
      fireEvent.change(input, { target: { value } });
      fireEvent.click(save);
      expect(dispatch).not.toHaveBeenCalledWith(
        expect.objectContaining({ type: SessionActions.updateCourseConfig.type }),
      );
      expect(save).toBeEnabled();
    }

    const resumeCode = enableExamMode ? 'abcd' : '😀😀😀😀';
    fireEvent.change(input, { target: { value: resumeCode } });
    fireEvent.click(save);
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: SessionActions.updateCourseConfig.type,
        payload: expect.objectContaining({ resumeCode }),
      }),
    );
  },
);

test.each([false, true])('reflects stored preview state %s and toggles both ways', preview => {
  localStorage.setItem(Constants.isPreviewExamModeLocalStorageKey, JSON.stringify(preview));
  renderAdminPanel(false);
  const label = (active: boolean) => (active ? 'Exit exam mode preview' : 'Preview exam mode');
  fireEvent.click(screen.getByRole('button', { name: label(preview) }));
  expect(screen.getByRole('button', { name: label(!preview) })).toBeTruthy();
  expect(localStorage.getItem(Constants.isPreviewExamModeLocalStorageKey)).toBe(
    JSON.stringify(!preview),
  );
  fireEvent.click(screen.getByRole('button', { name: label(!preview) }));
  expect(screen.getByRole('button', { name: label(preview) })).toBeTruthy();
});
