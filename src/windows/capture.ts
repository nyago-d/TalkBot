import fs from "node:fs/promises";
import { execFile } from "node:child_process";
import os from "node:os";
import path from "node:path";

import ffmpegStatic from "ffmpeg-static";

import type { CaptureResult, WindowDescriptor } from "../types.js";
import { runPowerShellJson } from "./powershell.js";

function escapePowerShellString(value: string): string {
  return value.replace(/'/g, "''");
}

function buildScaleFilter(scale: number, maxWidth: number, maxHeight: number): string | undefined {
  const filters: string[] = [];

  if (scale < 1) {
    filters.push(`scale=trunc(iw*${scale}):trunc(ih*${scale})`);
  }

  filters.push(`scale=${maxWidth}:${maxHeight}:force_original_aspect_ratio=decrease`);
  return filters.join(",");
}

function getFfmpegPath(): string {
  const ffmpegPath = ffmpegStatic as unknown as string | null;
  if (!ffmpegPath) {
    throw new Error("FFmpeg binary is unavailable.");
  }

  return ffmpegPath;
}

function toCaptureDeviceError(details: string, deviceName: string): string {
  if (details.includes("Could not run graph") || details.includes("already in use by other application")) {
    return `Capture device request failed: ${deviceName} could not be opened. The device is likely in use by another application. Close software that is using the device, or route it through OBS Virtual Camera.`;
  }

  if (details.includes("Could not find output pin from video capture device")) {
    return `Capture device request failed: ${deviceName} has no active video output pin. If this is OBS Virtual Camera, start Virtual Camera in OBS first. If it is already running, this device may not expose frames to FFmpeg on this system.`;
  }

  return `Capture device request failed: ${details}`;
}

function execFileWithTimeout(command: string, args: string[], timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      {
        encoding: "utf8",
        maxBuffer: 16 * 1024 * 1024,
        timeout: timeoutMs,
        windowsHide: true
      },
      (error, stdout, stderr) => {
        if (error) {
          const details = stderr.trim() || stdout.trim() || error.message;
          reject(new Error(details));
          return;
        }

        resolve();
      }
    );
  });
}

async function readImageMetadata(outputPath: string, timeoutMs: number): Promise<{ width: number; height: number }> {
  const script = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$image = [System.Drawing.Image]::FromFile('${escapePowerShellString(outputPath)}')
try {
  [pscustomobject]@{
    width = $image.Width
    height = $image.Height
  } | ConvertTo-Json -Compress
}
finally {
  $image.Dispose()
}
`;

  return runPowerShellJson<{ width: number; height: number }>(script, timeoutMs);
}

async function captureDevice(
  window: WindowDescriptor,
  scale: number,
  maxWidth: number,
  maxHeight: number,
  timeoutMs: number
): Promise<CaptureResult> {
  const outputPath = path.join(os.tmpdir(), `talk-bot2-device-${Date.now()}.png`);
  const inputName = window.sourceName ?? window.hwnd;
  const args = [
    "-hide_banner",
    "-y",
    "-f",
    "dshow",
    "-i",
    `video=${inputName}`,
    "-frames:v",
    "1"
  ];

  const filter = buildScaleFilter(scale, maxWidth, maxHeight);
  if (filter) {
    args.push("-vf", filter);
  }

  args.push(outputPath);

  try {
    await execFileWithTimeout(getFfmpegPath(), args, timeoutMs);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(toCaptureDeviceError(message, window.hwnd));
  }

  const buffer = await fs.readFile(outputPath);
  const metadata = await readImageMetadata(outputPath, timeoutMs);

  return {
    base64Png: buffer.toString("base64"),
    outputPath,
    width: metadata.width,
    height: metadata.height,
    method: "capture-device"
  };
}

export async function captureWindow(
  window: WindowDescriptor,
  scale: number,
  maxWidth: number,
  maxHeight: number,
  timeoutMs: number
): Promise<CaptureResult> {
  if (window.captureTarget === "device") {
    return captureDevice(window, scale, maxWidth, maxHeight, timeoutMs);
  }

  const outputPath = path.join(os.tmpdir(), `talk-bot2-${window.hwnd}-${Date.now()}.png`);
  const script = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;

public static class Win32Capture {
  [DllImport("user32.dll")]
  public static extern bool PrintWindow(IntPtr hWnd, IntPtr hdcBlt, int nFlags);
}
"@

$captureTarget = '${window.captureTarget}'
$hwnd = [IntPtr]::new(${window.captureTarget === "window" ? window.hwnd : "0"})
$x = ${window.x}
$y = ${window.y}
$width = ${window.width}
$height = ${window.height}
$scale = ${scale}
$maxWidth = ${maxWidth}
$maxHeight = ${maxHeight}
$outputPath = '${escapePowerShellString(outputPath)}'

$bitmap = New-Object System.Drawing.Bitmap($width, $height)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$captureMethod = if ($captureTarget -eq 'screen') { 'screen-copy' } else { 'print-window' }

try {
  if ($captureTarget -eq 'window') {
    $hdc = $graphics.GetHdc()
    try {
      $printSucceeded = [Win32Capture]::PrintWindow($hwnd, $hdc, 2)
    }
    finally {
      $graphics.ReleaseHdc($hdc)
    }

    if (-not $printSucceeded) {
      $captureMethod = 'screen-copy'
      $graphics.CopyFromScreen($x, $y, 0, 0, $bitmap.Size)
    }
  }
  else {
    $graphics.CopyFromScreen($x, $y, 0, 0, $bitmap.Size)
  }

    $sizeScale = [Math]::Min($scale, [Math]::Min($maxWidth / [double]$width, $maxHeight / [double]$height))
    $sizeScale = [Math]::Min($sizeScale, 1.0)
    $needsResize = $sizeScale -lt 1
    if ($needsResize) {
        $scaledWidth = [Math]::Max(1, [int]($width * $sizeScale))
        $scaledHeight = [Math]::Max(1, [int]($height * $sizeScale))
        $resized = New-Object System.Drawing.Bitmap($scaledWidth, $scaledHeight)
        $resizedGraphics = [System.Drawing.Graphics]::FromImage($resized)

        try {
            $resizedGraphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $resizedGraphics.DrawImage($bitmap, 0, 0, $scaledWidth, $scaledHeight)
            $resized.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)
        }
        finally {
            $resizedGraphics.Dispose()
            $resized.Dispose()
        }

        [pscustomobject]@{
            outputPath = $outputPath
            width = $scaledWidth
            height = $scaledHeight
          method = $captureMethod
        } | ConvertTo-Json -Compress
    }
    else {
        $bitmap.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)
        [pscustomobject]@{
            outputPath = $outputPath
            width = $width
            height = $height
          method = $captureMethod
        } | ConvertTo-Json -Compress
    }
}
finally {
    $graphics.Dispose()
    $bitmap.Dispose()
}
`;

  const result = await runPowerShellJson<{
    outputPath: string;
    width: number;
    height: number;
    method: "print-window" | "screen-copy";
  }>(script, timeoutMs);
  const buffer = await fs.readFile(result.outputPath);

  return {
    base64Png: buffer.toString("base64"),
    outputPath: result.outputPath,
    width: result.width,
    height: result.height,
    method: result.method
  };
}

export async function deleteCapture(outputPath: string): Promise<void> {
  await fs.rm(outputPath, { force: true });
}