import { fireEvent, screen } from '@testing-library/react';
import {
  answer,
  resetBackend,
  sent,
  sentRequests,
  store,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { renderWithBackend } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import { actions } from 'src/commons/utils/ActionsHelper';
import RagChatbot from 'src/features/ragChat/RagChatbot';
import Chatbot from 'src/features/sicp/chatbot/Chatbot';
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

beforeEach(() => {
  // jsdom does not scroll
  Element.prototype.scrollTo = () => {};
  resetBackend();
  store.dispatch(actions.setUser({ userId: 1, name: 'Ann', courses: [] } as any));
});

describe.each([
  [
    'the SICP chatbot',
    <Chatbot key="sicp" getSection={() => '1.1' as any} getText={() => 'text'} />,
    'SA Logo',
    'chats',
    'chats/message',
    { message: 'Hi', section: '1.1', initialContext: 'text' },
    'Sorry, I am down with a cold, please try again later.',
  ],
  [
    'the course chatbot',
    <RagChatbot key="rag" />,
    'Pixel Logo',
    'rag_chat',
    'rag_chat/message',
    { message: 'Hi' },
    'Sorry, something went wrong. Please try again later.',
  ],
])('%s', (_, chatbot, avatar, start, send, body, apology) => {
  const say = async (text: string) => {
    renderWithBackend(chatbot);
    fireEvent.click(screen.getByAltText(avatar));
    await screen.findByText('Welcome back');
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: text } });
    fireEvent.keyDown(input, { key: 'Enter' });
  };

  beforeEach(() => {
    answer(`POST ${start}`, {
      json: { messages: [{ role: 'assistant', content: 'Welcome back' }], maxContentSize: 100 },
    });
  });

  test('shows the conversation and the reply', async () => {
    answer(`POST ${send}`, { json: { response: 'Hello Ann' } });
    await say('Hi');

    await screen.findByText('Hello Ann');
    expect(sent()).toEqual([`POST ${start}`, `POST ${send}`]);
    expect(sentRequests()[1]).toMatchObject({ token: 'access', body });
  });

  test.each([
    [500, 1],
    [409, 0],
  ])('apologises when the backend answers %i', async (status, reports) => {
    answer(`POST ${send}`, { status, text: 'No' });
    await say('Hi');

    await screen.findByText(apology);
    expect(warnings()).toHaveLength(reports);
  });
});
