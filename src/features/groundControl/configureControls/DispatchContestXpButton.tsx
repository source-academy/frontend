import { IconNames } from '@blueprintjs/icons';
import { useTokens } from 'src/commons/hooks/useTokens';
import { dispatchContestXp } from 'src/commons/sagas/RequestsSaga';
import ControlButton from 'src/commons/ui/ControlButton';
import classes from 'src/styles/GroundControl.module.scss';

type Props = {
  assessmentId: number;
};

function CalculateContestScoreButton({ assessmentId }: Props) {
  const tokens = useTokens();

  return (
    <div className={classes['control-button-container']}>
      <ControlButton
        icon={IconNames.AddRowTop}
        onClick={async () => {
          dispatchContestXp(assessmentId, tokens);
        }}
        label="Dispatch Contest XP"
      />
    </div>
  );
}

export default CalculateContestScoreButton;
