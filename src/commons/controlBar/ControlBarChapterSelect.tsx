import { Button, Menu, MenuItem } from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';
import { type ItemListRenderer, type ItemRenderer, Select } from '@blueprintjs/select';
import { useAppDispatch } from 'src/commons/hooks/useAppDispatch';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';

import { offeredEvaluators } from '../../features/directory/courseLanguages';
import LanguageDirectoryActions from '../../features/directory/LanguageDirectoryActions';

type Props = {
  disabled?: boolean;
};

type Evaluator = { id: string; name: string };

function ControlBarChapterSelect({ disabled = false }: Props) {
  const dispatch = useAppDispatch();
  const selectedLanguageId = useAppSelector(s => s.languageDirectory.selectedLanguageId);
  const selectedEvaluatorId = useAppSelector(s => s.languageDirectory.selectedEvaluatorId);
  const dirLanguages = useAppSelector(s => s.languageDirectory.languages);

  const config = useAppSelector(s => s.session.languageConfig);

  const currentLanguage = dirLanguages.find(l => l.id === selectedLanguageId);
  // Tool evaluators (those a plugin tab belongs to) are not offered here: each is reached only via
  // its own tab, which selects it automatically (see Playground). The button label still resolves
  // against the full list so it shows the true current evaluator (e.g. a tool's).
  const offered = currentLanguage ? offeredEvaluators(currentLanguage, config) : [];
  const current = currentLanguage?.evaluators.find(e => e.id === selectedEvaluatorId);
  const currentName = offered.find(e => e.id === selectedEvaluatorId)?.name ?? current?.name;
  // One that a link or an assessment named, which the course does not offer, is listed too.
  const isUnlisted =
    current !== undefined && !current.plugin && !offered.some(e => e.id === current.id);
  const selectableEvaluators = isUnlisted ? [...offered, current] : offered;

  const evaluatorListRenderer: ItemListRenderer<Evaluator> = ({
    itemsParentRef,
    renderItem,
    items,
  }) => (
    <Menu ulRef={itemsParentRef} style={{ display: 'flex', flexDirection: 'column' }}>
      {items.map(renderItem)}
    </Menu>
  );

  const evaluatorRenderer: ItemRenderer<Evaluator> = (evaluator, { handleClick }) => (
    <MenuItem key={evaluator.id} onClick={handleClick} text={evaluator.name} />
  );

  const onSelectEvaluator = (evaluator: Evaluator) => {
    dispatch(LanguageDirectoryActions.setSelectedEvaluator(evaluator.id));
  };

  // There is nothing to choose between.
  if (currentLanguage && selectableEvaluators.length <= 1) {
    return null;
  }

  return (
    <Select<Evaluator>
      items={selectableEvaluators}
      onItemSelect={onSelectEvaluator}
      itemRenderer={evaluatorRenderer}
      itemListRenderer={evaluatorListRenderer}
      filterable={false}
      disabled={disabled}
    >
      <Button
        variant="minimal"
        text={currentName ?? 'Select Evaluator'}
        endIcon={disabled ? null : IconNames.DOUBLE_CARET_VERTICAL}
        data-testid="ControlBarEvaluatorSelect"
        disabled={disabled}
      />
    </Select>
  );
}

export default ControlBarChapterSelect;
