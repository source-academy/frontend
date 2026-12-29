import { Button, Menu, MenuItem, Popover, Position } from '@blueprintjs/core';
import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useAppDispatch } from 'src/commons/hooks/useAppDispatch';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import LanguageDirectoryActions from 'src/features/directory/LanguageDirectoryActions';
import { type LanguageMenuEntry, resolveLanguageMenu } from 'src/features/directory/languageMenu';
import { isTextbookPath } from 'src/features/textbook/textbooks';

function NavigationBarLangSelectButton() {
  const [isOpen, setIsOpen] = useState(false);
  const selectedLanguageId = useAppSelector(s => s.languageDirectory.selectedLanguageId);
  const languageMap = useAppSelector(s => s.languageDirectory.languageMap);
  const languages = useAppSelector(s => s.languageDirectory.languages);
  const groups = useMemo(() => resolveLanguageMenu(languages), [languages]);

  const dispatch = useAppDispatch();
  const location = useLocation();
  const navigate = useNavigate();

  const selectLanguage = (groupId: string, languageId: string) => {
    dispatch(LanguageDirectoryActions.chooseFromMenu(groupId, languageId));
    dispatch(LanguageDirectoryActions.setSelectedLanguage(languageId));
    setIsOpen(false);

    if (isTextbookPath(languages, location.pathname)) {
      const newLang = languageMap[languageId];
      if (newLang?.textbook) {
        navigate(`${newLang.textbook.route}/index`);
      } else {
        navigate('/playground');
      }
    }
  };

  const languageItem = (groupId: string, { id, name }: LanguageMenuEntry) => (
    <MenuItem
      key={id}
      text={name}
      active={id === selectedLanguageId}
      onClick={() => selectLanguage(groupId, id)}
    />
  );

  const menu = (
    <Menu>
      {groups.map(group =>
        group.isPlain || groups.length === 1 ? (
          group.languages.map(language => languageItem(group.id, language))
        ) : (
          <MenuItem key={group.id} text={group.name}>
            {group.languages.map(language => languageItem(group.id, language))}
          </MenuItem>
        ),
      )}
    </Menu>
  );

  const selectedName = groups
    .flatMap(group => group.languages)
    .find(language => language.id === selectedLanguageId)?.name;

  return (
    <Popover
      position={Position.BOTTOM_RIGHT}
      isOpen={isOpen}
      onClose={() => setIsOpen(false)}
      interactionKind="click"
      content={menu}
    >
      <Button
        endIcon="caret-down"
        onClick={() => setIsOpen(true)}
        data-testid="NavigationBarLangSelectButton"
      >
        {selectedName}
      </Button>
    </Popover>
  );
}

export default NavigationBarLangSelectButton;
