import { postToChatbot } from 'src/commons/chatbot/api';
import type { InitChatResponse, SendMessageResponse } from 'src/commons/chatbot/types';

export const initRagChat = async () => postToChatbot<InitChatResponse>('rag_chat', {});

export type ScreenContext = {
  code?: string;
  question?: string;
};

export const sendRagMessage = async (userMessage: string, screenContext?: ScreenContext) =>
  postToChatbot<SendMessageResponse>('rag_chat/message', {
    message: userMessage,
    code: screenContext?.code,
    question: screenContext?.question,
  });
