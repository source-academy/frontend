import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { mockCourseConfigurations } from '../../../commons/mocks/UserMocks';
import Constants from '../../../commons/utils/Constants';
import CourseConfigPanel from './CourseConfigPanel';

vi.mock('../../../commons/utils/notifications/NotificationsHelper', () => ({
  showSuccessMessage: vi.fn(),
  showWarningMessage: vi.fn(),
}));

describe('exam preview button', () => {
  beforeEach(() => localStorage.removeItem(Constants.isPreviewExamModeLocalStorageKey));

  test.each([false, true])('reflects stored preview state %s and toggles both ways', preview => {
    localStorage.setItem(Constants.isPreviewExamModeLocalStorageKey, JSON.stringify(preview));
    render(
      <CourseConfigPanel
        courseConfiguration={{ ...mockCourseConfigurations[0], isOfficialCourse: true }}
        setCourseConfiguration={vi.fn()}
      />,
    );
    const label = (active: boolean) => (active ? 'Exit exam mode preview' : 'Preview exam mode');
    fireEvent.click(screen.getByRole('button', { name: label(preview) }));
    expect(screen.getByRole('button', { name: label(!preview) })).toBeTruthy();
    expect(localStorage.getItem(Constants.isPreviewExamModeLocalStorageKey)).toBe(
      JSON.stringify(!preview),
    );
    fireEvent.click(screen.getByRole('button', { name: label(!preview) }));
    expect(screen.getByRole('button', { name: label(preview) })).toBeTruthy();
  });
});
