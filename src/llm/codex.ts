import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import type { AppConfig, CaptureResult } from "../types.js";

function stripCodeFence(raw: string): string {
  return raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
}

function buildCodexPrompt(systemPrompt: string, userPrompt: string): string {
  return [
    "添付画像を見て、日本語で短い発話文だけを返してください。",
    "画像に写っている内容だけを根拠にしてください。見えていない情報を推測しすぎないでください。",
    "コードブロック、箇条書き、補足説明、前置きは不要です。",
    "コマンド実行やファイル読み取りは不要です。画像と以下の指示だけで答えてください。",
    "",
    "[system]",
    systemPrompt,
    "",
    "[user]",
    userPrompt
  ].join("\n");
}

function toCodexErrorMessage(details: string): string {
  if (
    details.includes("refresh token was already used") ||
    details.includes("token_expired") ||
    details.includes("Please log out and sign in again")
  ) {
    return "Codex OAuth session is expired. Run 'codex logout' and then 'codex login' to authenticate again.";
  }

  return `Codex request failed: ${details}`;
}

function execFileWithTimeout(command: string, args: string[], cwd: string, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const tryExec = (resolvedCommand: string): void => {
      const requiresShell = process.platform === "win32" && /\.(cmd|bat)$/i.test(resolvedCommand);

      execFile(
        resolvedCommand,
        args,
        {
          cwd,
          encoding: "utf8",
          maxBuffer: 16 * 1024 * 1024,
          shell: requiresShell,
          timeout: timeoutMs,
          windowsHide: true
        },
        (error, stdout, stderr) => {
          if (error) {
            if (process.platform === "win32" && error.message.includes("ENOENT") && resolvedCommand === command && !command.endsWith(".cmd")) {
              tryExec(`${command}.cmd`);
              return;
            }

            const details = stderr.trim() || stdout.trim() || error.message;
            reject(new Error(toCodexErrorMessage(details)));
            return;
          }

          resolve();
        }
      );
    };

    tryExec(command);
  });
}

export async function requestCodexResponse(
  config: AppConfig,
  systemPrompt: string,
  userPrompt: string,
  capture: CaptureResult,
  cwd = process.cwd()
): Promise<string> {
  const outputPath = path.join(os.tmpdir(), `talk-bot2-codex-${Date.now()}.txt`);
  const args = [
    "exec",
    "--skip-git-repo-check",
    "--ephemeral",
    "--color",
    "never",
    "--sandbox",
    "read-only",
    "--cd",
    cwd,
    "--image",
    capture.outputPath,
    "--output-last-message",
    outputPath
  ];

  if (config.codexProfile) {
    args.push("--profile", config.codexProfile);
  }

  if (config.codexModel) {
    args.push("--model", config.codexModel);
  }

  args.push(buildCodexPrompt(systemPrompt, userPrompt));

  try {
    await execFileWithTimeout(config.codexCommand, args, cwd, config.requestTimeoutMs);
    const content = await fs.readFile(outputPath, "utf8");
    const normalized = stripCodeFence(content);
    if (!normalized) {
      throw new Error("Codex returned an empty response.");
    }

    return normalized;
  } finally {
    await fs.rm(outputPath, { force: true });
  }
}