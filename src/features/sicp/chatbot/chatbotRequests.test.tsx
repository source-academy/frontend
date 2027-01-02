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
import { beforeEach, describe, expect, test, vi } from 'vitest';

import Chatbot from './Chatbot';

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

describe('the SICP chatbot', () => {
  const say = async (text: string) => {
    renderWithBackend(<Chatbot getSection={() => '1.1' as any} getText={() => 'text'} />);
    fireEvent.click(screen.getByAltText('SA Logo'));
    await screen.findByText('Welcome back');
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: text } });
    fireEvent.keyDown(input, { key: 'Enter' });
  };

  beforeEach(() => {
    answer('POST chats', {
      json: { messages: [{ role: 'assistant', content: 'Welcome back' }], maxContentSize: 100 },
    });
  });

  test('shows the conversation and the reply', async () => {
    answer('POST chats/message', { json: { response: 'Hello Ann' } });
    await say('Hi');

    await screen.findByText('Hello Ann');
    expect(sent()).toEqual(['POST chats', 'POST chats/message']);
    expect(sentRequests()[1]).toMatchObject({
      token: 'access',
      body: { message: 'Hi', section: '1.1', initialContext: 'text' },
    });
  });

  test.each([
    [500, 1],
    [409, 0],
  ])('apologises when the backend answers %i', async (status, reports) => {
    answer('POST chats/message', { status, text: 'No' });
    await say('Hi');

    await screen.findByText('Sorry, I am down with a cold, please try again later.');
    expect(warnings()).toHaveLength(reports);
  });
});
