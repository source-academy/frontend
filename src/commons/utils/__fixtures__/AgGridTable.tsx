import type { ColDef, IDatasource } from 'ag-grid-community';
import { useEffect, useState } from 'react';

type Props = {
  columnDefs: ColDef[];
  rowData?: any[];
  datasource?: IDatasource;
  paginationPageSize?: number;
};

/** Stands in for the grid, which shows no rows without a layout: a plain table, one page at a time. */
function AgGridTable({ columnDefs, rowData, datasource, paginationPageSize = 10 }: Props) {
  const [page, setPage] = useState(0);
  const [loaded, setLoaded] = useState<{ rows: any[]; count?: number }>({ rows: [] });

  useEffect(() => {
    datasource?.getRows({
      startRow: page * paginationPageSize,
      endRow: (page + 1) * paginationPageSize,
      successCallback: (rows: any[], count?: number) => setLoaded({ rows, count }),
      failCallback: () => setLoaded({ rows: [] }),
    } as any);
  }, [datasource, page, paginationPageSize]);

  return (
    <>
      <table data-count={loaded.count}>
        <thead>
          <tr>
            {columnDefs.map(column => (
              <th key={column.field}>{column.headerName}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(rowData ?? loaded.rows).map((row, index) => (
            <tr key={index}>
              {columnDefs.map(({ field, cellRenderer: Cell }) => (
                <td key={field}>
                  {Cell ? <Cell value={row[field!]} data={row} /> : String(row[field!])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <button onClick={() => setPage(page + 1)}>Next page</button>
    </>
  );
}

export default AgGridTable;
