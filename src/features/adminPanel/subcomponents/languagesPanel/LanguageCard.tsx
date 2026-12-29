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
    <Card compact>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <InputGroup
          aria-label={`Display name of ${language.id}`}
          value={language.name}
          onChange={e => onChange({ name: e.target.value })}
        />
        <code>{language.id}</code>
        {!definition && <span>missing from the language directory</span>}
        <Button variant="minimal" icon="cross" text="Remove" onClick={onRemove} />
      </div>

      {definition?.textbook && (
        <Checkbox
          label={`Offer the textbook (${definition.textbook.name})`}
          checked={language.textbook}
          onChange={e => onChange({ textbook: e.currentTarget.checked })}
        />
      )}

      <h6>Evaluators (the first ticked one is the default)</h6>
      {evaluators.map((evaluator, index) => (
        <div key={evaluator.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Checkbox
            aria-label={`Offer ${evaluator.id}`}
            checked
            onChange={() => onChange({ evaluators: evaluators.filter(e => e.id !== evaluator.id) })}
          />
          <InputGroup
            aria-label={`Display name of ${evaluator.id}`}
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
        <Checkbox
          key={id}
          label={`${name} (${id})`}
          checked={false}
          onChange={() => onChange({ evaluators: [...evaluators, { id, name }] })}
        />
      ))}

      {(tools.length > 0 || addableTools.length > 0) && <h6>Tools</h6>}
      {tools.map((tool, index) => (
        <div key={tool.plugin} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <InputGroup
            aria-label={`Display name of ${tool.plugin}`}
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
