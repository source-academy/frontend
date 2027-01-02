import { fireEvent, screen } from '@testing-library/react';
import { haveAssessment } from 'src/commons/assessment/__fixtures__/assessmentBackend';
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

import RagChatbot from './RagChatbot';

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

describe('the course chatbot', () => {
  const say = async (text: string, chatbot = <RagChatbot />) => {
    renderWithBackend(chatbot);
    fireEvent.click(screen.getByAltText('Pixel Logo'));
    await screen.findByText('Welcome back');
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: text } });
    fireEvent.keyDown(input, { key: 'Enter' });
  };

  beforeEach(() => {
    answer('POST rag_chat', {
      json: { messages: [{ role: 'assistant', content: 'Welcome back' }], maxContentSize: 100 },
    });
  });

  test('shows the conversation and the reply', async () => {
    answer('POST rag_chat/message', { json: { response: 'Hello Ann' } });
    await say('Hi');

    await screen.findByText('Hello Ann');
    expect(sent()).toEqual(['POST rag_chat', 'POST rag_chat/message']);
    expect(sentRequests()[1]).toMatchObject({ token: 'access', body: { message: 'Hi' } });
  });

  test('is told which question is on the screen', async () => {
    haveAssessment([{ id: 2 }, { id: 4, content: 'Draw a heart' }]);
    answer('POST rag_chat/message', { json: { response: 'Try beside' } });
    await say('Help', <RagChatbot assessmentId={8} questionId={1} />);

    await screen.findByText('Try beside');
    const { body } = sentRequests().find(({ request }) => request === 'POST rag_chat/message')!;
    expect(JSON.stringify(body)).toContain('Draw a heart');
  });

  test.each([
    [500, 1],
    [409, 0],
  ])('apologises when the backend answers %i', async (status, reports) => {
    answer('POST rag_chat/message', { status, text: 'No' });
    await say('Hi');

    await screen.findByText('Sorry, something went wrong. Please try again later.');
    expect(warnings()).toHaveLength(reports);
  });
});
