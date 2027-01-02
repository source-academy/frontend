import { postToChatbot } from 'src/commons/chatbot/api';
import type { InitChatResponse, SendMessageResponse } from 'src/commons/chatbot/types';

export const initChat = async () => postToChatbot<InitChatResponse>('chats', {});

export const continueChat = async (userMessage: string, section: string, visibleText: string) =>
  postToChatbot<SendMessageResponse>('chats/message', {
    message: userMessage,
    section,
    initialContext: visibleText,
  });
