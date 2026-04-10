import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

import type { WindowDescriptor } from "../types.js";
import { logInfo } from "../runtime/logger.js";
import { DEVICE_TARGET_PREFIX, listCaptureDevices, resolveCaptureDeviceByName } from "./device.js";
import { runPowerShellJson } from "./powershell.js";

export const FULL_SCREEN_TARGET_TITLE = ":screen";

const WINDOW_ENUM_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type @"
using System;
using System.Runtime.InteropServices;

public struct RECT {
    public int Left;
    public int Top;
    public int Right;
    public int Bottom;
}

public static class Win32 {
    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
}
"@

$windows = Get-Process |
    Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -and $_.MainWindowTitle.Trim().Length -gt 0 } |
    ForEach-Object {
        $rect = New-Object RECT
        if ([Win32]::GetWindowRect([IntPtr]$_.MainWindowHandle, [ref]$rect)) {
            $width = $rect.Right - $rect.Left
            $height = $rect.Bottom - $rect.Top
            if ($width -gt 50 -and $height -gt 50) {
                [pscustomobject]@{
                    hwnd = [string]$_.MainWindowHandle
                    title = $_.MainWindowTitle
                    processId = $_.Id
                    processName = $_.ProcessName
                    x = $rect.Left
                    y = $rect.Top
                    width = $width
                    height = $height
                }
            }
        }
    }

$windows | Sort-Object processName, title | ConvertTo-Json -Depth 3 -Compress
`;

const VIRTUAL_SCREEN_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms

$bounds = [System.Windows.Forms.SystemInformation]::VirtualScreen
[pscustomobject]@{
    captureTarget = 'screen'
    hwnd = 'screen'
    title = '画面全体'
    processId = 0
    processName = 'Desktop'
    x = $bounds.Left
    y = $bounds.Top
    width = $bounds.Width
    height = $bounds.Height
} | ConvertTo-Json -Compress
`;

type RawWindowDescriptor = Omit<WindowDescriptor, "captureTarget">;

function normalizeWindows<T>(result: T | T[]): T[] {
  return Array.isArray(result) ? result : [result];
}

export async function getFullScreenTarget(): Promise<WindowDescriptor> {
  return runPowerShellJson<WindowDescriptor>(VIRTUAL_SCREEN_SCRIPT, 10000);
}

export async function listWindows(): Promise<WindowDescriptor[]> {
  const windows = normalizeWindows(
    await runPowerShellJson<RawWindowDescriptor | RawWindowDescriptor[]>(WINDOW_ENUM_SCRIPT, 10000)
  );

  return windows
    .filter((window) => window.title && window.width > 0 && window.height > 0)
    .map((window) => ({
      ...window,
      captureTarget: "window"
    }));
}

export async function resolveWindowByTitle(title: string): Promise<WindowDescriptor | undefined> {
  const normalized = title.toLowerCase();
  const windows = await listWindows();
  return windows.find((window) => window.title.toLowerCase().includes(normalized));
}

export async function resolveWindowByHandle(handle: string): Promise<WindowDescriptor | undefined> {
  const windows = await listWindows();
  return windows.find((window) => window.hwnd === handle);
}

export async function selectWindow(targetWindowTitle?: string): Promise<WindowDescriptor> {
  if (targetWindowTitle) {
    if (targetWindowTitle.trim().toLowerCase() === FULL_SCREEN_TARGET_TITLE) {
      const screen = await getFullScreenTarget();
      logInfo(`Selected capture target: ${screen.title}`);
      return screen;
    }

    if (targetWindowTitle.trim().toLowerCase().startsWith(DEVICE_TARGET_PREFIX)) {
      const deviceName = targetWindowTitle.trim().slice(DEVICE_TARGET_PREFIX.length).trim();
      const device = await resolveCaptureDeviceByName(deviceName);
      if (!device) {
        throw new Error(`No capture device matched TARGET_WINDOW_TITLE: ${targetWindowTitle}`);
      }

      logInfo(`Selected capture device: ${device.hwnd}`);
      return device;
    }

    const matchedWindow = await resolveWindowByTitle(targetWindowTitle);
    if (!matchedWindow) {
      throw new Error(`No visible window matched TARGET_WINDOW_TITLE: ${targetWindowTitle}`);
    }

    logInfo(`Selected window by title filter: ${matchedWindow.title}`);
    return matchedWindow;
  }

  const [windows, devices] = await Promise.all([listWindows(), listCaptureDevices()]);
  if (windows.length === 0 && devices.length === 0) {
    throw new Error("No visible windows or capture devices were found.");
  }

  const targets = [...windows, ...devices];

  logInfo("Visible capture targets:");
  console.log("0. [Desktop] 画面全体");
  windows.forEach((window, index) => {
    console.log(`${index + 1}. [${window.processName}] ${window.title} (${window.width}x${window.height})`);
  });
  devices.forEach((device, index) => {
    console.log(`${windows.length + index + 1}. [${device.processName}] ${device.hwnd}`);
  });

  const rl = readline.createInterface({ input, output });
  try {
    while (true) {
      const answer = await rl.question("Select a window number: ");
      if (answer.trim() === "0") {
        return getFullScreenTarget();
      }

      const index = Number.parseInt(answer, 10) - 1;
      if (index >= 0 && index < targets.length) {
        return targets[index];
      }

      console.log("Invalid selection.");
    }
  } finally {
    rl.close();
  }
}