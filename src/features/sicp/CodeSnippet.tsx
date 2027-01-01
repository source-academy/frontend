import { Card, Elevation, Pre } from '@blueprintjs/core';
import { Resizable } from 're-resizable';
import { useCallback } from 'react';
import { PrismLight as SyntaxHighlighter } from 'react-syntax-highlighter';
import { useResponsive } from 'src/commons/hooks/useResponsive';
import SnippetEditor from 'src/features/sicp/SnippetEditor';
import { SourceTheme } from 'src/features/sicp/SourceTheme';
import { useCodeSnippetContext } from 'src/features/sicp/useCodeSnippetContext';
import classes from 'src/styles/Sicp.module.scss';

export type CodeSnippetProps = OwnProps;
type OwnProps = {
  body: string;
  output: string;
  id: string;
  initialEditorValueHash: string;
  prependLength: number | undefined;
  language?: string;
};

const resizableProps = {
  enable: {
    top: false,
    right: false,
    bottom: true,
    left: false,
    topRight: false,
    bottomRight: false,
    bottomLeft: false,
    topLeft: false,
  },
  defaultSize: {
    width: '100%',
    height: '500px',
  },
  minHeight: '250px',
  maxHeight: '2000px',
};

function CodeSnippet({
  body,
  output,
  id,
  initialEditorValueHash,
  prependLength,
  language,
}: CodeSnippetProps) {
  const context = useCodeSnippetContext();
  const { isMobileBreakpoint } = useResponsive();

  const handleOpen = () => {
    context.setActive(id);
  };

  const handleClose = useCallback(() => {
    context.setActive('0');
  }, [context]);

  return (
    <div className={classes['sicp-code-snippet']}>
      {context.active === id ? (
        <div className={classes['sicp-code-snippet-open']}>
          <SnippetEditor
            initialEditorValueHash={initialEditorValueHash}
            prependLength={prependLength}
            onClose={handleClose}
          >
            {editor => {
              const workspace = (
                <div className={classes['sicp-workspace-container-container']}>{editor}</div>
              );
              return isMobileBreakpoint ? (
                workspace
              ) : (
                <div className={classes['sicp-code-snippet-desktop-open']}>
                  <Resizable {...resizableProps}>{workspace}</Resizable>
                </div>
              );
            }}
          </SnippetEditor>
        </div>
      ) : (
        <Card className={classes['sicp-code-snippet-closed']} interactive elevation={Elevation.TWO}>
          <SyntaxHighlighter language={language} style={SourceTheme} onClick={handleOpen}>
            {body}
          </SyntaxHighlighter>
        </Card>
      )}
      {output && (
        <Pre>
          <em>{output}</em>
        </Pre>
      )}
    </div>
  );
}

export default CodeSnippet;
