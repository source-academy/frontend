import { useQueryClient } from '@tanstack/react-query';
import type { ColDef, IDatasource } from 'ag-grid-community';
import { themeAlpine } from 'ag-grid-community';
import { AgGridReact } from 'ag-grid-react';
import { useEffect, useMemo, useState } from 'react';
import default_avatar from 'src/assets/default-avatar.jpg';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import { useSession } from 'src/commons/hooks/useSession';
import LeaderboardDropdown from 'src/features/leaderboard/LeaderboardDropdown';
import LeaderboardExportButton from 'src/features/leaderboard/LeaderboardExportButton';
import LeaderboardPodium from 'src/features/leaderboard/LeaderboardPodium';
import type { LeaderboardRow } from 'src/features/leaderboard/LeaderboardTypes';
import { convertToRandomNumber } from 'src/features/leaderboard/LeaderboardUtils';
import { leaderboardQueries } from 'src/features/leaderboard/queries';
import classes from 'src/styles/Leaderboard.module.scss';

import leaderboardBackground from '../../../../assets/leaderboard_background.jpg';

const PAGE_SIZE = 25;

const columnDefs: ColDef<LeaderboardRow>[] = [
  {
    field: 'rank',
    headerName: 'Rank',
    flex: 84,
    sortable: true,
    cellRenderer: (params: any) => {
      const rank = params.value;
      const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : '';
      return `${rank} ${medal}`;
    },
  },
  {
    field: 'avatar',
    headerName: 'Avatar',
    flex: 180,
    sortable: false,
    cellRenderer: (params: any) => (
      <img
        src={params.value}
        alt="avatar"
        className={classes['avatar']}
        onError={e => (e.currentTarget.src = default_avatar)}
        style={{ flex: '40px', height: '40px', borderRadius: '50%' }}
      />
    ),
  },
  { field: 'name', headerName: 'Name', flex: 520, sortable: true },
  { field: 'xp', headerName: 'XP', flex: 414, sortable: true },
];

function OverallLeaderboard() {
  // Temporary loading of leaderboard background
  useEffect(() => {
    const originalBackground = document.body.style.background;
    document.body.style.background = `url(${leaderboardBackground}) center/cover no-repeat fixed`;
    return () => {
      // Cleanup
      document.body.style.background = originalBackground;
    };
  }, []);

  const { courseId } = useSession();
  const queryClient = useQueryClient();
  const visibleEntries = useAppSelector(
    store => store.session.topLeaderboardDisplay ?? Number.MAX_SAFE_INTEGER,
  );
  const [top3Leaderboard, setTop3Leaderboard] = useState<LeaderboardRow[]>([]);

  const dataSource = useMemo<IDatasource>(
    () => ({
      getRows: async ({ startRow, endRow, successCallback, failCallback }) => {
        const size = endRow - startRow;
        const query = leaderboardQueries.overall(courseId, startRow / size + 1, size);
        try {
          const { rows, userCount } = await queryClient.fetchQuery({ ...query, staleTime: 0 });
          const shown = rows.map(row => ({
            ...row,
            avatar: `/assets/Sample_Profile_${convertToRandomNumber(row.username)}.jpg`,
          }));
          if (startRow === 0) {
            setTop3Leaderboard(shown.slice(0, 3));
          }
          successCallback(shown, Math.min(userCount, visibleEntries));
        } catch {
          // The query client has told the user
          failCallback();
        }
      },
    }),
    [courseId, queryClient, visibleEntries],
  );

  return (
    <div className={classes['leaderboard-container']}>
      {/* Top 3 Ranking */}
      <LeaderboardPodium type="overall" data={top3Leaderboard} outputType={undefined} />

      <div className={classes['buttons-container']}>
        {/* Leaderboard Options Dropdown */}
        <LeaderboardDropdown />

        {/* Export Button */}
        <LeaderboardExportButton type="overall" />
      </div>

      {/* Leaderboard Table (Replaced with ag-Grid) */}
      <div className={classes['leaderboard-table-container']}>
        <AgGridReact
          theme={themeAlpine}
          pagination
          suppressCellFocus
          suppressMovableColumns
          paginationPageSizeSelector={false}
          columnDefs={columnDefs}
          rowModelType="infinite"
          paginationPageSize={PAGE_SIZE}
          domLayout="autoHeight"
          rowHeight={60}
          cacheBlockSize={PAGE_SIZE}
          maxBlocksInCache={5}
          datasource={dataSource}
        />
      </div>
    </div>
  );
}

export const Component = OverallLeaderboard;
