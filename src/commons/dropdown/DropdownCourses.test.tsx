import { act, fireEvent, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { Role } from '../application/ApplicationTypes';
import type { UserCourse } from '../application/types/SessionTypes';
import { renderAt } from '../utils/__fixtures__/renderAt';
import DropdownCourses from './DropdownCourses';

const course = (courseId: number, role: Role, viewable: boolean): UserCourse => ({
  courseId,
  courseName: `Course ${courseId}`,
  courseShortName: `C${courseId}`,
  role,
  viewable,
});

const open = () =>
  renderAt(
    <DropdownCourses
      isOpen
      onClose={vi.fn()}
      courseId={1}
      courses={[
        course(1, Role.Student, true),
        course(2, Role.Student, false),
        course(3, Role.Staff, false),
        course(4, Role.Admin, false),
      ]}
    />,
  );

test('only an admin can open a disabled course', () => {
  open();
  const disabled = screen.getAllByRole<HTMLOptionElement>('option').map(option => option.disabled);
  expect(disabled).toEqual([false, true, true, false]);
});

test('choosing a course leads to it', async () => {
  const { pathname } = open();
  await act(async () => fireEvent.change(screen.getByRole('combobox'), { target: { value: '4' } }));
  expect(pathname()).toBe('/courses/4');
});
