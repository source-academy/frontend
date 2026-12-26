import type { Ace } from 'ace-builds';
import { Range as AceRange } from 'ace-builds';
import { useEffect } from 'react';

import {
  getRunPrepend,
  requestTypeCheck,
  useTypeChecksOffered,
  useTypeWarnings,
} from '../../features/conductor/typeWarningsStore';
import type { EditorHook } from './Editor';
import { checkedText, typeWarningAnnotations, typeWarningRanges } from './typeWarningAnnotations';
import { useActiveEvaluatorPath } from './useActiveAceMode';

/** How long the editor's text must stay as it is before it is sent to be checked. */
const TYPE_CHECK_PAUSE_MS = 700;

/**
 * Shows the type warnings that the selected evaluator has published (a type check of the program
 * that does not stop it from running) as warnings in the gutter, and as underlines of the range of
 * the finding, of the editor that holds the program that was checked. It compares with the text of the session that is shown, so a switch to
 * another file, and an edit, take the warnings away (and a switch back brings them back). After a
 * pause in the editing it asks the evaluator to check the text, once the evaluator (which takes
 * a while to load) offers that.
 */
const useTypeWarningsInEditor: EditorHook = (_inProps, _outProps, reactAceRef) => {
  const evaluatorPath = useActiveEvaluatorPath();
  const published = useTypeWarnings(evaluatorPath);
  const checksOffered = useTypeChecksOffered(evaluatorPath);

  useEffect(() => {
    const editor = reactAceRef.current?.editor;
    if (!editor) {
      return;
    }
    // Markers belong to a session: those of a session that is no longer shown are removed from it.
    let markers: { session: Ace.EditSession; id: number }[] = [];
    const clearMarkers = () => {
      markers.forEach(({ session, id }) => session.removeMarker(id));
      markers = [];
    };
    const show = () => {
      const { session } = editor;
      const code = session.getValue();
      const prepend = getRunPrepend();
      session.setAnnotations(typeWarningAnnotations(published, code, prepend));
      clearMarkers();
      markers = typeWarningRanges(published, code, prepend).map(range => ({
        session,
        id: session.addMarker(
          new AceRange(range.startRow, range.startColumn, range.endRow, range.endColumn),
          'ace_type_warning',
          'text',
        ),
      }));
    };
    // The text is checked once the student pauses, unless it is the text that was checked already.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const askForCheck = () => {
      clearTimeout(timer);
      if (!checksOffered) {
        return;
      }
      timer = setTimeout(() => {
        const code = editor.session.getValue();
        const text = checkedText(code, getRunPrepend());
        if (code.trim() !== '' && text.trimEnd() !== published?.source.trimEnd()) {
          requestTypeCheck(evaluatorPath, text);
        }
      }, TYPE_CHECK_PAUSE_MS);
    };
    const update = () => {
      show();
      askForCheck();
    };
    show();
    askForCheck();
    editor.on('changeSession', update);
    editor.on('change', update);
    return () => {
      clearTimeout(timer);
      editor.off('changeSession', update);
      editor.off('change', update);
      clearMarkers();
      editor.session.clearAnnotations();
    };
  }, [reactAceRef, published, evaluatorPath, checksOffered]);

  return {};
};

export default useTypeWarningsInEditor;
