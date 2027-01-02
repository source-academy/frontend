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
    for (const name of ['Viewable', 'Enable Achievements', 'Enable Game', 'Enable LLM Grading']) {
      fireEvent.click(screen.getByRole('checkbox', { name }));
    }
    fireEvent.change(document.getElementById('moduleHelpText')!, { target: { value: '**Help**' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Preview' }));
    expect(screen.getByText('Help').tagName).toBe('STRONG');
    create();

    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: {
          courseName: 'Programming Methodology',
          courseShortName: 'CS1101S',
          viewable: false,
          enableGame: false,
          enableAchievements: false,
          enableLlmGrading: true,
          moduleHelpText: '**Help**',
          llmApiKey: 'key',
        },
      }),
    );
    expect(onClose).toHaveBeenCalled();
  });
});
