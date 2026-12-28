import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import {inferFiscalYearBEFromDate} from './export-filename';

export const MIRROR_CATEGORIES = {
  PROCUREMENT: '01_จัดซื้อจัดจ้าง',
  CASE_FOLDERS: '02_แฟ้มงานสารบรรณ',
  PLAN_PACKS: '03_งานแผนพัฒนาท้องถิ่น',
  SPENDING_PLANS: '04_แผนการใช้จ่ายเงินรวม',
  INVENTORY: '05_คลังพัสดุและครุภัณฑ์',
  STANDALONE: '06_หนังสือเดี่ยว',
  PERSONAL: '99_ไฟล์แนบ-เอกสารทั่วไป',
} as const;

export const PROCUREMENT_TYPE_DIRS = {
  BUY: '01_จัดซื้อ',
  HIRE: '02_จัดจ้าง',
  RENT: '03_เช่า',
  CIRCULAR: '04_หนังสือเวียน_ว804-ว119',
} as const;

/** Current Thai fiscal year BE (Oct–Dec belongs to next fiscal year). */
export function currentFiscalYearBE(now = new Date()): number {
  const yearBE = now.getFullYear() + 543;
  return now.getMonth() >= 9 ? yearBE + 1 : yearBE;
}

/** Extract a 4-digit Thai BE year (e.g. 2570) from free text like "1/2570" or ISO date. */
export function resolveFiscalYearBE(opts: {
  fiscalYearBE?: number | string | null;
  date?: string | null;
  textHint?: string | null;
}): number {
  if (opts.fiscalYearBE !== undefined && opts.fiscalYearBE !== null && opts.fiscalYearBE !== '') {
    const n = Number(
      String(opts.fiscalYearBE)
        .replace(/[๐-๙]/g, ch => String('๐๑๒๓๔๕๖๗๘๙'.indexOf(ch)))
        .replace(/\D/g, ''),
    );
    if (Number.isFinite(n) && n > 2400 && n < 2800) return Math.round(n);
  }
  const fromDate = inferFiscalYearBEFromDate(opts.date);
  if (fromDate && fromDate > 2400 && fromDate < 2800) return fromDate;

  if (opts.textHint) {
    const normalized = opts.textHint.replace(/[๐-๙]/g, ch => String('๐๑๒๓๔๕๖๗๘๙'.indexOf(ch)));
    const m = normalized.match(/(25\d{2}|26\d{2})/);
    if (m) return Number(m[1]);
  }
  return currentFiscalYearBE();
}

/**
 * Option 1 unified folder hierarchy:
 * `<targetRoot>\ปีงบ <FY>\<categoryDir>`
 * Also ensures `<targetRoot>\ปีงบ <FY>\99_ไฟล์แนบ-เอกสารทั่วไป` exists as a safe user-owned space.
 */
export function mirrorCategoryDir(
  targetRoot: string,
  category: (typeof MIRROR_CATEGORIES)[keyof typeof MIRROR_CATEGORIES],
  fiscalYearBE?: number,
): string {
  const fy =
    fiscalYearBE && Number.isFinite(fiscalYearBE) && fiscalYearBE > 2400
      ? Math.round(fiscalYearBE)
      : currentFiscalYearBE();
  const fyRoot = path.join(targetRoot, `ปีงบ ${fy}`);
  fs.mkdirSync(path.join(fyRoot, MIRROR_CATEGORIES.PERSONAL), {recursive: true});
  const catDir = path.join(fyRoot, category);
  fs.mkdirSync(catDir, {recursive: true});
  return catDir;
}
