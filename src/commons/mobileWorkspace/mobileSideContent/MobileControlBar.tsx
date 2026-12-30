import { Button, Popover } from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';
import classes from 'src/styles/MobileWorkspace.module.scss';

import type { ControlBarProps } from '../../controlBar/ControlBar';

function MobileControlBar(props: ControlBarProps) {
  const controlBarMenu = (
    <div className={classes['mobile-control-bar']}>
      {props.editorButtons}
      {props.flowButtons}
      {props.editingWorkspaceButtons}
    </div>
  );

  return (
    <Popover content={controlBarMenu} autoFocus={false}>
      <Button
        variant="minimal"
        icon={IconNames.COG}
        className={classes['mobile-control-bar-button']}
      />
    </Popover>
  );
}

export default MobileControlBar;
