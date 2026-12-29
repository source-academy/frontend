import { useParams } from 'react-router';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import TextbookReader from 'src/features/textbook/TextbookReader';
import { orBundled, textbookAt } from 'src/features/textbook/textbooks';

import { Component as NotFound } from '../not-found';

/** The pages of any textbook of the language directory, at the route that it names. */
function TextbookLayout() {
  const route = `/${useParams<{ textbook: string }>().textbook}`;
  const textbook = useAppSelector(s => textbookAt(orBundled(s.languageDirectory.languages), route));

  return textbook ? <TextbookReader key={route} textbook={textbook} /> : <NotFound />;
}

export const Component = TextbookLayout;
