import type { ITabService } from '@sourceacademy/common-tabs';
import type { IChannel, IConduit, IPlugin } from '@sourceacademy/conductor/conduit';

import { createTypeWarningsPublisher, type TypeWarning } from './typeWarningsStore';

/** What a runner sends over `TYPE_WARNINGS_CHANNEL_ID` (py-slang's `TypeWarningsPlugin`). */
type TypeWarningsMessage = {
  type: 'warnings';
  source: string;
  warnings: TypeWarning[];
};

const TYPE_WARNINGS_CHANNEL_ID = '__type_warnings_channel__';

function isTypeWarning(value: unknown): value is TypeWarning {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const warning = value as Record<string, unknown>;
  return (
    typeof warning.message === 'string' &&
    typeof warning.line === 'number' &&
    typeof warning.column === 'number' &&
    typeof warning.endLine === 'number' &&
    typeof warning.endColumn === 'number'
  );
}

function isTypeWarningsMessage(value: unknown): value is TypeWarningsMessage {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const message = value as Record<string, unknown>;
  return (
    message.type === 'warnings' &&
    typeof message.source === 'string' &&
    Array.isArray(message.warnings) &&
    message.warnings.every(isTypeWarning)
  );
}

/**
 * Offers the type warnings that the running evaluator sends (advice about a program that still
 * runs) to the editor, which shows them while its text is the program that was checked.
 */
export default class TypeWarningsPlugin implements IPlugin {
  static readonly channelAttach = [TYPE_WARNINGS_CHANNEL_ID];
  readonly id: string = '__type_warnings_plugin_web';
  private readonly publisher: ReturnType<typeof createTypeWarningsPublisher>;

  constructor(_conduit: IConduit, [channel]: IChannel<unknown>[], tabService: ITabService) {
    this.publisher = createTypeWarningsPublisher(tabService);
    this.publisher.offerChecks(source => channel.send({ type: 'check', source }));
    channel.subscribe(message => {
      if (isTypeWarningsMessage(message)) {
        this.publisher.publish({ source: message.source, warnings: message.warnings });
      }
    });
  }

  public dispose(): void {
    this.publisher.dispose();
  }
}
