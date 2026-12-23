import type { EditorCommandDescriptor } from '@sourceacademy/common-editor-commands';
import type { ITabService } from '@sourceacademy/common-tabs';
import type { IChannel, IConduit } from '@sourceacademy/conductor/conduit';
import { EditorCommandsWebPlugin } from '@sourceacademy/web-editor-commands';

import { createEditorCommandsPublisher } from './editorCommandsStore';

/** Offers the editor commands that the running evaluator declares to the editor. */
export default class EditorCommandsPlugin extends EditorCommandsWebPlugin {
  private publisher?: ReturnType<typeof createEditorCommandsPublisher>;

  constructor(conduit: IConduit, channels: IChannel<unknown>[], tabService: ITabService) {
    super(conduit, channels);
    this.publisher = createEditorCommandsPublisher(tabService);
    // A runner that declared before this constructor had finished was heard by `onCommands` with
    // no publisher.
    if (this.commands) {
      this.onCommands(this.commands);
    }
  }

  override onCommands(commands: EditorCommandDescriptor[]): void {
    this.publisher?.publish({
      commands,
      run: (commandId, code, cursor, selection) => this.run(commandId, code, cursor, selection),
    });
  }

  public dispose(): void {
    this.publisher?.dispose();
  }
}
