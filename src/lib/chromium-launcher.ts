import 'server-only';
import fs from 'node:fs';
import os from 'node:os';
import {chromium, type Browser} from 'playwright';

const SIX_HALF_GB = 6.5 * 1024 * 1024 * 1024;

/**
 * True on low-spec PCs (<= 6.5 GB RAM or <= 4 logical CPUs) or when SARABUN_LOW_SPEC=1.
 */
export function isLowSpecHost(): boolean {
  if (process.env.SARABUN_LOW_SPEC === '1') return true;
  if (process.env.SARABUN_LOW_SPEC === '0') return false;
  return os.totalmem() <= SIX_HALF_GB || (os.cpus().length || 2) <= 4;
}

/**
 * Bounds parallel Chromium tabs so a 4 GB RAM / low-CPU machine never swaps or freezes.
 */
export function getEffectiveConcurrency(requested = 3): number {
  const safeReq = Math.max(1, Math.floor(requested));
  if (isLowSpecHost()) return 1;
  return Math.min(safeReq, 3);
}

/**
 * Resolves system Chrome/Edge executable so we don't duplicate bundled browsers.
 */
export function resolveChromiumExecutablePath(): string | undefined {
  if (process.env.CHROMIUM_EXECUTABLE_PATH) return process.env.CHROMIUM_EXECUTABLE_PATH;
  return [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].find(p => fs.existsSync(p));
}

/**
 * Launches headless Chromium with lean low-RAM / low-CPU flags (saves ~150-350 MB per instance).
 */
export async function launchLeanChromium(): Promise<Browser> {
  const lowSpec = isLowSpecHost();
  const executablePath = resolveChromiumExecutablePath();
  const args = [
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-sync',
    '--metrics-recording-only',
    '--no-first-run',
    '--mute-audio',
    '--disable-features=BackForwardCache,SpareRendererForSitePerProcess,TranslateUI',
    '--renderer-process-limit=1',
    `--js-flags=--max-old-space-size=${lowSpec ? 224 : 384}${lowSpec ? ' --optimize-for-size' : ''}`,
  ];
  return chromium.launch({
    headless: true,
    ...(executablePath ? {executablePath} : {}),
    args,
  });
}
