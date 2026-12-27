import { useState } from 'react';

import { Role } from '../application/ApplicationTypes';
import Constants from '../utils/Constants';
import { readLocalStorage } from './useLocalStorageState';
import { useSession } from './useSession';

export function useExamModePreview() {
  const { role } = useSession();
  const [preview] = useState(() =>
    readLocalStorage(Constants.isPreviewExamModeLocalStorageKey, false),
  );
  return role === Role.Admin && preview;
}
