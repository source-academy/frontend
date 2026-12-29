import { Button, Card, Checkbox, InputGroup, Menu, MenuItem, Popover } from '@blueprintjs/core';
import type {
  ILanguageDefinition,
  IPluginDefinition,
} from '@sourceacademy/language-directory/dist/types';

import {
  type ConfiguredLanguage,
  move,
  pluginIdsOf,
  runEvaluatorsOf,
  toolName,
} from './languageConfigEditing';
import OrderButtons from './OrderButtons';

// The columns of the rows: a ticked evaluator has a name field, an unticked one plain text there.
const ROW = { display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 };
const NAME = { width: 220 };
// From the checkbox to the end of the name field, with the text where the field has it.
const UNTICKED_NAME = { display: 'inline-block', width: 236, paddingLeft: 18 };
const HEADING = { marginTop: 16, marginBottom: 4 };

type Props = {
  language: ConfiguredLanguage;
  /** Absent when the directory no longer has the language. */
  definition?: ILanguageDefinition;
  plugins: Record<string, IPluginDefinition>;
  onChange: (change: Partial<Omit<ConfiguredLanguage, 'id'>>) => void;
  onRemove: () => void;
};

function LanguageCard({ language, definition, plugins, onChange, onRemove }: Props) {
  const { evaluators, tools } = language;
  const available = definition ? runEvaluatorsOf(definition) : [];
  const unticked = available.filter(a => !evaluators.some(e => e.id === a.id));
  const addableTools = (definition ? pluginIdsOf(definition) : []).filter(
    plugin => !tools.some(tool => tool.plugin === plugin),
  );

  return (
    <Card compact style={{ marginBottom: 8 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <InputGroup
          aria-label={`Display name of ${language.id}`}
          style={NAME}
          value={language.name}
          onChange={e => onChange({ name: e.target.value })}
        />
        <code>{language.id}</code>
        {!definition && <span>missing from the language directory</span>}
        <Button variant="minimal" icon="cross" text="Remove" onClick={onRemove} />
      </div>

      {definition?.textbook && (
        <Checkbox
          style={{ marginTop: 12, marginBottom: 0 }}
          label={`Offer the textbook (${definition.textbook.name})`}
          checked={language.textbook}
          onChange={e => onChange({ textbook: e.currentTarget.checked })}
        />
      )}

      <h6 style={HEADING}>Evaluators (the first ticked one is the default)</h6>
      {evaluators.map((evaluator, index) => (
        <div key={evaluator.id} style={ROW}>
          <Checkbox
            style={{ margin: 0 }}
            aria-label={`Offer ${evaluator.id}`}
            checked
            onChange={() => onChange({ evaluators: evaluators.filter(e => e.id !== evaluator.id) })}
          />
          <InputGroup
            aria-label={`Display name of ${evaluator.id}`}
            style={NAME}
            value={evaluator.name}
            onChange={e =>
              onChange({
                evaluators: evaluators.map(other =>
                  other.id === evaluator.id ? { ...other, name: e.target.value } : other,
                ),
              })
            }
          />
          <code>{evaluator.id}</code>
          <OrderButtons
            label={evaluator.id}
            onUp={() => onChange({ evaluators: move(evaluators, index, -1) })}
            onDown={() => onChange({ evaluators: move(evaluators, index, 1) })}
          />
        </div>
      ))}
      {unticked.map(({ id, name }) => (
        <div key={id} style={{ ...ROW, minHeight: 30 }}>
          <Checkbox
            style={{ margin: 0 }}
            checked={false}
            onChange={() => onChange({ evaluators: [...evaluators, { id, name }] })}
          >
            <span style={UNTICKED_NAME}>{name}</span>
            <code>{id}</code>
          </Checkbox>
        </div>
      ))}

      {(tools.length > 0 || addableTools.length > 0) && <h6 style={HEADING}>Tools</h6>}
      {tools.map((tool, index) => (
        <div key={tool.plugin} style={ROW}>
          <InputGroup
            aria-label={`Display name of ${tool.plugin}`}
            style={NAME}
            value={tool.name}
            onChange={e =>
              onChange({
                tools: tools.map(other =>
                  other.plugin === tool.plugin ? { ...other, name: e.target.value } : other,
                ),
              })
            }
          />
          <code>{tool.plugin}</code>
          <OrderButtons
            label={tool.plugin}
            onUp={() => onChange({ tools: move(tools, index, -1) })}
            onDown={() => onChange({ tools: move(tools, index, 1) })}
            onRemove={() => onChange({ tools: tools.filter(t => t.plugin !== tool.plugin) })}
          />
        </div>
      ))}
      {addableTools.length > 0 && (
        <Popover
          content={
            <Menu>
              {addableTools.map(plugin => (
                <MenuItem
                  key={plugin}
                  text={toolName(plugins, plugin)}
                  onClick={() =>
                    onChange({
                      tools: [...tools, { plugin, name: toolName(plugins, plugin) }],
                    })
                  }
                />
              ))}
            </Menu>
          }
        >
          <Button icon="plus" text="Add tool" />
        </Popover>
      )}
    </Card>
  );
}

export default LanguageCard;
