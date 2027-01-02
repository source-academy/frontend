import { NonIdealState, Spinner, SpinnerSize } from '@blueprintjs/core';
import { useTeamsQuery } from 'src/features/teamFormation/hooks/useTeamQueries';
import TeamFormationDashboard from 'src/features/teamFormation/TeamFormationDashboard';

import ContentDisplay from '../../../../commons/ui/ContentDisplay';

function TeamFormation() {
  const { data: teams } = useTeamsQuery();
  /* Display either a loading screen or a table with overviews. */
  const loadingDisplay = (
    <NonIdealState
      className="TeamFormation"
      description="Fetching teams..."
      icon={<Spinner size={SpinnerSize.LARGE} />}
    />
  );

  return (
    <ContentDisplay
      display={teams === undefined ? loadingDisplay : <TeamFormationDashboard teams={teams} />}
      fullWidth
    />
  );
}

export const Component = TeamFormation;
