export const APPENDIX_LAYOUTS = [
  'auto',
  '1-per-page',
  'stack',
  'columns',
  '3-stack',
  '3-top1-bottom2',
  '4-grid',
  '6-grid-2x3',
  '6-grid-3x2',
] as const;

export type AppendixLayout = (typeof APPENDIX_LAYOUTS)[number];

export interface AppendixLayoutMeta {
  id: AppendixLayout;
  label: string;
  shortLabel: string;
  perPageLabel: string;
  perPage: number | null; // null for 'auto'
  hint: string;
}

export const APPENDIX_LAYOUT_OPTIONS: readonly AppendixLayoutMeta[] = [
  {
    id: 'auto',
    label: 'อัตโนมัติ (แนะนำ)',
    shortLabel: 'อัตโนมัติ',
    perPageLabel: 'อัตโนมัติ',
    perPage: null,
    hint: 'ปรับจำนวนรูปและแนววางตามสัดส่วนภาพอัตโนมัติ',
  },
  {
    id: '1-per-page',
    label: '1 รูป / แผ่น (เต็มหน้า)',
    shortLabel: '1 รูป',
    perPageLabel: '1 รูป/แผ่น',
    perPage: 1,
    hint: 'ภาพเดี่ยวขนาดใหญ่เต็มแผ่น A4',
  },
  {
    id: 'stack',
    label: '2 รูป / แผ่น (แนวตั้งบน–ล่าง)',
    shortLabel: '2 บน–ล่าง',
    perPageLabel: '2 รูป/แผ่น',
    perPage: 2,
    hint: 'เหมาะกับภาพแนวนอน เรียง 2 แถว',
  },
  {
    id: 'columns',
    label: '2 รูป / แผ่น (ซ้าย–ขวา)',
    shortLabel: '2 ซ้าย–ขวา',
    perPageLabel: '2 รูป/แผ่น',
    perPage: 2,
    hint: 'เหมาะกับภาพแนวตั้ง วางคู่ 2 คอลัมน์',
  },
  {
    id: '3-stack',
    label: '3 รูป / แผ่น (แนวตั้ง 3 แถว)',
    shortLabel: '3 แนวตั้ง',
    perPageLabel: '3 รูป/แผ่น',
    perPage: 3,
    hint: 'ภาพแนวนอนเรียงบนลงล่าง 3 ภาพ',
  },
  {
    id: '3-top1-bottom2',
    label: '3 รูป / แผ่น (บน 1 ล่าง 2)',
    shortLabel: '3 บน1 ล่าง2',
    perPageLabel: '3 รูป/แผ่น',
    perPage: 3,
    hint: 'ภาพหลักด้านบน 1 ภาพ + ภาพประกอบด้านล่าง 2 ภาพ',
  },
  {
    id: '4-grid',
    label: '4 รูป / แผ่น (ตาราง 2×2)',
    shortLabel: '4 รูป (2×2)',
    perPageLabel: '4 รูป/แผ่น',
    perPage: 4,
    hint: 'จัดวางมาตรฐาน 2 คอลัมน์ 2 แถว',
  },
  {
    id: '6-grid-2x3',
    label: '6 รูป / แผ่น (ตาราง 2×3)',
    shortLabel: '6 รูป (2×3)',
    perPageLabel: '6 รูป/แผ่น',
    perPage: 6,
    hint: '2 คอลัมน์ 3 แถว เหมาะกับภาพแนวนอนหลายภาพ',
  },
  {
    id: '6-grid-3x2',
    label: '6 รูป / แผ่น (ตาราง 3×2)',
    shortLabel: '6 รูป (3×2)',
    perPageLabel: '6 รูป/แผ่น',
    perPage: 6,
    hint: '3 คอลัมน์ 2 แถว เหมาะกับภาพแนวตั้งหลายภาพ',
  },
] as const;

export type PhotoSheetMode = 'appendix' | 'procurement' | 'minutes';

/** Returns how many images belong on each A4 page for a given layout & mode. */
export function resolvePhotosPerPage(
  layout: AppendixLayout | undefined,
  totalImages: number,
  mode: PhotoSheetMode,
): number {
  switch (layout ?? 'auto') {
    case '1-per-page':
      return 1;
    case 'stack':
    case 'columns':
      return 2;
    case '3-stack':
    case '3-top1-bottom2':
      return 3;
    case '4-grid':
      return 4;
    case '6-grid-2x3':
    case '6-grid-3x2':
      return 6;
    case 'auto':
    default:
      if (mode === 'appendix') return 2;
      return totalImages <= 2 ? 2 : 4;
  }
}

/** Returns CSS modifier class(es) for procurement & minutes photo sheets. */
export function resolvePhotoSheetClass(
  layout: AppendixLayout | undefined,
  perPage: number,
): string {
  switch (layout ?? 'auto') {
    case '1-per-page':
      return 'photo-layout-1';
    case 'stack':
      return 'photo-layout-2-stack';
    case 'columns':
      return 'photo-columns photo-layout-2-cols';
    case '3-stack':
      return 'photo-layout-3-stack';
    case '3-top1-bottom2':
      return 'photo-columns photo-layout-3-top1-bottom2';
    case '4-grid':
      return 'photo-columns photo-layout-4';
    case '6-grid-2x3':
      return 'photo-columns photo-layout-6-2x3';
    case '6-grid-3x2':
      return 'photo-columns photo-layout-6-3x2';
    case 'auto':
    default:
      return perPage >= 4 ? 'photo-columns photo-layout-4' : 'photo-layout-2-stack';
  }
}

/** Returns CSS modifier class for general Core appendix sheets. */
export function resolveAppendixSheetClass(
  layout: AppendixLayout | undefined,
  batchOrientations: ReadonlyArray<'landscape' | 'portrait'>,
): string {
  switch (layout ?? 'auto') {
    case '1-per-page':
      return 'single-image';
    case 'stack':
      return 'landscape-pair';
    case 'columns':
      return 'portrait-pair';
    case '3-stack':
      return 'grid-3-stack';
    case '3-top1-bottom2':
      return 'grid-3-top1-bottom2';
    case '4-grid':
      return 'grid-4';
    case '6-grid-2x3':
      return 'grid-6-2x3';
    case '6-grid-3x2':
      return 'grid-6-3x2';
    case 'auto':
    default:
      if (batchOrientations.length <= 1) return 'single-image';
      if (batchOrientations.every(o => o === 'landscape')) return 'landscape-pair';
      if (batchOrientations.every(o => o === 'portrait')) return 'portrait-pair';
      return 'mixed-pair';
  }
}
