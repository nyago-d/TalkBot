import type { AppConfig, CharacterProfile } from "../types.js";

async function fetchWithTimeout(input: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(init.headers ?? {})
      }
    });
  } finally {
    clearTimeout(timeout);
  }
}

export async function sendBatchMessage(
  config: AppConfig,
  character: CharacterProfile,
  message: string
): Promise<void> {
  const response = await fetchWithTimeout(
    `${config.batchApiUrl}/api/batch`,
    {
      method: "POST",
      body: JSON.stringify({
        messages: [
          {
            characterId: character.characterId,
            emotionId: character.defaultEmotionId,
            voiceId: character.voiceId,
            message
          }
        ],
        isInterrupt: config.interruptPlayback
      })
    },
    config.requestTimeoutMs
  );

  if (!response.ok) {
    throw new Error(`Batch API request failed with ${response.status}: ${await response.text()}`);
  }
}