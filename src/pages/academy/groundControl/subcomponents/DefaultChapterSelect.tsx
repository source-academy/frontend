import { Button, Dialog, DialogBody, DialogFooter, Intent, MenuItem } from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';
import { type ItemRenderer, Select } from '@blueprintjs/select';
import { useCallback, useState } from 'react';
import { useAppDispatch } from 'src/commons/hooks/useAppDispatch';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import { useSession } from 'src/commons/hooks/useSession';
import { offersNoLanguage } from 'src/features/directory/courseLanguages';
import { resolveLanguageMenu } from 'src/features/directory/languageMenu';

import ControlButton from '../../../../commons/ui/ControlButton';
import WorkspaceActions from '../../../../commons/workspace/WorkspaceActions';

/** A language directory entry, identified by its 1-based position in the directory. */
type LanguageChoice = { chapter: number; displayName: string };

function DefaultChapterSelect() {
  const [chosenLanguage, setChosenLanguage] = useState<LanguageChoice>({
    chapter: 1,
    displayName: '',
  });
  const [isDialogOpen, setDialogState] = useState(false);

  const { sourceChapter } = useSession();

  const languages = useAppSelector(state => state.languageDirectory.languages);

  const config = useAppSelector(state => state.session.languageConfig);

  // `sourceChapter` is a 1-based index into the language directory's `languages` array (see
  // chapterLanguage.ts's `deriveLanguageFromChapter`) rather than a Source chapter. The choices
  // are the languages of the menu, in its order.
  const offered = new Map(
    resolveLanguageMenu(languages, config)
      .flatMap(group => group.languages)
      .map(({ id, name }) => [id, name]),
  );
  const items: LanguageChoice[] = (config ? [...offered.keys()] : languages.map(l => l.id)).map(
    id => ({
      chapter: languages.findIndex(language => language.id === id) + 1,
      displayName: offered.get(id) ?? '',
    }),
  );

  // A saved default that is no longer offered gives way to the first language of the menu.
  const currentLanguageName =
    (items.find(item => item.chapter === sourceChapter) ?? (config ? items[0] : undefined))
      ?.displayName ?? 'Loading…';

  const dispatch = useAppDispatch();
  const handleUpdateLanguage = useCallback(
    (lang: LanguageChoice) => dispatch(WorkspaceActions.changeDefaultLanguage(lang.chapter)),
    [dispatch],
  );

  const handleOpenDialog = useCallback(
    (choice: LanguageChoice) => {
      setDialogState(true);
      setChosenLanguage(choice);
    },
    [setDialogState, setChosenLanguage],
  );
  const handleCloseDialog = useCallback(() => {
    setDialogState(false);
  }, [setDialogState]);
  const handleConfirmDialog = useCallback(() => {
    setDialogState(false);
    handleUpdateLanguage(chosenLanguage);
  }, [chosenLanguage, setDialogState, handleUpdateLanguage]);

  const chapterRenderer: ItemRenderer<LanguageChoice> = useCallback(
    (lang, { handleClick }) => (
      <MenuItem key={lang.displayName} onClick={handleClick} text={lang.displayName} />
    ),
    [],
  );

  const dialog = (
    <Dialog
      canEscapeKeyClose
      canOutsideClickClose
      className="change-default-lang-dialog"
      icon={IconNames.ERROR}
      isCloseButtonShown
      isOpen={isDialogOpen}
      onClose={handleCloseDialog}
      title="Updating default language"
    >
      <DialogBody>
        Are you sure you want to update the <b>default Playground language</b> from{' '}
        {currentLanguageName} to <b>{chosenLanguage.displayName}</b>?
      </DialogBody>
      <DialogFooter
        actions={
          <>
            <ControlButton
              label="Cancel"
              onClick={handleCloseDialog}
              options={{ variant: 'default' }}
            />
            <ControlButton
              label="Confirm"
              onClick={handleConfirmDialog}
              options={{ variant: 'default', intent: Intent.DANGER }}
            />
          </>
        }
      />
    </Dialog>
  );

  if (offersNoLanguage(config)) {
    return null;
  }

  return (
    <>
      <Select<LanguageChoice>
        items={items}
        onItemSelect={handleOpenDialog}
        itemRenderer={chapterRenderer}
        filterable={false}
      >
        <Button endIcon={IconNames.DOUBLE_CARET_VERTICAL}>
          <span className="hidden-xs hidden-sm">Default language: </span>
          <span>{currentLanguageName}</span>
        </Button>
      </Select>
      {dialog}
    </>
  );
}

export default DefaultChapterSelect;
