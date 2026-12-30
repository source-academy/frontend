import type { ComponentPropsWithRef } from 'react';
import classes from 'src/styles/Game.module.scss';

type Props = Pick<ComponentPropsWithRef<'div'>, 'ref' | 'children'>;

/** The element that the game and the game simulator draw into: Phaser finds it by its id. */
function GameDisplay({ ref, children }: Props) {
  return (
    <div id="game-display" className={classes['game-display']} ref={ref}>
      {children}
    </div>
  );
}

export default GameDisplay;
