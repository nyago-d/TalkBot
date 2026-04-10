export type LlmProvider = "ollama" | "codex" | "lmstudio";

export interface AppConfig {
  llmProvider: LlmProvider;
  ollamaUrl: string;
  ollamaModel: string;
  lmStudioUrl: string;
  lmStudioModel: string;
  thinking: boolean;
  codexCommand: string;
  codexModel?: string;
  codexProfile?: string;
  batchApiUrl: string;
  pollIntervalMs: number;
  previousUtteranceHistoryCount: number;
  requestTimeoutMs: number;
  captureScale: number;
  captureMaxWidth: number;
  captureMaxHeight: number;
  characterFile: string;
  targetWindowTitle?: string;
  interruptPlayback: boolean;
  saveDebugCaptures: boolean;
  debugCaptureDir: string;
  runOnce: boolean;
}

export interface CharacterProfile {
  name: string;
  personality: string;
  speechStyle: string;
  systemPrompt: string;
  observationPrompt: string;
  characterId: number;
  voiceId: number;
  defaultEmotionId: number;
  defaultEmotionKey: string;
  emotionMap: Record<string, number>;
  maxResponseChars: number;
  minIntervalBetweenSpeaksMs: number;
  skipIdenticalResponse: boolean;
}

export interface GeneratedSpeech {
  utterance: string;
  emotionKey: string;
  rawContent: string;
}

export interface WindowDescriptor {
  captureTarget: "window" | "screen" | "device";
  hwnd: string;
  title: string;
  processId: number;
  processName: string;
  sourceName?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CaptureResult {
  base64Png: string;
  outputPath: string;
  width: number;
  height: number;
  method: "print-window" | "screen-copy" | "capture-device";
}