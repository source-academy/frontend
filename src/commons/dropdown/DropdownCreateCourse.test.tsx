import { fireEvent, render, screen } from '@testing-library/react';
import { useAppDispatch } from 'src/commons/hooks/useAppDispatch';
import { beforeEach, describe, expect, type Mock, test, vi } from 'vitest';

import { showWarningMessage } from '../utils/notifications/NotificationsHelper';
import DropdownCreateCourse from './DropdownCreateCourse';

vi.mock('src/commons/hooks/useAppDispatch', () => ({ useAppDispatch: vi.fn() }));
vi.mock('../utils/notifications/NotificationsHelper', () => ({ showWarningMessage: vi.fn() }));

const dispatch = vi.fn();
const onClose = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  (useAppDispatch as Mock).mockReturnValue(dispatch);
  render(<DropdownCreateCourse isOpen onClose={onClose} />);
});

const create = () => fireEvent.click(screen.getByRole('button', { name: 'Create Course' }));
const type = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('the dialog that creates a course', () => {
  test('refuses a course without a name', () => {
    create();

    expect(showWarningMessage).toHaveBeenCalledWith('Course Name cannot be empty!');
    expect(dispatch).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  test('asks for the course that was filled in, and closes', () => {
    type(/^Course Name/, 'Programming Methodology');
    type(/^Course Short Name/, 'CS1101S');
    type(/^LLM API Key/, 'key');
    fireEvent.change(document.getElementById('moduleHelpText')!, { target: { value: '**Help**' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Preview' }));
    expect(screen.getByText('Help').tagName).toBe('STRONG');
    create();

    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'academy/createCourse',
        payload: {
          courseName: 'Programming Methodology',
          courseShortName: 'CS1101S',
          viewable: true,
          enableGame: true,
          enableAchievements: true,
          enableLlmGrading: false,
          moduleHelpText: '**Help**',
          llmApiKey: 'key',
        },
      }),
    );
    expect(onClose).toHaveBeenCalled();
  });

  // One at a time, so that a switch bound to the setting of another is caught
  test.each([
    ['Viewable', 'viewable', false],
    ['Enable Achievements', 'enableAchievements', false],
    ['Enable Game', 'enableGame', false],
    ['Enable LLM Grading', 'enableLlmGrading', true],
  ])('has a switch "%s"', (name, setting, value) => {
    type(/^Course Name/, 'Course');
    fireEvent.click(screen.getByRole('checkbox', { name }));
    create();

    expect(dispatch.mock.lastCall![0].payload).toMatchObject({
      viewable: true,
      enableAchievements: true,
      enableGame: true,
      enableLlmGrading: false,
      [setting]: value,
    });
  });
});
