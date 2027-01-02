import { useMutation, useQueryClient } from '@tanstack/react-query';
import { refetchChanged } from 'src/commons/api/refetchChanged';
import { showChangeError } from 'src/commons/api/showApiError';
import type { Role } from 'src/commons/application/ApplicationTypes';
import { courseUserQueries } from 'src/commons/courseUsers/queries';
import Constants from 'src/commons/utils/Constants';
import { showSuccessMessage } from 'src/commons/utils/notifications/NotificationsHelper';

import { addUsers, removeUser, updateUserRole } from '../api';
import type { UsernameRoleGroup } from '../subcomponents/AddUserPanel';

const ignoreChange = () => {};

function useCourseUserMutation<T>(send: (change: T) => Promise<unknown>, done: string) {
  const queryClient = useQueryClient();
  const { mutate } = useMutation({
    mutationFn: send,
    onSuccess: () => {
      showSuccessMessage(done);
      return refetchChanged(queryClient, courseUserQueries.list._def);
    },
    onError: showChangeError,
  });
  return Constants.useBackend ? mutate : ignoreChange;
}

type Addition = { users: UsernameRoleGroup[]; provider: string };
type RoleChange = { courseRegId: number; role: Role };

export const useAddUsers = () =>
  useCourseUserMutation(
    ({ users, provider }: Addition) => addUsers(users, provider),
    'Users added!',
  );

export const useUpdateUserRole = () =>
  useCourseUserMutation(
    ({ courseRegId, role }: RoleChange) => updateUserRole(courseRegId, role),
    'Role updated!',
  );

export const useRemoveUser = () => useCourseUserMutation(removeUser, 'User deleted!');
