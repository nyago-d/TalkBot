import fs from "node:fs/promises";
import path from "node:path";

import type { AppConfig, CharacterProfile, WindowDescriptor } from "../types.js";
import { sendBatchMessage } from "../batch/client.js";
import { requestLlmResponse } from "../llm/client.js";
import { composeSystemPrompt, composeUserPrompt, normalizeUtterance } from "../prompt/compose.js";
import { logError, logInfo, logWarn } from "./logger.js";
import { captureWindow, deleteCapture } from "../windows/capture.js";
import { resolveCaptureDeviceByName } from "../windows/device.js";
import { getFullScreenTarget, resolveWindowByHandle, resolveWindowByTitle } from "../windows/selector.js";

interface RunnerState {
  recentUtterances: string[];
  lastSentAt?: number;
}

function getRecentUtterances(state: RunnerState, count: number): string[] {
  if (count <= 0) {
    return [];
  }

  return state.recentUtterances.slice(-count).reverse();
}

function rememberUtterance(state: RunnerState, utterance: string, historyCount: number): void {
  const nextHistorySize = Math.max(historyCount, 1);
  state.recentUtterances.push(utterance);

  if (state.recentUtterances.length > nextHistorySize) {
    state.recentUtterances.splice(0, state.recentUtterances.length - nextHistorySize);
  }
}

async function refreshWindow(initialWindow: WindowDescriptor): Promise<WindowDescriptor | undefined> {
  if (initialWindow.captureTarget === "screen") {
    return getFullScreenTarget();
  }

  if (initialWindow.captureTarget === "device") {
    return resolveCaptureDeviceByName(initialWindow.hwnd);
  }

  return (await resolveWindowByHandle(initialWindow.hwnd)) ?? resolveWindowByTitle(initialWindow.title);
}

async function persistDebugCapture(config: AppConfig, sourcePath: string): Promise<void> {
  await fs.mkdir(config.debugCaptureDir, { recursive: true });
  const targetPath = path.join(config.debugCaptureDir, path.basename(sourcePath));
  await fs.copyFile(sourcePath, targetPath);
}

async function executeCycle(
  config: AppConfig,
  character: CharacterProfile,
  initialWindow: WindowDescriptor,
  state: RunnerState
): Promise<void> {
  const liveWindow = await refreshWindow(initialWindow);
  if (!liveWindow) {
    throw new Error(`Capture target is no longer available: ${initialWindow.title}`);
  }

  const captureStartedAt = Date.now();
  const capture = await captureWindow(
    liveWindow,
    config.captureScale,
    config.captureMaxWidth,
    config.captureMaxHeight,
    config.requestTimeoutMs
  );

  try {
    if (config.saveDebugCaptures) {
      await persistDebugCapture(config, capture.outputPath);
    }

    logInfo(`Captured ${liveWindow.title} (${capture.width}x${capture.height}) via ${capture.method} in ${Date.now() - captureStartedAt}ms`);

    const systemPrompt = composeSystemPrompt(character);
    const userPrompt = composeUserPrompt(
      character,
      liveWindow,
      getRecentUtterances(state, config.previousUtteranceHistoryCount)
    );

    const inferenceStartedAt = Date.now();
    const rawUtterance = await requestLlmResponse(config, systemPrompt, userPrompt, capture);
    const utterance = normalizeUtterance(rawUtterance, character.maxResponseChars);
    logInfo(`LLM responded in ${Date.now() - inferenceStartedAt}ms`);

    if (!utterance) {
      logWarn("Skipped empty utterance.");
      return;
    }

    if (character.skipIdenticalResponse && state.recentUtterances.at(-1) === utterance) {
      logWarn("Skipped identical utterance.");
      return;
    }

    const now = Date.now();
    if (state.lastSentAt && now - state.lastSentAt < character.minIntervalBetweenSpeaksMs) {
      logWarn("Skipped utterance because minimum speak interval has not elapsed.");
      return;
    }

    await sendBatchMessage(config, character, utterance);
    rememberUtterance(state, utterance, config.previousUtteranceHistoryCount);
    state.lastSentAt = now;
    logInfo(`Forwarded utterance with emotionId=1: ${utterance}`);
  } finally {
    await deleteCapture(capture.outputPath);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runLoop(config: AppConfig, character: CharacterProfile, targetWindow: WindowDescriptor): Promise<void> {
  const state: RunnerState = {
    recentUtterances: []
  };

  do {
    const cycleStartedAt = Date.now();

    try {
      await executeCycle(config, character, targetWindow, state);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logError(message);
    }

    if (config.runOnce) {
      return;
    }

    const elapsed = Date.now() - cycleStartedAt;
    const waitMs = Math.max(0, config.pollIntervalMs - elapsed);
    await sleep(waitMs);
  } while (true);
}