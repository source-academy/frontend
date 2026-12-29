import { Button, Card, InputGroup, Menu, MenuItem, Popover, Tag } from '@blueprintjs/core';

import type { ConfiguredGroup, ConfiguredLanguage } from './languageConfigEditing';
import OrderButtons from './OrderButtons';

type Props = {
  group: ConfiguredGroup;
  offered: readonly ConfiguredLanguage[];
  onChange: (change: Partial<Omit<ConfiguredGroup, 'id'>>) => void;
  onUp: () => void;
  onDown: () => void;
  onRemove: () => void;
};

function GroupCard({ group, offered, onChange, onUp, onDown, onRemove }: Props) {
  const nameOf = (id: string) => offered.find(language => language.id === id)?.name ?? id;
  const addable = offered.filter(language => !group.languages.includes(language.id));

  return (
    <Card compact style={{ marginBottom: 8 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <InputGroup
          aria-label="Menu group name"
          value={group.name}
          onChange={e => onChange({ name: e.target.value })}
        />
        <OrderButtons
          label={`menu group ${group.name}`}
          onUp={onUp}
          onDown={onDown}
          onRemove={onRemove}
        />
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
        {group.languages.map(id => (
          <Tag
            key={id}
            size="large"
            onRemove={() => onChange({ languages: group.languages.filter(other => other !== id) })}
          >
            {nameOf(id)}
          </Tag>
        ))}
        {addable.length > 0 && (
          <Popover
            content={
              <Menu>
                {addable.map(language => (
                  <MenuItem
                    key={language.id}
                    text={language.name}
                    onClick={() => onChange({ languages: [...group.languages, language.id] })}
                  />
                ))}
              </Menu>
            }
          >
            <Button size="small" icon="plus" text="Add to menu group" />
          </Popover>
        )}
      </div>
    </Card>
  );
}

export default GroupCard;
