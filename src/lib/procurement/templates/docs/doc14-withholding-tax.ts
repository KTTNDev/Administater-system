import {documentModel, paragraph as p, type TemplateContext} from '../helpers';

/** Placeholder IR model for Doc 14 — mapped directly to Core `type: 'withholding-tax'` (แบบ 4235) in mapper.ts. */
export function buildDoc14(x: TemplateContext) {
  return documentModel(x, '14', 'CUSTOM_FORM', 'ใบรับรองการหักภาษี ณ ที่จ่าย (แบบ 4235)', [
    p(`ใบรับรองการหักภาษี ณ ที่จ่าย (แบบ 4235) สำหรับ ${x.c.vendor.shopName}`),
  ]);
}
