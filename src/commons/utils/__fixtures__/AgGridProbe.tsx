import type { AgGridReactProps } from 'ag-grid-react';

import { observeDatasource } from './gridObserver';

type Props = AgGridReactProps;

/** Stands in for the grid in a test of how the page feeds it rows. */
function AgGridProbe({ datasource }: Props) {
  observeDatasource(datasource);
  return null;
}

export default AgGridProbe;
