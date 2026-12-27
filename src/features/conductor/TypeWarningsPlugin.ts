import type { ITabService } from '@sourceacademy/common-tabs';
import {
  isTypeWarningsMessage,
  TYPE_WARNINGS_CHANNEL_ID,
  TYPE_WARNINGS_WEB_PLUGIN_ID,
  type TypeCheckRequest,
  type TypeWarningsMessage,
} from '@sourceacademy/common-type-warnings';
import type { IChannel, IConduit, IPlugin } from '@sourceacademy/conductor/conduit';

import { createTypeWarningsPublisher } from './typeWarningsStore';

/**
 * Offers the type warnings that the running evaluator sends (advice about a program that still
 * runs) to the editor, which shows them while its text is the program that was checked.
 */
export default class TypeWarningsPlugin implements IPlugin {
  static readonly channelAttach = [TYPE_WARNINGS_CHANNEL_ID];
  readonly id: string = TYPE_WARNINGS_WEB_PLUGIN_ID;
  private readonly publisher: ReturnType<typeof createTypeWarningsPublisher>;

  constructor(
    _conduit: IConduit,
    [channel]: IChannel<TypeWarningsMessage | TypeCheckRequest>[],
    tabService: ITabService,
  ) {
    this.publisher = createTypeWarningsPublisher(tabService);
    this.publisher.offerChecks(source =>
      channel.send({ type: 'check', source } satisfies TypeCheckRequest),
    );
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
