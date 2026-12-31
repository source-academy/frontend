import type { AgGridReactProps } from 'ag-grid-react';

type Props = AgGridReactProps;

/**
 * Stands in for the grid: jsdom has no layout, so the real one draws only its first columns. Each
 * cell is drawn by its column's renderer, or shows its value.
 */
function AgGridRows({ rowData, columnDefs }: Props) {
  return (
    <table>
      <tbody>
        {rowData?.map((data: any, row) => (
          <tr key={row}>
            {columnDefs?.map((column: any, index) => {
              const Cell = column.cellRenderer;
              const value = data[column.field];
              return (
                <td key={index}>
                  {Cell ? <Cell {...column.cellRendererParams} data={data} value={value} /> : value}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default AgGridRows;
