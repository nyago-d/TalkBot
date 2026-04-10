import type { CharacterProfile, WindowDescriptor } from "../types.js";

export function composeSystemPrompt(character: CharacterProfile): string {
  return [
    character.systemPrompt,
    `キャラクター名: ${character.name}`,
    `性格: ${character.personality}`,
    `話し方: ${character.speechStyle}`,
    `返答は最大 ${character.maxResponseChars} 文字程度にしてください。`
  ].join("\n");
}

export function composeUserPrompt(
  character: CharacterProfile,
  window: WindowDescriptor,
  previousUtterances: string[] = []
): string {
  const lines = [
    `今見えている対象は「${window.title}」です。`,
    character.observationPrompt,
    "画面の内容から、今の状況に対する一言を自然な日本語で返してください。",
    "発話文は読み上げ向きの短い口語にしてください。",
    "不要な前置き、箇条書き、注釈、メタ説明は不要です。"
  ];

  if (previousUtterances.length > 0) {
    lines.push("直前に話した内容:");
    lines.push(...previousUtterances.map((utterance, index) => `${index + 1}. ${utterance}`));
    lines.push("前回とほぼ同じ内容しか言えない場合は、別の気付きがある時だけ表現を変えて短く話してください。");
  }

  return lines.join("\n");
}

export function normalizeUtterance(raw: string, maxChars: number): string {
  const compact = raw.replace(/\s+/g, " ").trim().replace(/^"|"$/g, "");
  if (compact.length <= maxChars) {
    return compact;
  }

  return compact.slice(0, maxChars).trim();
}