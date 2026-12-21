import 'server-only';
import {randomUUID} from 'node:crypto';
import {db} from './db';
import {
  CatalogKindSchema,
  CatalogMetaSchema,
  CatalogUpsertInputSchema,
  normalizeCatalogKey,
  type CatalogKind,
  type CatalogMeta,
  type FormCatalogEntry,
} from './form-catalog';

const TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS form_catalog (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    label TEXT NOT NULL,
    norm_key TEXT NOT NULL,
    meta TEXT NOT NULL DEFAULT '{}',
    use_count INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL,
    UNIQUE(kind, norm_key)
  );
  CREATE INDEX IF NOT EXISTS form_catalog_kind_idx ON form_catalog(kind, use_count DESC, updated_at DESC);
`;

function conn() {
  const c = db();
  c.exec(TABLE_SQL);
  return c;
}

function decodeRow(row: Record<string, unknown>): FormCatalogEntry {
  let meta: CatalogMeta = {};
  try {
    const parsed = CatalogMetaSchema.safeParse(JSON.parse(String(row.meta || '{}')));
    if (parsed.success) meta = parsed.data;
  } catch {
    meta = {};
  }
  return {
    id: String(row.id),
    kind: CatalogKindSchema.parse(row.kind),
    label: String(row.label),
    meta,
    useCount: Number(row.use_count) || 1,
    updatedAt: String(row.updated_at),
  };
}

export function listFormCatalog(kind?: CatalogKind): FormCatalogEntry[] {
  const c = conn();
  const rows = kind
    ? c
        .prepare('SELECT * FROM form_catalog WHERE kind = ? ORDER BY use_count DESC, updated_at DESC')
        .all(kind)
    : c
        .prepare('SELECT * FROM form_catalog ORDER BY kind ASC, use_count DESC, updated_at DESC')
        .all();
  return rows.map(r => decodeRow(r as Record<string, unknown>));
}

function cleanMeta(meta: CatalogMeta): CatalogMeta {
  const out: CatalogMeta = {};
  if (meta.position?.trim()) out.position = meta.position.trim();
  if (meta.actingLine?.trim()) out.actingLine = meta.actingLine.trim();
  if (meta.actingTarget?.trim()) out.actingTarget = meta.actingTarget.trim();
  if (meta.address?.trim()) out.address = meta.address.trim();
  if (meta.unit?.trim()) out.unit = meta.unit.trim();
  if (typeof meta.unitPrice === 'number' && Number.isFinite(meta.unitPrice) && meta.unitPrice >= 0) {
    out.unitPrice = meta.unitPrice;
  }
  if (meta.note?.trim()) out.note = meta.note.trim();
  return out;
}

export function upsertFormCatalog(rawInput: unknown): FormCatalogEntry {
  const input = CatalogUpsertInputSchema.parse(rawInput);
  const c = conn();
  const normKey = normalizeCatalogKey(input.label);
  const now = new Date().toISOString();
  const incomingMeta = cleanMeta(input.meta);

  return c.transaction(() => {
    const existing = c
      .prepare('SELECT * FROM form_catalog WHERE kind = ? AND norm_key = ?')
      .get(input.kind, normKey) as Record<string, unknown> | undefined;

    if (existing) {
      const prev = decodeRow(existing);
      const mergedMeta: CatalogMeta = {...prev.meta, ...incomingMeta};
      const nextCount = prev.useCount + 1;
      c.prepare(
        'UPDATE form_catalog SET label = ?, meta = ?, use_count = ?, updated_at = ? WHERE id = ?',
      ).run(input.label.trim(), JSON.stringify(mergedMeta), nextCount, now, prev.id);
      return {
        ...prev,
        label: input.label.trim(),
        meta: mergedMeta,
        useCount: nextCount,
        updatedAt: now,
      };
    }

    const id = randomUUID();
    c.prepare(
      'INSERT INTO form_catalog (id, kind, label, norm_key, meta, use_count, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
    ).run(id, input.kind, input.label.trim(), normKey, JSON.stringify(incomingMeta), now);

    return {
      id,
      kind: input.kind,
      label: input.label.trim(),
      meta: incomingMeta,
      useCount: 1,
      updatedAt: now,
    };
  })();
}

export function deleteFormCatalog(id: string): boolean {
  const c = conn();
  const res = c.prepare('DELETE FROM form_catalog WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}
