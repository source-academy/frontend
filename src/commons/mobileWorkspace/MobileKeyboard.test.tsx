import { fireEvent, render } from '@testing-library/react';
import type { Ace } from 'ace-builds';
import classes from 'src/styles/MobileWorkspace.module.scss';
import { describe, expect, test, vi } from 'vitest';

import MobileKeyboard from './MobileKeyboard';

function createMockEditor(readOnly = false) {
  return {
    getReadOnly: vi.fn(() => readOnly),
    navigateLeft: vi.fn(),
    navigateRight: vi.fn(),
    remove: vi.fn(),
    insert: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    toggleCommentLines: vi.fn(),
    indent: vi.fn(),
    blockOutdent: vi.fn(),
  };
}

function makeTouch(clientX: number, clientY = 10) {
  return {
    clientX,
    clientY,
  };
}

function dispatchTap(container: HTMLElement, target: Element, startTime = 100, endTime = 150) {
  fireEvent.touchStart(container, {
    touches: [makeTouch(10)],
    timeStamp: startTime,
  });
  fireEvent.pointerDown(target);
  fireEvent.touchEnd(container, {
    changedTouches: [makeTouch(10)],
    timeStamp: endTime,
  });
}

describe('MobileKeyboard', () => {
  test('merges action labels with default simple-keyboard labels for tab and arrows', () => {
    const editor = createMockEditor();
    const { container } = render(
      <MobileKeyboard targetKeyboardInput={editor as unknown as Ace.Editor} />,
    );

    expect(container.querySelector('[data-skbtn="{undo}"]')?.textContent).toBe('Undo');
    expect(container.querySelector('[data-skbtn="{redo}"]')?.textContent).toBe('Redo');
    expect(container.querySelector('[data-skbtn="{comment}"]')?.textContent).toBe('Comment');
    expect(container.querySelector('[data-skbtn="{outdent}"]')?.textContent).toBe('Outdent');
    expect(container.querySelector('[data-skbtn="{indent}"]')?.textContent).toBe('Indent');
    expect(container.querySelector('[data-skbtn="{tab}"]')?.textContent).toBe('tab');
    expect(container.querySelector('[data-skbtn="{arrowleft}"]')?.textContent).toBe('←');
    expect(container.querySelector('[data-skbtn="{arrowright}"]')?.textContent).toBe('→');
  });

  test('executes a tapped action once and ignores a subsequent tap on the container gap', () => {
    const editor = createMockEditor();
    const { container } = render(
      <MobileKeyboard targetKeyboardInput={editor as unknown as Ace.Editor} />,
    );
    const keyboardContainer = container.querySelector(
      `.${classes['mobile-keyboard-container']}`,
    ) as HTMLElement;
    const undoButton = container.querySelector('[data-skbtn="{undo}"]') as HTMLElement;

    dispatchTap(keyboardContainer, undoButton, 100, 150);
    expect(editor.undo).toHaveBeenCalledTimes(1);

    fireEvent.touchStart(keyboardContainer, {
      touches: [makeTouch(10)],
      timeStamp: 300,
    });
    fireEvent.touchEnd(keyboardContainer, {
      changedTouches: [makeTouch(10)],
      timeStamp: 350,
    });
    expect(editor.undo).toHaveBeenCalledTimes(1);
  });

  test('clears a pending key after a rejected swipe so a later gap tap does not run it', () => {
    const editor = createMockEditor();
    const { container } = render(
      <MobileKeyboard targetKeyboardInput={editor as unknown as Ace.Editor} />,
    );
    const keyboardContainer = container.querySelector(
      `.${classes['mobile-keyboard-container']}`,
    ) as HTMLElement;
    const undoButton = container.querySelector('[data-skbtn="{undo}"]') as HTMLElement;

    fireEvent.touchStart(keyboardContainer, {
      touches: [makeTouch(10)],
      timeStamp: 100,
    });
    fireEvent.pointerDown(undoButton);
    fireEvent.touchEnd(keyboardContainer, {
      changedTouches: [makeTouch(60)],
      timeStamp: 150,
    });
    expect(editor.undo).not.toHaveBeenCalled();

    fireEvent.touchStart(keyboardContainer, {
      touches: [makeTouch(10)],
      timeStamp: 300,
    });
    fireEvent.touchEnd(keyboardContainer, {
      changedTouches: [makeTouch(10)],
      timeStamp: 350,
    });
    expect(editor.undo).not.toHaveBeenCalled();
  });
});
