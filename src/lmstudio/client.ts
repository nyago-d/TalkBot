import type { AppConfig } from "../types.js";

type LmStudioContentPart = {
  type?: string;
  text?: string;
};

type LmStudioMessageContent = string | LmStudioContentPart[] | undefined;

interface LmStudioChatResponse {
  choices?: Array<{
    message?: {
      content?: LmStudioMessageContent;
    };
  }>;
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

function normalizeContent(content: LmStudioMessageContent): string {
  if (typeof content === "string") {
    return content.trim();
  }

  if (Array.isArray(content)) {
    return content
      .filter((part) => part.type === "text" && part.text)
      .map((part) => part.text?.trim() ?? "")
      .filter(Boolean)
      .join("\n")
      .trim();
  }

  return "";
}

export async function requestLmStudioResponse(
  config: AppConfig,
  systemPrompt: string,
  userPrompt: string,
  base64Png: string
): Promise<string> {
  const response = await fetchWithTimeout(
    `${config.lmStudioUrl}/v1/chat/completions`,
    {
      method: "POST",
      body: JSON.stringify({
        model: config.lmStudioModel,
        temperature: 0.7,
        stream: false,
        messages: [
          {
            role: "system",
            content: systemPrompt
          },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: userPrompt
              },
              {
                type: "image_url",
                image_url: {
                  url: `data:image/png;base64,${base64Png}`
                }
              }
            ]
          }
        ]
      })
    },
    config.requestTimeoutMs
  );

  if (!response.ok) {
    throw new Error(`LM Studio request failed with ${response.status}: ${await response.text()}`);
  }

  const payload = (await response.json()) as LmStudioChatResponse;
  const content = normalizeContent(payload.choices?.[0]?.message?.content);
  if (!content) {
    throw new Error("LM Studio returned an empty response.");
  }

  return stripCodeFence(content);
}