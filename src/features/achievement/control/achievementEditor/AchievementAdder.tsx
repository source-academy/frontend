import { Button } from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';
import { useAchievementDraftActions } from 'src/features/achievement/AchievementDraftContext';
import classes from 'src/styles/AchievementControl.module.scss';

import { achievementTemplate } from './AchievementTemplate';

type Props = {
  allowNewUuid: boolean;
  setNewUuid: (uuid: string) => void;
};

function AchievementAdder({ allowNewUuid, setNewUuid }: Props) {
  const draft = useAchievementDraftActions();

  const addAchievement = () => setNewUuid(draft.insertAchievement(achievementTemplate));

  return (
    <Button
      className={classes['command-button']}
      disabled={!allowNewUuid}
      icon={IconNames.NEW_OBJECT}
      onClick={addAchievement}
      text="Create Achievement"
    />
  );
}

export default AchievementAdder;
