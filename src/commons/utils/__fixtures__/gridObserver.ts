import type { AgGridReactProps } from 'ag-grid-react';
import { vi } from 'vitest';

export const observeGrid = vi.fn<(props: AgGridReactProps) => void>();
