import { Button, Callout, H4, Intent, Menu, MenuItem, Popover } from '@blueprintjs/core';
import { useState } from 'react';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import type { LanguageConfig } from 'src/features/directory/languageMenu';

import GroupCard from './GroupCard';
import LanguageCard from './LanguageCard';
import {
  addLanguage,
  configOfEverything,
  configProblems,
  move,
  newGroupId,
  removeLanguage,
  updateGroup,
  updateLanguage,
} from './languageConfigEditing';

type Props = {
  /** `null` for a course that has never been configured. */
  savedConfig: LanguageConfig | null;
  onSave: (config: LanguageConfig) => void;
};

function LanguagesPanel({ savedConfig, onSave }: Props) {
  const directory = useAppSelector(s => s.languageDirectory.languages);
  const languageMap = useAppSelector(s => s.languageDirectory.languageMap);
  const plugins = useAppSelector(s => s.pluginDirectory.pluginMap);
  const [draft, setDraft] = useState<LanguageConfig>();

  const config = draft ?? savedConfig ?? configOfEverything(directory, plugins, newGroupId);
  const problems = configProblems(config);
  const addable = directory.filter(
    language => !config.languages.some(offered => offered.id === language.id),
  );

  return (
    <div>
      {savedConfig === null && (
        <Callout intent={Intent.PRIMARY}>
          This course has not been configured, so it offers everything, including what is added
          later. After saving, it offers only what is listed here.
        </Callout>
      )}

      <H4>Languages</H4>
      {config.languages.map(language => (
        <LanguageCard
          key={language.id}
          language={language}
          definition={languageMap[language.id]}
          plugins={plugins}
          onChange={change => setDraft(updateLanguage(config, language.id, change))}
          onRemove={() => setDraft(removeLanguage(config, language.id))}
        />
      ))}
      {config.languages.length === 0 && <p>This course offers no language.</p>}
      {addable.length > 0 && (
        <Popover
          content={
            <Menu>
              {addable.map(language => (
                <MenuItem
                  key={language.id}
                  text={language.name}
                  onClick={() => setDraft(addLanguage(config, language))}
                />
              ))}
            </Menu>
          }
        >
          <Button icon="plus" text="Add language" />
        </Popover>
      )}

      <H4>Menu groups</H4>
      {config.groups.map((group, index) => (
        <GroupCard
          key={group.id}
          group={group}
          offered={config.languages}
          onChange={change => setDraft(updateGroup(config, group.id, change))}
          onUp={() => setDraft({ ...config, groups: move(config.groups, index, -1) })}
          onDown={() => setDraft({ ...config, groups: move(config.groups, index, 1) })}
          onRemove={() =>
            setDraft({ ...config, groups: config.groups.filter(other => other.id !== group.id) })
          }
        />
      ))}
      <Button
        icon="plus"
        text="Add group"
        onClick={() =>
          setDraft({
            ...config,
            groups: [...config.groups, { id: newGroupId(), name: 'New group', languages: [] }],
          })
        }
      />

      {problems.length > 0 && (
        <Callout intent={Intent.WARNING}>
          {problems.map((problem, index) => (
            <div key={index}>{problem}</div>
          ))}
        </Callout>
      )}
      <Button
        text="Save"
        style={{ marginTop: 15 }}
        intent={draft ? Intent.WARNING : Intent.NONE}
        disabled={!draft || problems.length > 0}
        onClick={() => {
          onSave(config);
          setDraft(undefined);
        }}
      />
    </div>
  );
}

export default LanguagesPanel;
