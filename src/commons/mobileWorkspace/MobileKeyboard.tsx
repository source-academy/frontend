import { Ace } from 'ace-builds';
import { useRef, useState } from 'react';
import Draggable, { type DraggableEvent, type DraggableEventHandler } from 'react-draggable';
import Keyboard from 'react-simple-keyboard';
import classes from 'src/styles/MobileWorkspace.module.scss';

import {
  executeMobileKeyboardAction,
  MOBILE_KEYBOARD_ACTION_BUTTONS,
  MOBILE_KEYBOARD_DISPLAY,
  MOBILE_KEYBOARD_LAYOUT,
} from './mobileKeyboardActions';

type Props = {
  targetKeyboardInput: Ace.Editor | null;
};

function MobileKeyboard(props: Props) {
  const nodeRef = useRef<HTMLDivElement>(null);
  const [isKeyboardShown, setIsKeyboardShown] = useState(false);
  const [buttonContent, setButtonContent] = useState('ᐸ');
  const [keyboardPosition, setKeyboardPosition] = useState({ x: 0, y: 0 });
  const pendingKeyPressRef = useRef<{ editor: Ace.Editor; key: string } | null>(null);
  const [touchStartInfo, setTouchStartInfo] = useState({ x: 0, y: 0, time: 0 });

  const onDrag: DraggableEventHandler = (
    e: DraggableEvent,
    position: { x: number; y: number },
  ): void => {
    setKeyboardPosition(position);
  };

  const handlePreventDefault = (event: React.MouseEvent<HTMLButtonElement, MouseEvent>) => {
    event.preventDefault();
  };

  const handleHiding = (event: React.MouseEvent<HTMLButtonElement, MouseEvent>) => {
    if (isKeyboardShown) {
      //do hiding
      document.getElementById('mobile-keyboard-toggle')!.style.setProperty('display', 'none');
      document.getElementById('mobile-floating-toggle')!.style.setProperty('width', '42px');
      document.getElementById('mobile-floating-toggle')!.style.setProperty('opacity', '0.6');
      setButtonContent('ᐸ');
      setIsKeyboardShown(false);
    } else {
      //do showing
      document.getElementById('mobile-keyboard-toggle')!.style.setProperty('display', 'flex');
      document.getElementById('mobile-floating-toggle')!.style.setProperty('width', '99%');
      document.getElementById('mobile-floating-toggle')!.style.setProperty('opacity', '1');
      setButtonContent('ᐳ');
      setIsKeyboardShown(true);
    }
  };

  const clearPendingKeyPress = () => {
    pendingKeyPressRef.current = null;
  };

  const handleKeyPress = (button: string) => {
    if (!props.targetKeyboardInput || !button) {
      clearPendingKeyPress();
      return;
    }

    pendingKeyPressRef.current = {
      editor: props.targetKeyboardInput,
      key: button,
    };
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    // Get the touch coordinates and current time
    const touch = e.touches[0];
    setTouchStartInfo({
      x: touch.clientX,
      y: touch.clientY,
      time: e.timeStamp,
    });
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    // Compare the end position with the start position
    const touch = e.changedTouches[0];
    const deltaX = touch.clientX - touchStartInfo.x;
    const deltaY = touch.clientY - touchStartInfo.y;
    const deltaTime = e.timeStamp - touchStartInfo.time;

    // Define thresholds for what you consider a swipe vs a tap
    const swipeThreshold = 30; // pixels
    const tapThresholdTime = 200; // milliseconds

    if (
      Math.abs(deltaX) < swipeThreshold &&
      Math.abs(deltaY) < swipeThreshold &&
      deltaTime < tapThresholdTime
    ) {
      handleKeyRelease();
    } else {
      clearPendingKeyPress();
    }
  };

  const handleKeyRelease = () => {
    const pendingKeyPress = pendingKeyPressRef.current;
    clearPendingKeyPress();

    if (!pendingKeyPress) {
      return;
    }

    executeMobileKeyboardAction(pendingKeyPress.editor, pendingKeyPress.key);
  };

  const keyboardProps = {
    onKeyPress: handleKeyPress,
    disableButtonHold: true,
    baseClass: 'simple-keyboard-shortcut',
    layout: {
      default: MOBILE_KEYBOARD_LAYOUT,
    },
    display: MOBILE_KEYBOARD_DISPLAY,
    mergeDisplay: true,
    buttonTheme: [
      {
        class: 'mobile-editor-action',
        buttons: MOBILE_KEYBOARD_ACTION_BUTTONS,
      },
      {
        class: 'mobile-navigation',
        buttons: '{arrowleft} {arrowright}',
      },
      {
        class: 'big-buttons',
        buttons: '=== &&',
      },
    ],
    theme: 'hg-theme-default',
    preventMouseDownDefault: true,
    disableCaretPositioning: false,
  };

  return (
    <Draggable
      nodeRef={nodeRef}
      axis="y"
      handle="#floating-dragHandle"
      position={keyboardPosition}
      bounds={{ top: -200, left: 0, right: 0, bottom: +200 }}
      onDrag={onDrag}
    >
      <div
        ref={nodeRef}
        className={classes['mobile-floating-keyboard']}
        id="mobile-floating-toggle"
      >
        <button
          className={classes['mobile-floating-toggle']}
          onClick={handleHiding}
          onMouseDown={handlePreventDefault}
        >
          {buttonContent}
        </button>

        <div className={classes['mobile-keyboard-toggle-container']} id="mobile-keyboard-toggle">
          <div
            className={classes['mobile-keyboard-container']}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={clearPendingKeyPress}
          >
            <Keyboard {...keyboardProps} />
          </div>
        </div>

        <div id="floating-dragHandle">:</div>
      </div>
    </Draggable>
  );
}

export default MobileKeyboard;
