import { Icon } from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';
import { Link } from 'react-router';
import classes from 'src/styles/Sicp.module.scss';

type Props = {
  children: React.ReactNode;
  id: string | undefined;
  onAnchor: React.RefCallback<HTMLAnchorElement>;
  top: number;
};

function AnchorLink({ id, onAnchor, children, top }: Props) {
  return (
    <div className={classes['sicp-anchor-link-container']}>
      {id && (
        <Link className={classes['sicp-anchor-link']} style={{ top }} ref={onAnchor} to={id}>
          <Icon icon={IconNames.LINK} />
        </Link>
      )}
      {children}
    </div>
  );
}

export default AnchorLink;
