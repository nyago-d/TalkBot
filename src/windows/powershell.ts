import { execFile } from "node:child_process";

export function runPowerShell(script: string, timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const utf8Script = [
      "$OutputEncoding = [Console]::OutputEncoding = [System.Text.Encoding]::UTF8",
      script
    ].join("; ");

    execFile(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", utf8Script],
      {
        encoding: "utf8",
        maxBuffer: 16 * 1024 * 1024,
        timeout: timeoutMs,
        windowsHide: true
      },
      (error, stdout, stderr) => {
        if (error) {
          const details = stderr.trim() || stdout.trim() || error.message;
          reject(new Error(`PowerShell failed: ${details}`));
          return;
        }

        resolve(stdout.trim());
      }
    );
  });
}

export async function runPowerShellJson<T>(script: string, timeoutMs: number): Promise<T> {
  const output = await runPowerShell(script, timeoutMs);
  if (!output) {
    throw new Error("PowerShell returned empty output.");
  }

  return JSON.parse(output) as T;
}