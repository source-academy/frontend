import type { Ace } from 'ace-builds';
import { Range as AceRange } from 'ace-builds';
import { useEffect } from 'react';

import { getRunPrepend, useTypeWarnings } from '../../features/conductor/typeWarningsStore';
import type { EditorHook } from './Editor';
import { typeWarningAnnotations, typeWarningRanges } from './typeWarningAnnotations';
import { useActiveEvaluatorPath } from './useActiveAceMode';

/**
 * Shows the type warnings that the selected evaluator has published (a type check of the program
 * that does not stop it from running) as warnings in the gutter, and as underlines of the range of
 * the finding, of the editor that holds the program that was checked. It compares with the text of the session that is shown, so a switch to
 * another file, and an edit, take the warnings away (and a switch back brings them back).
 */
const useTypeWarningsInEditor: EditorHook = (_inProps, _outProps, reactAceRef) => {
  const published = useTypeWarnings(useActiveEvaluatorPath());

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
    show();
    editor.on('changeSession', show);
    editor.on('change', show);
    return () => {
      editor.off('changeSession', show);
      editor.off('change', show);
      clearMarkers();
      editor.session.clearAnnotations();
    };
  }, [reactAceRef, published]);

  return {};
};

export default useTypeWarningsInEditor;
