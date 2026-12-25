import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import SessionActions from 'src/commons/application/actions/SessionActions';
import { mockInitialStore } from 'src/commons/mocks/StoreMocks';
import { expect, test, vi } from 'vitest';

import { Component as AdminPanel } from './admin-panel';

test.each([false, true])(
  'requires at least four resume-code characters with exam mode set to %s',
  enableExamMode => {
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

    const input = screen.getByLabelText('Course Resume Code');
    const save = screen.getByRole('button', { name: 'Save' });
    for (const value of ['   ', 'a', 'ab', 'abc', '😀😀', 'e\u0301e\u0301e\u0301']) {
      fireEvent.change(input, { target: { value } });
      fireEvent.click(save);
      expect(dispatch).not.toHaveBeenCalledWith(
        expect.objectContaining({ type: SessionActions.updateCourseConfig.type }),
      );
      expect(save).toBeEnabled();
    }

    for (const resumeCode of ['abcd', '😀😀😀😀']) {
      fireEvent.change(input, { target: { value: resumeCode } });
      fireEvent.click(save);
      expect(dispatch).toHaveBeenCalledWith(
        expect.objectContaining({
          type: SessionActions.updateCourseConfig.type,
          payload: expect.objectContaining({ resumeCode }),
        }),
      );
    }
  },
);
