import classNames from 'classnames';
import { useRef } from 'react';
import Draggable, { type DraggableEventHandler } from 'react-draggable';
import classes from 'src/styles/MobileWorkspace.module.scss';

import Repl, { type ReplProps } from '../repl/Repl';

type Props = {
  position: { x: number; y: number };
  onDrag: DraggableEventHandler;
  disabled: boolean;
  replProps: ReplProps;
};

function DraggableRepl(props: Props) {
  const nodeRef = useRef<HTMLDivElement>(null);

  return (
    <Draggable
      nodeRef={nodeRef}
      axis="y"
      handle="#dragHandle"
      position={props.position}
      bounds={{ top: -500, left: 0, right: 0, bottom: 0 }}
      onDrag={props.onDrag}
      disabled={props.disabled}
    >
      <div ref={nodeRef} className={classes['mobile-draggable']}>
        {!props.disabled ? (
          <div className={classNames(classes['handle'], classes['enabled'])} id="dragHandle">
            {['1', '2', '3'].map(i => (
              <div className={classes['circle']} key={i} />
            ))}
          </div>
        ) : (
          <div className={classNames(classes['handle'], classes['disabled'])} id="draghandle">
            {['1', '2', '3'].map(i => (
              <div className={classes['circle']} key={i} />
            ))}
          </div>
        )}
        <div className={classes['REPL-content']}>
          <Repl {...props.replProps} />
        </div>
      </div>
    </Draggable>
  );
}

export default DraggableRepl;
