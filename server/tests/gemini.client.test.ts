import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Tests the real gemini.client module with the Google SDK replaced by a fake,
 * covering: missing key, success, fallback model, timeouts and API errors.
 */
import { generateText } from '../src/services/ai/gemini.client.js';

const { generateContent, envState } = vi.hoisted(() => ({
  generateContent: vi.fn(),
  envState: { GEMINI_API_KEY: 'fake-key' as string | undefined },
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent: (...args: unknown[]) => generateContent(...args) };
  },
}));

vi.mock('../src/config/env.js', () => ({
  env: {
    get GEMINI_API_KEY() {
      return envState.GEMINI_API_KEY;
    },
    GEMINI_MODEL: 'primary-model',
    GEMINI_FALLBACK_MODEL: 'fallback-model',
    NODE_ENV: 'test',
  },
}));

beforeEach(() => {
  generateContent.mockReset();
  envState.GEMINI_API_KEY = 'fake-key';
});

const apiError = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });

describe('gemini.client generateText', () => {
  it('returns the text and the model used', async () => {
    generateContent.mockResolvedValueOnce({ text: '  {"ok":true}  ' });
    const res = await generateText({ contents: 'hi', jsonSchema: { type: 'object' } });
    expect(res).toEqual({ text: '{"ok":true}', model: 'primary-model' });
    const req = generateContent.mock.calls[0][0];
    expect(req.model).toBe('primary-model');
    expect(req.config.responseMimeType).toBe('application/json');
    expect(req.config.responseJsonSchema).toEqual({ type: 'object' });
  });

  it('maps a conversation to Gemini roles/parts', async () => {
    generateContent.mockResolvedValueOnce({ text: 'ok' });
    await generateText({ contents: [{ role: 'user', text: 'a' }, { role: 'model', text: 'b' }] });
    expect(generateContent.mock.calls[0][0].contents).toEqual([
      { role: 'user', parts: [{ text: 'a' }] },
      { role: 'model', parts: [{ text: 'b' }] },
    ]);
  });

  it.each([429, 503, 404, 500])('falls back to the second model on HTTP %i', async (status) => {
    generateContent.mockRejectedValueOnce(apiError(status)).mockResolvedValueOnce({ text: 'from fallback' });
    const res = await generateText({ contents: 'hi' });
    expect(res).toEqual({ text: 'from fallback', model: 'fallback-model' });
    expect(generateContent.mock.calls[1][0].model).toBe('fallback-model');
  });

  it('falls back when the main model times out', async () => {
    generateContent.mockImplementationOnce(() => new Promise(() => {})).mockResolvedValueOnce({ text: 'quick' });
    const res = await generateText({ contents: 'hi', timeoutMs: 50 });
    expect(res.model).toBe('fallback-model');
  });

  it('returns a safe 502 when every model fails, without leaking details', async () => {
    generateContent.mockRejectedValue(apiError(503));
    await expect(generateText({ contents: 'hi' })).rejects.toMatchObject({ statusCode: 502, code: 'AI_UNAVAILABLE' });
  });

  it('does not retry non-retryable errors (e.g. 400 bad request)', async () => {
    generateContent.mockRejectedValueOnce(apiError(400));
    await expect(generateText({ contents: 'hi' })).rejects.toMatchObject({ code: 'AI_UNAVAILABLE' });
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it('treats an empty response as a failure', async () => {
    generateContent.mockResolvedValue({ text: '   ' });
    await expect(generateText({ contents: 'hi' })).rejects.toMatchObject({ code: 'AI_UNAVAILABLE' });
  });

  it('fails clearly with 503 when no API key is configured, without calling Google', async () => {
    envState.GEMINI_API_KEY = undefined;
    await expect(generateText({ contents: 'hi' })).rejects.toMatchObject({ statusCode: 503, code: 'AI_NOT_CONFIGURED' });
    expect(generateContent).not.toHaveBeenCalled();
  });
});
