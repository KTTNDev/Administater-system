'use client';

import {useEffect, useState} from 'react';

export type UiThemeId =
  | 'supabase-light'
  | 'supabase-dark'
  | 'supabase-hybrid'
  | 'royal-navy'
  | 'warm-sage'
  | 'obsidian-classic';

export interface UiThemePreset {
  id: UiThemeId;
  name: string;
  subtitle: string;
  isDark: boolean;
  swatches: [string, string, string];
}

export const DEFAULT_UI_THEME: UiThemeId = 'supabase-light';
export const UI_THEME_STORAGE_KEY = 'sarabun:ui-theme';
const THEME_CHANGE_EVENT = 'sarabun-ui-theme-change';

export const UI_THEME_PRESETS: readonly UiThemePreset[] = [
  {
    id: 'supabase-light',
    name: 'Supabase Light',
    subtitle: 'สว่างสะอาดตา พื้นเทาอ่อนนุ่ม แต้มเขียว Emerald พอดีตา',
    isDark: false,
    swatches: ['#F4F5F7', '#FAFAFA', '#168055'],
  },
  {
    id: 'supabase-dark',
    name: 'Supabase Dark',
    subtitle: 'โหมดมืดเทาเข้มนุ่ม (#171717) ไม่ดำสนิท กระดาษ A4 คงสีขาว',
    isDark: true,
    swatches: ['#121212', '#1C1C1C', '#3ECF8E'],
  },
  {
    id: 'supabase-hybrid',
    name: 'Supabase Hybrid',
    subtitle: 'แถบซ้ายเทาเข้มนุ่ม พื้นที่ทำงานสว่าง สบายตาทั้งวัน',
    isDark: false,
    swatches: ['#171717', '#EFF2F5', '#168055'],
  },
  {
    id: 'royal-navy',
    name: 'Modern Slate & Navy',
    subtitle: 'โทนกรมท่าราชการ สุขุม เรียบร้อย อ่านง่าย',
    isDark: false,
    swatches: ['#EDF1F5', '#FFFFFF', '#0F3D6E'],
  },
  {
    id: 'warm-sage',
    name: 'Warm Paper & Sage',
    subtitle: 'พื้นกระดาษอุ่นลดแสงสีฟ้า ผสานเขียวใบไม้เข้มสุภาพ',
    isDark: false,
    swatches: ['#F4F3EF', '#ECEAE4', '#166534'],
  },
  {
    id: 'obsidian-classic',
    name: 'Classic Obsidian',
    subtitle: 'ธีมดั้งเดิม แถบดำตัดเขียวสด',
    isDark: false,
    swatches: ['#0D1014', '#E6EBF0', '#00E664'],
  },
] as const;

const VALID_IDS = new Set<string>(UI_THEME_PRESETS.map(p => p.id));

export function isValidUiTheme(value: string | null | undefined): value is UiThemeId {
  return Boolean(value && VALID_IDS.has(value));
}

export function readUiTheme(): UiThemeId {
  if (typeof window === 'undefined') return DEFAULT_UI_THEME;
  try {
    const raw = window.localStorage.getItem(UI_THEME_STORAGE_KEY);
    if (isValidUiTheme(raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_UI_THEME;
}

export function applyUiTheme(theme: UiThemeId = readUiTheme()): UiThemeId {
  const safeTheme = isValidUiTheme(theme) ? theme : DEFAULT_UI_THEME;
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.dataset.uiTheme = safeTheme;
    if (safeTheme === 'supabase-dark') {
      root.dataset.theme = 'dark';
    } else {
      delete root.dataset.theme;
    }
  }
  return safeTheme;
}

export function setUiTheme(theme: UiThemeId): void {
  const safeTheme = isValidUiTheme(theme) ? theme : DEFAULT_UI_THEME;
  try {
    window.localStorage.setItem(UI_THEME_STORAGE_KEY, safeTheme);
  } catch {
    // ignore storage errors
  }
  applyUiTheme(safeTheme);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT, {detail: safeTheme}));
  }
}

export function useUiTheme() {
  const [theme, setThemeState] = useState<UiThemeId>(DEFAULT_UI_THEME);

  useEffect(() => {
    const sync = () => {
      const current = readUiTheme();
      setThemeState(current);
      applyUiTheme(current);
    };
    sync();
    window.addEventListener(THEME_CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return {
    theme,
    preset: UI_THEME_PRESETS.find(p => p.id === theme) ?? UI_THEME_PRESETS[0],
    setTheme: (next: UiThemeId) => {
      setUiTheme(next);
      setThemeState(next);
    },
  };
}
