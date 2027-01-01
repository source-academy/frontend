import { IconNames } from '@blueprintjs/icons';
import { createGrid, type GridOptions } from 'ag-grid-community';
import { showApiError } from 'src/commons/api/showApiError';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import ControlButton from 'src/commons/ui/ControlButton';
import classes from 'src/styles/GroundControl.module.scss';

import { getPopularVoteLeaderboard } from '../api';

type Props = {
  assessmentId: number;
};

function ExportVoteLeaderboardButton({ assessmentId }: Props) {
  const visibleEntries = useAppSelector(store => store.session.topContestLeaderboardDisplay);

  // onClick handler for fetching popular vote leaderboard, putting it into a grid and exporting data
  const exportPopularVoteLeaderboardToCsv = async () => {
    const popularVoteLeaderboard = await getPopularVoteLeaderboard(
      assessmentId,
      visibleEntries,
    ).catch(showApiError);
    const gridContainer = document.createElement('div');
    const gridOptions: GridOptions = {
      rowData: popularVoteLeaderboard,
      columnDefs: [{ field: 'student_name' }, { field: 'answer' }, { field: 'final_score' }],
      // With the overlay, the export waits, and would run after the grid is destroyed
      suppressOverlays: ['exporting'],
    };
    const api = createGrid(gridContainer, gridOptions);
    api.exportDataAsCsv();
    api.destroy();
  };

  return (
    <div className={classes['control-button-container']}>
      <ControlButton
        icon={IconNames.PEOPLE}
        onClick={exportPopularVoteLeaderboardToCsv}
        label="Export Popular Vote Leaderboard"
      />
    </div>
  );
}

export default ExportVoteLeaderboardButton;
