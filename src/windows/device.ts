import { execFile } from "node:child_process";

import ffmpegStatic from "ffmpeg-static";

import type { WindowDescriptor } from "../types.js";

export const DEVICE_TARGET_PREFIX = ":device:";

function getFfmpegPath(): string {
  const ffmpegPath = ffmpegStatic as unknown as string | null;
  if (!ffmpegPath) {
    throw new Error("FFmpeg binary is unavailable.");
  }

  return ffmpegPath;
}

function execFfmpeg(args: string[], timeoutMs: number): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  return new Promise((resolve, reject) => {
    execFile(
      getFfmpegPath(),
      args,
      {
        encoding: "utf8",
        maxBuffer: 16 * 1024 * 1024,
        timeout: timeoutMs,
        windowsHide: true
      },
      (error, stdout, stderr) => {
        if (error) {
          const exitCode = typeof error.code === "number" ? error.code : -1;
          resolve({ stdout, stderr, exitCode });
          return;
        }

        resolve({ stdout, stderr, exitCode: 0 });
      }
    );
  });
}

function toDeviceDescriptor(name: string): WindowDescriptor {
  return {
    captureTarget: "device",
    hwnd: name,
    title: `キャプチャデバイス: ${name}`,
    processId: 0,
    processName: "Capture Device",
    sourceName: name,
    x: 0,
    y: 0,
    width: 0,
    height: 0
  };
}

export async function listCaptureDevices(timeoutMs = 10000): Promise<WindowDescriptor[]> {
  const { stderr } = await execFfmpeg(["-hide_banner", "-list_devices", "true", "-f", "dshow", "-i", "dummy"], timeoutMs);
  const lines = stderr.split(/\r?\n/);
  const devices = new Map<string, WindowDescriptor>();
  let pendingDeviceName: string | undefined;

  for (const line of lines) {
    const altMatch = line.match(/Alternative name\s+"([^"]+)"/i);
    if (altMatch && pendingDeviceName) {
      const descriptor = devices.get(pendingDeviceName) ?? toDeviceDescriptor(pendingDeviceName);
      descriptor.sourceName = altMatch[1];
      devices.set(pendingDeviceName, descriptor);
      pendingDeviceName = undefined;
      continue;
    }

    if (line.includes("Alternative name")) {
      continue;
    }

    const videoMatch = line.match(/"([^"]+)"\s+\((video|none)\)/i);
    if (videoMatch) {
      const name = videoMatch[1];
      devices.set(name, devices.get(name) ?? toDeviceDescriptor(name));
      pendingDeviceName = name;
      continue;
    }

    if (line.includes("DirectShow video devices") || line.includes("DirectShow audio devices")) {
      continue;
    }

    const fallbackMatch = line.match(/"([^"]+)"/);
    if (fallbackMatch && !line.includes("(audio)")) {
      const name = fallbackMatch[1];
      devices.set(name, devices.get(name) ?? toDeviceDescriptor(name));
      pendingDeviceName = name;
    }
  }

  return [...devices.values()];
}

export async function resolveCaptureDeviceByName(name: string): Promise<WindowDescriptor | undefined> {
  const normalized = name.toLowerCase();
  const devices = await listCaptureDevices();

  return devices.find((device) => device.hwnd.toLowerCase() === normalized)
    ?? devices.find((device) => device.hwnd.toLowerCase().includes(normalized));
}
