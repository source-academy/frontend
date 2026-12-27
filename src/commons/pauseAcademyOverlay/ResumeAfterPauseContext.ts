import { createContext } from 'react';

export const ResumeAfterPauseContext = createContext<(() => void) | undefined>(undefined);
