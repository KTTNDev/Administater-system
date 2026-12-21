import {z} from 'zod';

export const CatalogKindSchema = z.enum(['person', 'place', 'item']);
export type CatalogKind = z.infer<typeof CatalogKindSchema>;

export const CatalogMetaSchema = z
  .object({
    position: z.string().trim().max(400).optional(),
    actingLine: z.string().trim().max(400).optional(),
    actingTarget: z.string().trim().max(400).optional(),
    address: z.string().trim().max(600).optional(),
    unit: z.string().trim().max(80).optional(),
    unitPrice: z.number().finite().nonnegative().max(999999999.99).optional(),
    note: z.string().trim().max(400).optional(),
  })
  .strict();

export type CatalogMeta = z.infer<typeof CatalogMetaSchema>;

export const CatalogUpsertInputSchema = z
  .object({
    kind: CatalogKindSchema,
    label: z.string().trim().min(1, 'กรุณาระบุชื่อรายการ').max(400),
    meta: CatalogMetaSchema.default({}),
  })
  .strict();

export type CatalogUpsertInput = z.infer<typeof CatalogUpsertInputSchema>;

export interface FormCatalogEntry {
  id: string;
  kind: CatalogKind;
  label: string;
  meta: CatalogMeta;
  useCount: number;
  updatedAt: string;
}

export const CATALOG_KIND_LABELS: Record<CatalogKind, string> = {
  person: 'รายชื่อบุคคล / ตำแหน่ง',
  place: 'ชื่อสถานที่ / หน่วยงาน',
  item: 'รายการพัสดุ / ซื้อ-จ้าง-เช่า',
};

export function normalizeCatalogKey(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase('th').replace(/\s+/g, ' ').trim();
}
