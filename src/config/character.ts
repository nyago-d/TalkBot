import fs from "node:fs/promises";

import type { CharacterProfile } from "../types.js";

const defaultCharacterProfile: CharacterProfile = {
  name: "サンプルちゃん",
  personality: "明るく観察力が高い。めちゃくちゃパッションで話す。",
  speechStyle: "すごく早口。",
  systemPrompt: "あなたは画面を見ながら話すキャラクターです。見えているものをベースにごく短く自然に話してください。",
  observationPrompt: "画面に見えているものの解説は不要です。とにかくノリと勢いでしゃべってください。",
  characterId: 1,
  voiceId: 1,
  defaultEmotionId: 1,
  defaultEmotionKey: "neutral",
  emotionMap: {
    neutral: 1
  },
  maxResponseChars: 120,
  minIntervalBetweenSpeaksMs: 4000,
  skipIdenticalResponse: true
};

export async function loadCharacterProfile(filePath: string): Promise<CharacterProfile> {
  const raw = await fs.readFile(filePath, "utf8");
  const parsed = JSON.parse(raw) as Partial<CharacterProfile>;

  return {
    ...defaultCharacterProfile,
    ...parsed
  };
}