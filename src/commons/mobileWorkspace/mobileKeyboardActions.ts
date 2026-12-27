import { Ace } from 'ace-builds';

const SPACED_OPERATORS = new Set(['+', '-', '*', '/', '%', '=>', '===', '&&', '||']);

export const MOBILE_KEYBOARD_LAYOUT = [
  '{undo} {redo} {comment} {outdent} {indent} { } ( ) " \' _ => ; {tab} && || ! < > = === + - * / % // {arrowleft} {arrowright}',
];

export const MOBILE_KEYBOARD_DISPLAY = {
  '{undo}': 'Undo',
  '{redo}': 'Redo',
  '{comment}': 'Comment',
  '{outdent}': 'Outdent',
  '{indent}': 'Indent',
};

export const MOBILE_KEYBOARD_ACTION_BUTTONS = '{undo} {redo} {comment} {outdent} {indent}';

export function executeMobileKeyboardAction(editor: Ace.Editor, key: string): void {
  switch (key) {
    case '{arrowleft}':
      editor.navigateLeft();
      return;
    case '{arrowright}':
      editor.navigateRight();
      return;
    case '{bksp}':
      editor.remove('left');
      return;
    case '{tab}':
      editor.insert('\t');
      return;
    case '{undo}':
      if (editor.getReadOnly()) {
        return;
      }
      editor.undo();
      return;
    case '{redo}':
      if (editor.getReadOnly()) {
        return;
      }
      editor.redo();
      return;
    case '{comment}':
      if (editor.getReadOnly()) {
        return;
      }
      editor.toggleCommentLines();
      return;
    case '{indent}':
      if (editor.getReadOnly()) {
        return;
      }
      editor.indent();
      return;
    case '{outdent}':
      if (editor.getReadOnly()) {
        return;
      }
      editor.blockOutdent();
      return;
    default:
      if (SPACED_OPERATORS.has(key)) {
        editor.insert(' ' + key + ' ');
      } else {
        editor.insert(key);
      }
  }
}
