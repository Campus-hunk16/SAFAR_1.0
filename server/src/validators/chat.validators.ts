import { z } from 'zod';

export const MAX_MESSAGE_LENGTH = 2000;

export const chatSchema = z.object({
  sessionId: z.uuid().optional(),
  /** Trip to talk about. Only used when starting a session, or to switch the session's trip; null clears it. */
  tripId: z.uuid().nullable().optional(),
  message: z
    .string()
    .trim()
    .min(1, 'Type a message for Shivi')
    .max(MAX_MESSAGE_LENGTH, `Messages can be up to ${MAX_MESSAGE_LENGTH} characters`),
});

export const renameSessionSchema = z.object({
  title: z.string().trim().min(1).max(150),
});

export const sessionIdSchema = z.uuid('Invalid conversation id');

export type ChatInput = z.infer<typeof chatSchema>;
