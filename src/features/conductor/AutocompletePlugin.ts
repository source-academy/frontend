import type {
  AceRules,
  AnalysisCapabilities,
  AutoCompleteEntry,
  ModeFunction,
  SyntaxHighlightData,
} from '@sourceacademy/common-autocomplete';
import type { ITabService } from '@sourceacademy/common-tabs';
import type { IChannel, IConduit } from '@sourceacademy/conductor/conduit';
import { BaseAutoCompleteWebPlugin } from '@sourceacademy/web-autocomplete';
import type { Editor } from 'ace-builds';
import ace, { require as acequire } from 'ace-builds/src-noconflict/ace';
import type { EventChannel, Unsubscribe } from 'redux-saga';
import { eventChannel } from 'redux-saga';

import { isAceModuleDefined, loadAceModules } from '../../commons/editor/ace/loadAceModules';
import { createAnalysisPublisher } from './analysisStore';
import { isKeywordMapperToken } from './autocompleteHighlightRules';
import { createAutocompleteModePublisher, normalizeAceModeId } from './autocompleteModeStore';

export default class AutoCompletePlugin extends BaseAutoCompleteWebPlugin {
  private currentMode: string | null = null;
  private modePublisher?: ReturnType<typeof createAutocompleteModePublisher>;
  private analysisPublisher?: ReturnType<typeof createAnalysisPublisher>;
  private disposed = false;

  constructor(conduit: IConduit, channels: IChannel<unknown>[], tabService: ITabService) {
    super(conduit, channels);
    this.modePublisher = createAutocompleteModePublisher(tabService);
    this.analysisPublisher = createAnalysisPublisher(tabService);
    // A runner that announced before this constructor had finished (with a conduit, the messages
    // come later, but not in every harness) was heard by `onAnalysisCapabilities` with no publisher.
    if (this.analysisCapabilities) {
      this.onAnalysisCapabilities(this.analysisCapabilities);
    }
  }

  /** The runner has said which analyses it answers: offer them to the editor. */
  override onAnalysisCapabilities(capabilities: AnalysisCapabilities): void {
    this.analysisPublisher?.publish({
      capabilities,
      occurrences: (code, position) => this.occurrences(code, position),
      definition: (code, position) => this.definition(code, position),
      scope: (code, position) => this.scope(code, position),
      hover: (code, position) => this.hover(code, position),
    });
  }

  public getMode(): string | null {
    return this.currentMode;
  }

  public dispose(): void {
    this.disposed = true;
    this.modePublisher?.dispose();
    this.analysisPublisher?.dispose();
  }

  loadHighlightRules(data: AceRules) {
    const oop = acequire('ace/lib/oop');
    const TextHighlightRules = acequire('ace/mode/text_highlight_rules').TextHighlightRules;
    const CustomHighlightRules = function (this: any) {
      for (const state in data) {
        data[state].forEach(rule => {
          if ('token' in rule && isKeywordMapperToken(rule.token)) {
            const { map, defaultToken } = rule.token;
            rule.token = this.createKeywordMapper(map, defaultToken);
          }
        });
      }
      this.$rules = data;
      this.normalizeRules();
    };
    oop.inherits(CustomHighlightRules, TextHighlightRules);
    return CustomHighlightRules;
  }

  /**
   * An evaluator's mode borrows folding, indentation and outdentation from Ace's own modes
   * (`hookFrom`), which must be loaded before the mode is defined. A folding mode lives in the file
   * of a language's mode, so a language that hooks into one also hooks into that language's mode
   * (`ace/mode/<language>`) for indentation, which is what is loaded here.
   */
  private async loadHookedModes(data: SyntaxHighlightData): Promise<void> {
    const hooks: string[] = [data.foldingRules.hookFrom];
    for (const hook of [data.indents, data.outdents, data.autoOutdent]) {
      if (typeof hook !== 'function') {
        hooks.push(hook.hookFrom);
      }
    }
    await loadAceModules(hooks.filter(id => /^ace\/mode\/[^/]+$/.test(id)));
    for (const id of hooks) {
      if (!isAceModuleDefined(id)) {
        console.error(`Ace module "${id}", hooked into by mode "${data.id}", could not be loaded`);
      }
    }
  }

  async loadMode(data: SyntaxHighlightData) {
    await this.loadHookedModes(data);
    if (this.disposed) {
      return;
    }
    const TextMode = acequire('ace/mode/text').Mode;
    const highlightRules = this.loadHighlightRules(data.highlightRules);
    const modeId = normalizeAceModeId(data.id);
    const textMode = new TextMode();
    const loadSynchronousModeMethod = (definition: ModeFunction, method: string) => {
      if (typeof definition === 'function') {
        // Conductor RPC calls return promises, while Ace invokes these hooks synchronously.
        // Keep editing responsive with TextMode's implementation until the protocol exposes
        // a synchronous/local representation for these methods.
        console.warn(
          `Ace mode RPC function "${method}" is not synchronous; using TextMode fallback`,
        );
        return textMode[method];
      }
      // Modes that delegate to internal state (e.g. matching_brace_outdent's this.$outdent) need
      // that receiver bound - returning the bare function loses `this` once it's assigned onto
      // our own Mode.prototype below.
      const sourceMode = new (acequire(definition.hookFrom).Mode)();
      return sourceMode[method].bind(sourceMode);
    };
    const Mode = function (this: any) {
      this.HighlightRules = highlightRules;
      // A folding mode that Ace has not defined (one that lives in the file of another language's
      // mode) means no folding, not a mode that cannot be set.
      const FoldMode = isAceModuleDefined(data.foldingRules.hookFrom)
        ? acequire(data.foldingRules.hookFrom).FoldMode
        : undefined;
      if (FoldMode) {
        this.foldingRules = new FoldMode(...data.foldingRules.args);
      }
      this.$behavior = this.$defaultBehaviour;
    };

    acequire('ace/lib/oop').inherits(Mode, TextMode);
    (function (this: any) {
      this.lineCommentStart = data.lineCommentStart;
      this.pairQuotesAfter = data.pairQuotesAfter;
      this.$id = modeId;
      this.snippetFileId = data.snippetFileId;

      this.getNextLineIndent = loadSynchronousModeMethod(data.indents, 'getNextLineIndent');
      this.checkOutdent = loadSynchronousModeMethod(data.outdents, 'checkOutdent');
      this.autoOutdent = loadSynchronousModeMethod(data.autoOutdent, 'autoOutdent');
    }).call(Mode.prototype);

    ace.define(
      modeId,
      ['exports', 'module'],
      function (require: never, exports: { Mode: typeof Mode }) {
        exports.Mode = Mode;
      },
    );
    this.currentMode = modeId;
    this.modePublisher?.publish(modeId);
  }

  setMode(editor: Editor) {
    const session = editor.getSession();
    const ModeConstructor = acequire(this.currentMode || 'ace/mode/text').Mode;
    session.setMode(new ModeConstructor());
  }

  complete(code: string, row: number, column: number): EventChannel<AutoCompleteEntry[]> {
    return eventChannel<AutoCompleteEntry[]>((emit): Unsubscribe => {
      this.autocomplete(code, row, column, entries => {
        emit(entries.declarations);
      });
      return () => {};
    });
  }
}
