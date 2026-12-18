import { Tooltip } from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';
import { useCallback, useState } from 'react';
import type { AssessmentOverview } from 'src/commons/assessment/AssessmentTypes';
import { useSession } from 'src/commons/hooks/useSession';
import ControlButton from 'src/commons/ui/ControlButton';

import LLMStatsDialog from './llmStatsDialog/LLMStatsDialog';

type Props = {
  data: AssessmentOverview;
};

function LLMStatsCell({ data }: Props) {
  const { enableLlmGrading } = useSession();
  const [isDialogOpen, setDialogOpen] = useState(false);

  const handleOpen = useCallback(() => setDialogOpen(true), []);
  const handleClose = useCallback(() => setDialogOpen(false), []);

  if (!enableLlmGrading || !data.isLlmGraded) {
    return null;
  }

  return (
    <>
      <Tooltip content="LLM Statistics" placement="top">
        <ControlButton icon={IconNames.CHART} onClick={handleOpen} />
      </Tooltip>
      <LLMStatsDialog
        isOpen={isDialogOpen}
        onClose={handleClose}
        assessmentId={data.id}
        assessmentTitle={data.title}
        llmTotalInputTokens={data.llmTotalInputTokens}
        llmTotalOutputTokens={data.llmTotalOutputTokens}
        llmTotalCachedTokens={data.llmTotalCachedTokens}
        llmTotalCost={data.llmTotalCost}
      />
    </>
  );
}

export default LLMStatsCell;
