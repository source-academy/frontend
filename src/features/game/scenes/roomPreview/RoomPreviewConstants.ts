import * as Phaser from 'phaser';

import FontAssets from '../../assets/FontAssets';
import { screenSize } from '../../commons/CommonConstants';
import type { BitmapFontStyle } from '../../commons/CommonTypes';

export const verifiedStyle: BitmapFontStyle = {
  key: FontAssets.pixelFont.key,
  size: 20,
  align: Phaser.GameObjects.BitmapText.ALIGN_CENTER,
};

export const RoomConstants = {
  assessmentNumber: 'MYROOM',
  verifiedText: 'VERIFIED',
  tag: { width: 128, height: 50 },
  hoverTagTextConfig: { x: 64, y: 0, oriX: 0.5, oriY: 0.55 },
  refreshButton: { x: 0.95 * screenSize.x, y: 0.92 * screenSize.y },
};
