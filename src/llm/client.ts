import type { AppConfig, CaptureResult } from "../types.js";
import { requestCodexResponse } from "./codex.js";
import { requestLmStudioResponse } from "../lmstudio/client.js";
import { requestOllamaResponse } from "../ollama/client.js";

export async function requestLlmResponse(
  config: AppConfig,
  systemPrompt: string,
  userPrompt: string,
  capture: CaptureResult
): Promise<string> {
  switch (config.llmProvider) {
    case "codex":
      return requestCodexResponse(config, systemPrompt, userPrompt, capture);
    case "lmstudio":
      return requestLmStudioResponse(config, systemPrompt, userPrompt, capture.base64Png);
    case "ollama":
      return requestOllamaResponse(config, systemPrompt, userPrompt, capture.base64Png, config.thinking);
    default:
      throw new Error(`Unsupported LLM provider: ${String(config.llmProvider)}`);
  }
}