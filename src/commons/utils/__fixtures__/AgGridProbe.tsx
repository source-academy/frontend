import type { AgGridReactProps } from 'ag-grid-react';

import { observeGrid } from './gridObserver';

type Props = AgGridReactProps;

/** Stands in for the grid in a test of what the page gives it. */
function AgGridProbe(props: Props) {
  observeGrid(props);
  return null;
}

export default AgGridProbe;
