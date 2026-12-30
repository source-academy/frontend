import { Card, Elevation } from '@blueprintjs/core';
import classNames from 'classnames';
import { useEffect } from 'react';
import classes from 'src/styles/ContentDisplay.module.scss';

export type ContentDisplayProps = {
  fullWidth?: boolean;
  display: React.ReactElement;
  onLoad?: () => void;
};

function ContentDisplay({ fullWidth, display, onLoad }: ContentDisplayProps) {
  useEffect(() => {
    onLoad?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    // The plain class name is there for the overrides in _academy.scss.
    <div className={classNames('ContentDisplay', classes['ContentDisplay'], 'row center-xs')}>
      <div
        className={`${
          fullWidth ? 'col-md-12' : 'col-md-10 col-xs-11'
        } contentdisplay-content-parent`}
      >
        <Card className="contentdisplay-content" elevation={Elevation.THREE}>
          {display}
        </Card>
      </div>
    </div>
  );
}

export default ContentDisplay;
