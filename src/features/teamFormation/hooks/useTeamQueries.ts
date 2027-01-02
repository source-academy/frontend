import { useQuery } from '@tanstack/react-query';
import { usePermissions } from 'src/commons/hooks/usePermissions';
import { useSession } from 'src/commons/hooks/useSession';

import { teamQueries } from '../queries';

function useTeamManagement() {
  const { courseId } = useSession();
  const { canManageTeams } = usePermissions();
  return { courseId, enabled: courseId !== undefined && canManageTeams };
}

export function useTeamsQuery() {
  const { courseId, enabled } = useTeamManagement();
  return useQuery({ ...teamQueries.list(courseId), enabled });
}

export function useStudentsQuery() {
  const { courseId, enabled } = useTeamManagement();
  return useQuery({ ...teamQueries.students(courseId), enabled });
}
