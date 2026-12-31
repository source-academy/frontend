import '../editor/ace/loadAceModules';
import '../editor/ace/sourceTheme';

import { Classes } from '@blueprintjs/core';
import { Ace } from 'ace-builds';
import classNames from 'classnames';
import { useEffect, useRef } from 'react';
import AceEditor from 'react-ace';
import { useResponsive } from 'src/commons/hooks/useResponsive';
import editorClasses from 'src/styles/Editor.module.scss';
import classes from 'src/styles/Repl.module.scss';

import { useActiveAceMode } from '../editor/useActiveAceMode';
import { browseHistoryOrMove } from './replHistoryNavigation';
// source mode and chapter imported in Editor.tsx

export type ReplInputProps = {
  handleBrowseHistoryDown: () => void;
  handleBrowseHistoryUp: () => void;
  handleReplValueChange: (newCode: string) => void;
  handleReplEval: () => void;
  onFocus?: (editor: Ace.Editor) => void;
  onBlur?: () => void;
  replValue: string;
  /** Where in the history the input is browsing, or null if it is not. */
  browseIndex: number | null;
  disableScrolling?: boolean;
  /** Leaves out the editor, but not the buttons or the scrolling to new output. */
  inputHidden?: boolean;
  replButtons: Array<React.ReactElement | null>;
};

export function ReplInput(props: ReplInputProps) {
  const { onFocus, onBlur } = props;

  const replInput = useRef<AceEditor>(null);
  const replInputBottom = useRef<HTMLDivElement>(null);

  const { isDesktopBreakpoint } = useResponsive();

  // A recalled entry is set through the value prop, which react-ace applies by restoring the old
  // cursor position. After browsing, the cursor belongs at the end of the entry. The history
  // position says that an entry was recalled, which its text cannot: the history can hold the
  // same text twice, and browsing that does not move leaves the position alone.
  const previousBrowseIndex = useRef(props.browseIndex);

  const browse = (editor: Ace.Editor, direction: 'up' | 'down') => {
    browseHistoryOrMove(
      editor,
      direction,
      direction === 'up' ? props.handleBrowseHistoryUp : props.handleBrowseHistoryDown,
    );
  };
  const execEvaluate = () => {
    props.handleReplEval();
    if (replInputBottom.current && !props.disableScrolling) {
      /**
       * Ensures the REPL AceEditor input is always in view even after multiple REPL eval calls.
       * This feature is disabled in the mobile workspace as it interferes with the UX of the DraggableRepl.
       */
      replInputBottom.current.scrollIntoView();
    }
  };

  useEffect(() => {
    if (!replInput.current) {
      return;
    }
    const editor = replInput.current.editor;
    if (onFocus) {
      editor.on('focus', () => onFocus(editor));
    }
    if (onBlur) {
      editor.on('blur', onBlur);
    }
  });

  useEffect(() => {
    if (previousBrowseIndex.current !== props.browseIndex) {
      previousBrowseIndex.current = props.browseIndex;
      replInput.current?.editor.navigateFileEnd();
    }
  }, [props.browseIndex]);

  useEffect(() => {
    if (!replInputBottom.current || props.disableScrolling) {
      return;
    }
    if (replInputBottom.current.clientWidth >= window.innerWidth - 50) {
      /* There is a bug where
       *   if the workspace has been resized via re-resizable such that the
       *   has disappeared off the screen, width 63
       * then
       *   calling scrollIntoView would cause the Repl to suddenly take up 100%
       *   of the screen width. This pushes the editor off-screen so that the
       *   user can no longer resize the workspace at all
       * Fix: the if condition is true when the Repl has dissapeared off-screen.
       *   (-15 to account for the scrollbar */
    } else {
      replInputBottom.current.scrollIntoView();
    }
  });

  // react-ace's `mode` prop takes the short name and prepends `ace/mode/` itself.
  const mode = useActiveAceMode().replace(/^ace\/mode\//, '');

  const replButtons = () => props.replButtons;

  return (
    <>
      {!props.inputHidden && (
        <AceEditor
          className={classNames(classes['repl-react-ace'], editorClasses['react-ace'])}
          mode={mode}
          theme="source"
          height="1px"
          width="100%"
          value={props.replValue}
          onChange={props.handleReplValueChange}
          commands={[
            {
              name: 'browseHistoryDown',
              bindKey: {
                win: 'Down',
                mac: 'Down',
              },
              exec: editor => browse(editor, 'down'),
            },
            {
              name: 'browseHistoryUp',
              bindKey: {
                win: 'Up',
                mac: 'Up',
              },
              exec: editor => browse(editor, 'up'),
            },
            {
              name: 'evaluate',
              bindKey: {
                win: 'Shift-Enter',
                mac: 'Shift-Enter',
              },
              exec: execEvaluate,
            },
          ]}
          minLines={1}
          maxLines={20}
          fontSize={17}
          highlightActiveLine={false}
          showGutter={false}
          showPrintMargin={false}
          setOptions={{
            fontFamily: "'Inconsolata', 'Consolas', monospace",
          }}
          ref={replInput}
        />
      )}
      <div className={classNames(Classes.BUTTON_GROUP, Classes.DARK)}>{replButtons()}</div>
      {isDesktopBreakpoint && <div ref={replInputBottom} />}
    </>
  );
}
