import type { ComponentPropsWithRef } from 'react';
import classes from 'src/styles/Game.module.scss';

/** The element that the game and the game simulator draw into: Phaser finds it by its id. */
function GameDisplay(props: Pick<ComponentPropsWithRef<'div'>, 'ref' | 'children'>) {
  return <div id="game-display" className={classes['game-display']} {...props} />;
}

export default GameDisplay;
