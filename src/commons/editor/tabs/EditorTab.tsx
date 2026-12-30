import { Card, Icon } from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';
import classNames from 'classnames';
import classes from 'src/styles/EditorTabs.module.scss';

type Props = {
  filePath: string;
  isActive: boolean;
  setActive: () => void;
  remove: () => void;
};

function EditorTab({ filePath, isActive, setActive, remove }: Props) {
  const onClick = (e: React.MouseEvent<HTMLElement>) => {
    // Stop the click event from propagating to the parent component.
    e.stopPropagation();
    remove();
  };

  return (
    <Card
      className={classNames(classes['editor-tab'], {
        [classes['selected']!]: isActive,
      })}
      onClick={setActive}
    >
      {filePath}
      <Icon className={classes['remove-button']} icon={IconNames.SMALL_CROSS} onClick={onClick} />
    </Card>
  );
}

export default EditorTab;
