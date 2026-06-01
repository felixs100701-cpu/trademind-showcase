/**
 * AI configuration — single source of truth for the Anthropic client.
 *
 * Extracted from the TMI production codebase (src/lib/ai.ts).
 * Used across every AI feature: mentor chat, cron-based reports, and analysis routes.
 */

import Anthropic from "@anthropic-ai/sdk";

export const MODEL = "claude-sonnet-4-6" as const;

// Singleton client — reused across requests (not recreated per-call).
let _client: Anthropic | null = null;

export function getAnthropicClient(): Anthropic | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  if (!_client) {
    _client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return _client;
}

/**
 * Retry wrapper for Anthropic API calls.
 * Handles overload (529/503) with exponential backoff.
 */
export async function callWithRetry(
  params: Anthropic.MessageCreateParamsNonStreaming,
  maxRetries = 3
): Promise<Anthropic.Message | null> {
  const client = getAnthropicClient();
  if (!client) return null;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return (await client.messages.create(params)) as Anthropic.Message;
    } catch (err: unknown) {
      const error = err && typeof err === "object" ? (err as Record<string, unknown>) : {};
      const status = typeof error.status === "number" ? error.status : 0;
      const message = typeof error.message === "string" ? error.message : "";
      const isOverload = status === 529 || status === 503 || message.includes("overloaded");

      if (!isOverload || attempt === maxRetries - 1) {
        throw err;
      }

      // Exponential backoff: 1s, 2s, 4s
      await new Promise((r) => setTimeout(r, Math.pow(2, attempt) * 1000));
    }
  }
  return null;
}

/** Max prompt length (chars) to prevent excessive API costs. */
const MAX_PROMPT_LENGTH = 50_000;

/**
 * Convenience: call AI and return text or fallback.
 * Never throws — always returns a string.
 */
export async function generateText(
  prompt: string,
  maxTokens = 200,
  fallback = ""
): Promise<string> {
  if (prompt.length > MAX_PROMPT_LENGTH) {
    console.warn(`[ai] Prompt truncated from ${prompt.length} to ${MAX_PROMPT_LENGTH} chars`);
    prompt = prompt.slice(0, MAX_PROMPT_LENGTH);
  }
  try {
    const response = await callWithRetry({
      model: MODEL,
      max_tokens: maxTokens,
      messages: [{ role: "user", content: prompt }],
    });
    const text = response?.content?.[0];
    return text?.type === "text" ? text.text : fallback;
  } catch {
    return fallback;
  }
}
