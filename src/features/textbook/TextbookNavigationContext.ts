import { createContext } from 'react';

export const TextbookNavigationContext = createContext<{
  canNavigate: (href: string) => boolean;
  navigate: (href: string) => void;
} | null>(null);
