import { loadCharacterProfile } from "./config/character.js";
import { loadConfig } from "./config/env.js";
import { logError, logInfo } from "./runtime/logger.js";
import { runLoop } from "./runtime/runner.js";
import { selectWindow } from "./windows/selector.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const character = await loadCharacterProfile(config.characterFile);
  const modelLabel =
    config.llmProvider === "codex"
      ? (config.codexModel ?? "Codex config default")
      : config.llmProvider === "lmstudio"
        ? config.lmStudioModel
        : config.ollamaModel;

  logInfo(`Loaded character profile: ${character.name}`);
  logInfo(`LLM provider: ${config.llmProvider}`);
  logInfo(`LLM model: ${modelLabel}`);

  const targetWindow = await selectWindow(config.targetWindowTitle);
  logInfo(`Monitoring target: ${targetWindow.title}`);

  await runLoop(config, character, targetWindow);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  logError(message);
  process.exitCode = 1;
});