import { act, render, waitFor } from '@testing-library/react';
import { getGridApi } from 'ag-grid-community';
import { beforeAll, describe, expect, test, vi } from 'vitest';

import { initializeAgGridModules } from '../../../../bootstrap/agGrid';
import type { AssessmentConfiguration } from '../../../../commons/assessment/AssessmentTypes';
import AssessmentConfigPanel from './AssessmentConfigPanel';

describe('AssessmentConfigPanel', () => {
  beforeAll(initializeAgGridModules);

  test('renames an assessment type without writing into the configuration it was given', async () => {
    // As the store hands them out
    const configs = [
      Object.freeze({ assessmentConfigId: 1, type: 'Missions' }) as AssessmentConfiguration,
    ];
    const onChange = vi.fn();
    const { container } = render(
      <AssessmentConfigPanel
        configs={configs}
        initialConfigs={configs}
        onChange={onChange}
        onHasChangesChange={vi.fn()}
      />,
    );

    const row = await waitFor(() => {
      const found = getGridApi(container.querySelector('.ag-root-wrapper'))?.getRowNode('1');
      expect(found).toBeDefined();
      return found!;
    });
    // Writes the way a typed edit of the cell does
    act(() => void row.setDataValue('type', 'Quests'));

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith([{ assessmentConfigId: 1, type: 'Quests' }]),
    );
  });
});
