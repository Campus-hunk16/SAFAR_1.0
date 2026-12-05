import { GoogleGenAI } from '@google/genai';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';

/**
 * The ONLY module that talks to Google. Everything else goes through
 * `generateText`, which keeps the API key server-side, applies a timeout and
 * falls back to a lighter model when the main one is overloaded.
 * Tests replace this module with a mock, so they never call the real API.
 */

let client: GoogleGenAI | null = null;
function getClient() {
  if (!env.GEMINI_API_KEY) {
    throw new AppError(503, 'AI_NOT_CONFIGURED', 'AI features are not configured on the server yet (missing GEMINI_API_KEY).');
  }
  client ??= new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  return client;
}

export function isGeminiConfigured() {
  return !!env.GEMINI_API_KEY;
}

export interface GenerateRequest {
  systemInstruction?: string;
  /** A single prompt, or a conversation (oldest first). */
  contents: string | { role: 'user' | 'model'; text: string }[];
  /** When set, Gemini must answer with JSON matching this JSON Schema. */
  jsonSchema?: Record<string, unknown>;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}

export interface GenerateResult {
  text: string;
  model: string;
}

/** Errors worth trying the fallback model for: overloaded, rate-limited, unavailable, timed out. */
function isRetryable(err: unknown) {
  const status = (err as { status?: number })?.status;
  return status === 429 || status === 500 || status === 503 || status === 404 || (err as Error)?.name === 'TimeoutError';
}

async function callModel(model: string, req: GenerateRequest): Promise<GenerateResult> {
  const contents =
    typeof req.contents === 'string'
      ? req.contents
      : req.contents.map((m) => ({ role: m.role, parts: [{ text: m.text }] }));

  const call = getClient().models.generateContent({
    model,
    contents,
    config: {
      systemInstruction: req.systemInstruction,
      temperature: req.temperature ?? 0.7,
      maxOutputTokens: req.maxOutputTokens,
      ...(req.jsonSchema ? { responseMimeType: 'application/json', responseJsonSchema: req.jsonSchema } : {}),
    },
  });

  const timeoutMs = req.timeoutMs ?? 60_000;
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const e = new Error(`Gemini did not respond within ${timeoutMs / 1000}s`);
      e.name = 'TimeoutError';
      reject(e);
    }, timeoutMs);
  });

  try {
    const res = await Promise.race([call, timeout]);
    const text = res.text?.trim();
    if (!text) throw Object.assign(new Error('Gemini returned an empty response'), { name: 'EmptyResponse' });
    return { text, model };
  } finally {
    clearTimeout(timer);
  }
}

export async function generateText(req: GenerateRequest): Promise<GenerateResult> {
  const models = [...new Set([env.GEMINI_MODEL, env.GEMINI_FALLBACK_MODEL])];
  let lastError: unknown;
  for (const model of models) {
    try {
      return await callModel(model, req);
    } catch (err) {
      if (err instanceof AppError) throw err; // e.g. not configured
      lastError = err;
      if (!isRetryable(err)) break;
      if (env.NODE_ENV === 'development') console.warn(`[gemini] ${model} unavailable (${(err as Error).message}); trying fallback`);
    }
  }
  if (env.NODE_ENV === 'development') console.error('[gemini] request failed:', (lastError as Error)?.message);
  throw new AppError(502, 'AI_UNAVAILABLE', 'Our AI planner is busy right now. Please try again in a minute.');
}
