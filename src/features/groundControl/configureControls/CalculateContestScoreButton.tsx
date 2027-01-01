import { IconNames } from '@blueprintjs/icons';
import { showApiError } from 'src/commons/api/showApiError';
import ControlButton from 'src/commons/ui/ControlButton';
import classes from 'src/styles/GroundControl.module.scss';

import { calculateContestScore } from '../api';

type Props = {
  assessmentId: number;
};

function CalculateContestScoreButton({ assessmentId }: Props) {
  return (
    <div className={classes['control-button-container']}>
      <ControlButton
        icon={IconNames.CALCULATOR}
        onClick={async () => {
          calculateContestScore(assessmentId).catch(showApiError);
        }}
        label="Calculate Contest Score"
      />
    </div>
  );
}

export default CalculateContestScoreButton;
