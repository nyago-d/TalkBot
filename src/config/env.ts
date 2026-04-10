import path from "node:path";
import dotenv from "dotenv";

import type { AppConfig, LlmProvider } from "../types.js";

dotenv.config();

function parseIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) {
    return fallback;
  }

  const value = Number.parseInt(raw, 10);
  if (Number.isNaN(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer.`);
  }

  return value;
}

function parseBooleanEnv(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (!raw) {
    return fallback;
  }

  return ["1", "true", "yes", "on"].includes(raw.toLowerCase());
}

function parseOptionalStringEnv(name: string): string | undefined {
  const raw = process.env[name]?.trim();
  return raw ? raw : undefined;
}

function parseNonNegativeIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) {
    return fallback;
  }

  const value = Number.parseInt(raw, 10);
  if (Number.isNaN(value) || value < 0) {
    throw new Error(`${name} must be a non-negative integer.`);
  }

  return value;
}

function parseScaleEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) {
    return fallback;
  }

  const value = Number.parseFloat(raw);
  if (Number.isNaN(value) || value <= 0 || value > 1) {
    throw new Error(`${name} must be a number greater than 0 and less than or equal to 1.`);
  }

  return value;
}

function parseLlmProvider(): LlmProvider {
  const raw = (process.env.LLM_PROVIDER ?? "ollama").trim().toLowerCase();
  if (raw === "ollama" || raw === "codex" || raw === "lmstudio") {
    return raw;
  }

  throw new Error("LLM_PROVIDER must be one of 'ollama', 'codex', or 'lmstudio'.");
}

export function loadConfig(cwd = process.cwd()): AppConfig {
  const characterFile = process.env.CHARACTER_FILE ?? "characters/default.json";
  const defaultCodexCommand = process.platform === "win32" ? "codex.cmd" : "codex";

  return {
    llmProvider: parseLlmProvider(),
    ollamaUrl: process.env.OLLAMA_URL ?? "http://localhost:11434",
    ollamaModel: process.env.OLLAMA_MODEL ?? "qwen3.5:9b",
    lmStudioUrl: process.env.LM_STUDIO_URL ?? "http://127.0.0.1:1234",
    lmStudioModel: process.env.LM_STUDIO_MODEL ?? "",
    thinking: parseBooleanEnv("THINKING", false),
    codexCommand: process.env.CODEX_COMMAND ?? defaultCodexCommand,
    codexModel: parseOptionalStringEnv("CODEX_MODEL"),
    codexProfile: parseOptionalStringEnv("CODEX_PROFILE"),
    batchApiUrl: process.env.BATCH_API_URL ?? "http://localhost:51234",
    pollIntervalMs: parseIntEnv("POLL_INTERVAL_MS", 5000),
    previousUtteranceHistoryCount: parseNonNegativeIntEnv("PREVIOUS_UTTERANCE_HISTORY_COUNT", 1),
    requestTimeoutMs: parseIntEnv("REQUEST_TIMEOUT_MS", 45000),
    captureScale: parseScaleEnv("CAPTURE_SCALE", 1),
    captureMaxWidth: parseIntEnv("CAPTURE_MAX_WIDTH", 1280),
    captureMaxHeight: parseIntEnv("CAPTURE_MAX_HEIGHT", 720),
    characterFile: path.isAbsolute(characterFile) ? characterFile : path.join(cwd, characterFile),
    targetWindowTitle: process.env.TARGET_WINDOW_TITLE?.trim() || undefined,
    interruptPlayback: parseBooleanEnv("INTERRUPT_PLAYBACK", false),
    saveDebugCaptures: parseBooleanEnv("SAVE_DEBUG_CAPTURES", false),
    debugCaptureDir: path.join(cwd, process.env.DEBUG_CAPTURE_DIR ?? ".captures"),
    runOnce: parseBooleanEnv("RUN_ONCE", false)
  };
}