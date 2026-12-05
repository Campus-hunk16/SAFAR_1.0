import { api, type ApiSuccess } from './api';

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  content: string;
  createdAt: string;
}

export interface ChatSession {
  id: string;
  title: string;
  tripId: string | null;
  tripName: string | null;
  createdAt: string;
  updatedAt: string;
  lastMessage: string | null;
  messageCount: number;
}

export const MAX_MESSAGE_LENGTH = 2000;

export async function fetchSessions(): Promise<ChatSession[]> {
  return (await api.get<ApiSuccess<ChatSession[]>>('/ai/sessions')).data.data;
}

export async function fetchMessages(sessionId: string): Promise<{ session: ChatSession; messages: ChatMessage[] }> {
  return (await api.get<ApiSuccess<{ session: ChatSession; messages: ChatMessage[] }>>(`/ai/sessions/${sessionId}/messages`)).data.data;
}

/** Shivi can take a little while to think — allow up to 2 minutes. */
export async function sendChat(input: { sessionId?: string; tripId?: string | null; message: string }) {
  const res = await api.post<ApiSuccess<{ session: ChatSession; userMessage: ChatMessage; reply: ChatMessage }>>('/ai/chat', input, {
    timeout: 120_000,
  });
  return res.data.data;
}

export async function renameSession(id: string, title: string): Promise<ChatSession> {
  return (await api.patch<ApiSuccess<ChatSession>>(`/ai/sessions/${id}`, { title })).data.data;
}

export async function deleteSession(id: string): Promise<void> {
  await api.delete(`/ai/sessions/${id}`);
}
