import type { AgGridReactProps } from 'ag-grid-react';
import { vi } from 'vitest';

export const observeDatasource = vi.fn<(datasource: AgGridReactProps['datasource']) => void>();
