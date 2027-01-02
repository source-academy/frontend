import { useQuery } from '@tanstack/react-query';
import type { ColDef } from 'ag-grid-community';
import { AgGridReact } from 'ag-grid-react';
import { startCase } from 'lodash-es';
import { useSession } from 'src/commons/hooks/useSession';
import { themeSource } from 'src/commons/ui/agGrid/theme';
import { dashboardQueries } from 'src/features/dashboard/queries';

import ContentDisplay from '../../../commons/ui/ContentDisplay';

const defaultColumnDefs: ColDef = {
  flex: 1,
  filter: true,
  resizable: true,
  sortable: true,
};

function Dashboard() {
  const { courseId } = useSession();
  const { data: gradingSummary } = useQuery({
    ...dashboardQueries.gradingSummary(courseId),
    enabled: courseId !== undefined,
    // Grading changes it
    staleTime: 0,
  });

  const columnDefs = gradingSummary?.cols.map(e => {
    return {
      headerName: startCase(e),
      field: e,
    };
  });

  const content = (
    <div className="Dashboard">
      <div className="Grid">
        <AgGridReact
          theme={themeSource}
          domLayout="autoHeight"
          columnDefs={columnDefs ?? []}
          defaultColDef={defaultColumnDefs}
          rowData={gradingSummary?.rows ?? []}
          rowHeight={30}
          suppressCellFocus
          suppressMovableColumns
        />
      </div>
    </div>
  );

  return (
    <div>
      <ContentDisplay display={content} />
    </div>
  );
}

export const Component = Dashboard;
