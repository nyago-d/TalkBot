import type { AppConfig } from "../types.js";

interface OllamaChatResponse {
  message?: {
    content?: string;
  };
}

function stripCodeFence(raw: string): string {
  return raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
}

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

export async function requestOllamaResponse(
  config: AppConfig,
  systemPrompt: string,
  userPrompt: string,
  base64Png: string,
  thinking: boolean
): Promise<string> {
  const response = await fetchWithTimeout(
    `${config.ollamaUrl}/api/chat`,
    {
      method: "POST",
      body: JSON.stringify({
        model: config.ollamaModel,
        stream: false,
        messages: [
          {
            role: "system",
            content: systemPrompt
          },
          {
            role: "user",
            content: userPrompt,
            images: [base64Png]
          }
        ],
        think: thinking
      })
    },
    config.requestTimeoutMs
  );

  if (!response.ok) {
    throw new Error(`Ollama request failed with ${response.status}: ${await response.text()}`);
  }

  const payload = (await response.json()) as OllamaChatResponse;
  const content = payload.message?.content?.trim();
  if (!content) {
    throw new Error("Ollama returned an empty response.");
  }

  return stripCodeFence(content);
}