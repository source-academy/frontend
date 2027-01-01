import ControlBar from 'src/commons/controlBar/ControlBar';
import ControlBarCloseButton from 'src/commons/controlBar/ControlBarCloseButton';
import Playground from 'src/features/playground/Playground';

type Props = {
  initialEditorValueHash: string;
  prependLength?: number;
  onClose: () => void;
  /** Puts the editor in the frame of the place where the snippet is. */
  children: (editor: React.ReactNode) => React.ReactNode;
};

function SnippetEditor({ initialEditorValueHash, prependLength, onClose, children }: Props) {
  return (
    <>
      <ControlBar
        editorButtons={[]}
        flowButtons={[]}
        editingWorkspaceButtons={[<ControlBarCloseButton key="close" handleClose={onClose} />]}
      />
      {children(
        <Playground
          isSicpEditor
          initialEditorValueHash={initialEditorValueHash}
          prependLength={prependLength}
        />,
      )}
    </>
  );
}

export default SnippetEditor;
