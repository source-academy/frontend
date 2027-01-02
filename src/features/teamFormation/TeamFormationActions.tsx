import { Button, Position, Tooltip } from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';
import { useCallback } from 'react';
import { Link } from 'react-router';
import { useSession } from 'src/commons/hooks/useSession';
import { coursePaths } from 'src/commons/navigation/coursePaths';
import { showSimpleConfirmDialog } from 'src/commons/utils/DialogHelper';

import Flex from '../../commons/ui/Flex';
import { useDeleteTeam } from './hooks/useTeamMutations';

type Props = {
  teamId: number;
};

function TeamFormationActions({ teamId }: Props) {
  const deleteTeam = useDeleteTeam();
  const { courseId } = useSession();

  const handleDeleteTeamClick = useCallback(async () => {
    const confirm = await showSimpleConfirmDialog({
      contents: (
        <>
          <p>Delete this team?</p>
          <p>Note: All submissions made by the team will be lost.</p>
        </>
      ),
      positiveIntent: 'danger',
      positiveLabel: 'Delete Team',
    });
    if (confirm) {
      deleteTeam(teamId);
    }
  }, [deleteTeam, teamId]);

  return (
    <Flex>
      <Tooltip placement={Position.TOP} content="Edit">
        <Link to={coursePaths(courseId).teamEditing(teamId)}>
          <Button intent="primary" icon={IconNames.EDIT} variant="minimal" />
        </Link>
      </Tooltip>

      <Tooltip placement={Position.TOP} content="Delete">
        <Button
          intent="danger"
          icon={IconNames.TRASH}
          variant="minimal"
          onClick={handleDeleteTeamClick}
        />
      </Tooltip>
    </Flex>
  );
}

export default TeamFormationActions;
