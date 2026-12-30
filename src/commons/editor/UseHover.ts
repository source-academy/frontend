import { Ace, Range as AceRange, require as acequire } from 'ace-builds';
import DOMPurify from 'dompurify';
import { useEffect } from 'react';
import classes from 'src/styles/HoverDocumentation.module.scss';

import type { EditorHook } from './Editor';
import { useAnalysis } from './useAnalysis';

/** Shows what the evaluator says about the name under the pointer, if it answers `hover`. */
const useHover: EditorHook = (inProps, outProps, reactAceRef) => {
  const analysis = useAnalysis();

  useEffect(() => {
    const editor = reactAceRef.current?.editor;
    if (!editor) {
      return;
    }
    const { HoverTooltip } = acequire('ace/tooltip');
    const tooltip = new HoverTooltip();
    tooltip.setDataProvider(async (event: any) => {
      const provider = analysis.current;
      if (!provider?.capabilities.hover) {
        return;
      }
      const session: Ace.EditSession = editor.session;
      const code = editor.getValue();
      const { row, column } = event.getDocumentPosition();
      const hover = await provider.hover(code, { line: row, character: column });
      // The evaluator answers later. Ace drops `lastEvent` when the pointer leaves the editor.
      const pointer = (tooltip.lastEvent as any)?.getDocumentPosition();
      if (
        !hover ||
        !pointer ||
        analysis.current !== provider ||
        editor.session !== session ||
        editor.getValue() !== code
      ) {
        return;
      }
      const { start, end } = hover.range;
      const range = new AceRange(start.line, start.character, end.line, end.character);
      if (!range.contains(pointer.row, pointer.column)) {
        return;
      }
      const node = document.createElement('div');
      node.className = classes.documentation;
      node.innerHTML = DOMPurify.sanitize(hover.docHTML);
      tooltip.showForRange(editor as any, range as any, node);
    });
    tooltip.addToEditor(editor as any);

    return () => {
      tooltip.removeFromEditor(editor as any);
      tooltip.hide(undefined as any);
      tooltip.destroy();
    };
  }, [reactAceRef, analysis]);

  return {};
};

export default useHover;
