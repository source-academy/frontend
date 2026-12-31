import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { Role } from '../../../../commons/application/ApplicationTypes';
import UserActionsCell from './UserActionsCell';

test.each([
  [Role.Student, true],
  [Role.Staff, true],
  [Role.Admin, false],
])('a user with role %s can be deleted: %s', (role, isDeletable) => {
  render(
    <UserActionsCell
      data={{ courseRegId: 1, courseId: 1, role, username: 'e0001', name: 'Bob' }}
      rowIndex={0}
      handleDeleteUserFromCourse={vi.fn()}
    />,
  );
  const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Delete User' });
  expect(button.disabled).toBe(!isDeletable);
});
