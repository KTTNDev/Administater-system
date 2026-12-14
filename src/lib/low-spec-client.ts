'use client';

import {useEffect, useState} from 'react';

export type PerformanceMode = 'auto' | 'lite' | 'full';

const STORAGE_KEY = 'sarabun:perf-mode';
const CHANGE_EVENT = 'sarabun-perf-mode-change';

export interface ClientHardwareInfo {
  memoryGb: number | null;
  cpuCores: number | null;
  detectedLowSpec: boolean;
}

export function getClientHardwareInfo(): ClientHardwareInfo {
  if (typeof navigator === 'undefined') {
    return {memoryGb: null, cpuCores: null, detectedLowSpec: false};
  }
  const nav = navigator as Navigator & {deviceMemory?: number};
  const memoryGb = typeof nav.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory) ? nav.deviceMemory : null;
  const cpuCores = typeof nav.hardwareConcurrency === 'number' && Number.isFinite(nav.hardwareConcurrency) ? nav.hardwareConcurrency : null;
  const detectedLowSpec = (memoryGb !== null && memoryGb <= 4) || (cpuCores !== null && cpuCores <= 4);
  return {memoryGb, cpuCores, detectedLowSpec};
}

export function readPerformanceMode(): PerformanceMode {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === 'lite' || raw === 'full' || raw === 'auto') return raw;
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

export function isLowSpecClient(mode: PerformanceMode = readPerformanceMode()): boolean {
  if (mode === 'lite') return true;
  if (mode === 'full') return false;
  return getClientHardwareInfo().detectedLowSpec;
}

export function applyPerformanceMode(mode: PerformanceMode = readPerformanceMode()): boolean {
  const lowSpec = isLowSpecClient(mode);
  if (typeof document !== 'undefined') {
    if (lowSpec) document.documentElement.dataset.lowSpec = 'true';
    else delete document.documentElement.dataset.lowSpec;
  }
  return lowSpec;
}

export function setPerformanceMode(mode: PerformanceMode): void {
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // ignore
  }
  applyPerformanceMode(mode);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, {detail: mode}));
  }
}

export function usePerformanceMode() {
  const [mode, setModeState] = useState<PerformanceMode>('auto');
  const [lowSpec, setLowSpec] = useState(false);
  const [hw, setHw] = useState<ClientHardwareInfo>({memoryGb: null, cpuCores: null, detectedLowSpec: false});

  useEffect(() => {
    const sync = () => {
      const m = readPerformanceMode();
      setModeState(m);
      setHw(getClientHardwareInfo());
      setLowSpec(applyPerformanceMode(m));
    };
    sync();
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return {
    mode,
    lowSpec,
    hw,
    setMode: (next: PerformanceMode) => {
      setPerformanceMode(next);
      setModeState(next);
      setLowSpec(isLowSpecClient(next));
    },
  };
}
