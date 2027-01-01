import { IconNames } from '@blueprintjs/icons';
import { showApiError } from 'src/commons/api/showApiError';
import ControlButton from 'src/commons/ui/ControlButton';
import classes from 'src/styles/GroundControl.module.scss';

import { dispatchContestXp } from '../api';

type Props = {
  assessmentId: number;
};

function CalculateContestScoreButton({ assessmentId }: Props) {
  return (
    <div className={classes['control-button-container']}>
      <ControlButton
        icon={IconNames.AddRowTop}
        onClick={async () => {
          dispatchContestXp(assessmentId).catch(showApiError);
        }}
        label="Dispatch Contest XP"
      />
    </div>
  );
}

export default CalculateContestScoreButton;
