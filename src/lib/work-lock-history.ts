import 'server-only';
import {randomUUID} from 'node:crypto';
import {db} from './db';

export type WorkModule = 'procurement' | 'document' | 'case_folder';
export type RevisionAction = 'SAVE' | 'LOCK' | 'UNLOCK' | 'RESTORE' | 'SYNC';

export interface FieldChange {
  field: string;
  before: string;
  after: string;
}

export interface WorkLock {
  module: WorkModule;
  entityId: string;
  lockedAt: string;
  lockedBy: string;
  reason: string;
}

export interface WorkRevisionSummary {
  id: string;
  module: WorkModule;
  entityId: string;
  version: number;
  action: RevisionAction;
  actor: string;
  note: string;
  changes: FieldChange[];
  hasSnapshot: boolean;
  createdAt: string;
}

const MAX_REVISIONS_PER_ENTITY = 30;

export class WorkLockedError extends Error {
  readonly status = 423;
  constructor(lock: WorkLock) {
    const why = lock.reason ? ` (${lock.reason})` : '';
    super(`งานนี้ถูกล็อคอยู่${why} กรุณากด "ปลดล็อค" ก่อนแก้ไขหรือบันทึกข้อมูล`);
  }
}

export function ensureWorkLockTables() {
  const conn = db();
  conn.exec(`
    CREATE TABLE IF NOT EXISTS work_locks (
      module TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      locked_at TEXT NOT NULL,
      locked_by TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (module, entity_id)
    );
    CREATE TABLE IF NOT EXISTS work_revisions (
      id TEXT PRIMARY KEY,
      module TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 0,
      action TEXT NOT NULL,
      actor TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      changes_json TEXT NOT NULL DEFAULT '[]',
      snapshot_json TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS work_revisions_entity_idx
      ON work_revisions(module, entity_id, created_at DESC);
  `);
  return conn;
}

export function getWorkLock(module: WorkModule, entityId: string): WorkLock | null {
  const conn = ensureWorkLockTables();
  const row = conn
    .prepare('SELECT module, entity_id, locked_at, locked_by, reason FROM work_locks WHERE module=? AND entity_id=?')
    .get(module, entityId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    module: row.module as WorkModule,
    entityId: String(row.entity_id),
    lockedAt: String(row.locked_at),
    lockedBy: String(row.locked_by ?? ''),
    reason: String(row.reason ?? ''),
  };
}

export function listWorkLocks(module: WorkModule): Record<string, WorkLock> {
  const conn = ensureWorkLockTables();
  const rows = conn
    .prepare('SELECT module, entity_id, locked_at, locked_by, reason FROM work_locks WHERE module=?')
    .all(module) as Array<Record<string, unknown>>;
  const map: Record<string, WorkLock> = {};
  for (const r of rows) {
    const entityId = String(r.entity_id);
    map[entityId] = {
      module: r.module as WorkModule,
      entityId,
      lockedAt: String(r.locked_at),
      lockedBy: String(r.locked_by ?? ''),
      reason: String(r.reason ?? ''),
    };
  }
  return map;
}

export function assertWorkNotLocked(module: WorkModule, entityId: string): void {
  const lock = getWorkLock(module, entityId);
  if (lock) throw new WorkLockedError(lock);
}

export function setWorkLock(params: {
  module: WorkModule;
  entityId: string;
  locked: boolean;
  actor?: string;
  reason?: string;
  version?: number;
  snapshot?: unknown;
}): WorkLock | null {
  const conn = ensureWorkLockTables();
  const now = new Date().toISOString();
  const actor = (params.actor || '').trim();
  const reason = (params.reason || '').trim();

  if (params.locked) {
    conn
      .prepare(
        `INSERT INTO work_locks(module, entity_id, locked_at, locked_by, reason)
         VALUES(?, ?, ?, ?, ?)
         ON CONFLICT(module, entity_id) DO UPDATE SET
           locked_at=excluded.locked_at,
           locked_by=excluded.locked_by,
           reason=excluded.reason`,
      )
      .run(params.module, params.entityId, now, actor, reason);
    recordWorkRevision({
      module: params.module,
      entityId: params.entityId,
      version: params.version ?? 0,
      action: 'LOCK',
      actor,
      note: reason || 'ล็อคงานป้องกันการแก้ไขโดยไม่ตั้งใจ',
      changes: [],
      snapshot: params.snapshot,
    });
    return {
      module: params.module,
      entityId: params.entityId,
      lockedAt: now,
      lockedBy: actor,
      reason,
    };
  }

  conn.prepare('DELETE FROM work_locks WHERE module=? AND entity_id=?').run(params.module, params.entityId);
  recordWorkRevision({
    module: params.module,
    entityId: params.entityId,
    version: params.version ?? 0,
    action: 'UNLOCK',
    actor,
    note: reason || 'ปลดล็อคเพื่อแก้ไขข้อมูล',
    changes: [],
    snapshot: params.snapshot,
  });
  return null;
}

export function recordWorkRevision(params: {
  module: WorkModule;
  entityId: string;
  version: number;
  action: RevisionAction;
  actor?: string;
  note?: string;
  changes: FieldChange[];
  snapshot?: unknown;
}): string {
  const conn = ensureWorkLockTables();
  const id = randomUUID();
  const now = new Date().toISOString();
  const snapshotJson = params.snapshot !== undefined ? JSON.stringify(params.snapshot) : '';
  conn
    .prepare(
      `INSERT INTO work_revisions(id, module, entity_id, version, action, actor, note, changes_json, snapshot_json, created_at)
       VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      params.module,
      params.entityId,
      params.version,
      params.action,
      params.actor ?? '',
      params.note ?? '',
      JSON.stringify(params.changes.slice(0, 40)),
      snapshotJson,
      now,
    );

  // Prune old revisions beyond MAX_REVISIONS_PER_ENTITY
  conn
    .prepare(
      `DELETE FROM work_revisions
       WHERE module=? AND entity_id=? AND id NOT IN (
         SELECT id FROM work_revisions
         WHERE module=? AND entity_id=?
         ORDER BY created_at DESC, rowid DESC
         LIMIT ?
       )`,
    )
    .run(params.module, params.entityId, params.module, params.entityId, MAX_REVISIONS_PER_ENTITY);

  return id;
}

export function listWorkRevisions(module: WorkModule, entityId: string, limit = 30): WorkRevisionSummary[] {
  const conn = ensureWorkLockTables();
  const rows = conn
    .prepare(
      `SELECT id, module, entity_id, version, action, actor, note, changes_json, length(snapshot_json) AS snap_len, created_at
       FROM work_revisions
       WHERE module=? AND entity_id=?
       ORDER BY created_at DESC, rowid DESC
       LIMIT ?`,
    )
    .all(module, entityId, limit) as Array<Record<string, unknown>>;

  return rows.map(r => {
    let changes: FieldChange[] = [];
    try {
      const parsed = JSON.parse(String(r.changes_json || '[]'));
      if (Array.isArray(parsed)) changes = parsed;
    } catch {
      // ignore
    }
    return {
      id: String(r.id),
      module: r.module as WorkModule,
      entityId: String(r.entity_id),
      version: Number(r.version ?? 0),
      action: r.action as RevisionAction,
      actor: String(r.actor ?? ''),
      note: String(r.note ?? ''),
      changes,
      hasSnapshot: Number(r.snap_len ?? 0) > 2,
      createdAt: String(r.created_at),
    };
  });
}

export function getRevisionSnapshot(module: WorkModule, entityId: string, revisionId: string): {
  revision: WorkRevisionSummary;
  snapshot: unknown;
} | null {
  const conn = ensureWorkLockTables();
  const r = conn
    .prepare(
      `SELECT id, module, entity_id, version, action, actor, note, changes_json, snapshot_json, created_at
       FROM work_revisions
       WHERE id=? AND module=? AND entity_id=?`,
    )
    .get(revisionId, module, entityId) as Record<string, unknown> | undefined;
  if (!r || !r.snapshot_json) return null;
  let changes: FieldChange[] = [];
  let snapshot: unknown = null;
  try {
    changes = JSON.parse(String(r.changes_json || '[]'));
    snapshot = JSON.parse(String(r.snapshot_json));
  } catch {
    return null;
  }
  return {
    revision: {
      id: String(r.id),
      module: r.module as WorkModule,
      entityId: String(r.entity_id),
      version: Number(r.version ?? 0),
      action: r.action as RevisionAction,
      actor: String(r.actor ?? ''),
      note: String(r.note ?? ''),
      changes,
      hasSnapshot: true,
      createdAt: String(r.created_at),
    },
    snapshot,
  };
}

// ---------------------------------------------------------------------------
// Human-Readable Thai Field Diff Engines
// ---------------------------------------------------------------------------

function clip(val: unknown, max = 72): string {
  const s = String(val ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return '—';
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

function fmtMoney(n: number): string {
  return Number.isFinite(n)
    ? n.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})
    : '0.00';
}

function pushDiff(out: FieldChange[], field: string, before: unknown, after: unknown) {
  const b = clip(before);
  const a = clip(after);
  if (b !== a) out.push({field, before: b, after: a});
}

function procTotal(caseInput: Record<string, unknown>): number {
  const items = Array.isArray(caseInput.items) ? (caseInput.items as Array<Record<string, unknown>>) : [];
  return items.reduce((sum, it) => {
    const line =
      it.pricingMode === 'LUMP_SUM'
        ? Number(it.lumpSumTotal ?? 0)
        : Number(it.quantity ?? 0) * Number(it.unitPrice ?? 0);
    return sum + (Number.isFinite(line) ? line : 0);
  }, 0);
}

const PROC_DOC_LABELS: Record<string, string> = {
  doc1_approvePrinciple: 'เอกสาร 1 (ขออนุมัติ)',
  doc2_assignSpec: 'เอกสาร 2 (กำหนดสเปก)',
  doc3_reportSpec: 'เอกสาร 3 (รายงานสเปก)',
  doc6_1_purchaseRequest: 'เอกสาร 6.1 (รายงานขอซื้อ/จ้าง/เช่า)',
  doc6_2_inspectorOrder: 'เอกสาร 6.2 (คำสั่งตรวจรับ)',
  doc7_evalReport: 'เอกสาร 7 (รายงานผล)',
  doc8_winnerAnnouncement: 'เอกสาร 8 (ประกาศผู้ชนะ)',
  doc9_contractNotice: 'เอกสาร 9 (แจ้งลงนาม)',
  doc10_purchaseOrder: 'เอกสาร 10 (ใบสั่ง)',
  doc11_1_inspectionReport: 'เอกสาร 11.1 (รายงานตรวจรับ)',
  doc12_finalSummary: 'เอกสาร 12 (รายงานผล)',
  doc13_disbursement: 'เอกสาร 13 (ขออนุมัติเบิก)',
};

export function diffProcurementCases(
  prevRec: Record<string, unknown> | null,
  nextRec: Record<string, unknown>,
): FieldChange[] {
  if (!prevRec) {
    const ci = (nextRec.caseInput ?? {}) as Record<string, unknown>;
    return [{field: 'สร้างงานใหม่', before: '—', after: clip(ci.projectTitleShort || 'งานจัดซื้อจัดจ้าง')}];
  }
  const out: FieldChange[] = [];
  const p = (prevRec.caseInput ?? {}) as Record<string, unknown>;
  const n = (nextRec.caseInput ?? {}) as Record<string, unknown>;

  const typeLabel = (t: unknown) => (t === 'HIRE' ? 'งานจ้าง' : t === 'RENT' ? 'งานเช่า' : 'งานซื้อ');
  pushDiff(out, 'ประเภทงาน', typeLabel(p.procurementType), typeLabel(n.procurementType));
  pushDiff(out, 'ชื่อเรื่องย่อ', p.projectTitleShort, n.projectTitleShort);
  pushDiff(out, 'เหตุผลความจำเป็น', p.purposeText, n.purposeText);

  const pTotal = procTotal(p);
  const nTotal = procTotal(n);
  if (Math.abs(pTotal - nTotal) > 0.005) {
    out.push({field: 'วงเงินรวม (บาท)', before: fmtMoney(pTotal), after: fmtMoney(nTotal)});
  }

  const pItems = Array.isArray(p.items) ? (p.items as Array<Record<string, unknown>>) : [];
  const nItems = Array.isArray(n.items) ? (n.items as Array<Record<string, unknown>>) : [];
  if (pItems.length !== nItems.length) {
    out.push({field: 'จำนวนรายการพัสดุ', before: `${pItems.length} รายการ`, after: `${nItems.length} รายการ`});
  } else {
    const pDesc = pItems.map(i => String(i.description ?? '')).join(' | ');
    const nDesc = nItems.map(i => String(i.description ?? '')).join(' | ');
    if (pDesc !== nDesc) {
      out.push({field: 'รายละเอียดรายการพัสดุ', before: clip(pDesc, 50), after: clip(nDesc, 50)});
    }
  }

  const pv = (p.vendor ?? {}) as Record<string, unknown>;
  const nv = (n.vendor ?? {}) as Record<string, unknown>;
  pushDiff(out, 'ร้านค้า / ผู้รับจ้าง', pv.shopName, nv.shopName);
  pushDiff(out, 'กำหนดส่งมอบ (วัน)', p.deliveryDays, n.deliveryDays);
  pushDiff(out, 'สถานที่ส่งมอบ', p.deliveryLocation, n.deliveryLocation);
  pushDiff(out, 'ระยะรับประกัน', p.warrantyText, n.warrantyText);

  const pExtra = Array.isArray(p.torExtraConditions) ? p.torExtraConditions.join('; ') : '';
  const nExtra = Array.isArray(n.torExtraConditions) ? n.torExtraConditions.join('; ') : '';
  pushDiff(out, 'เงื่อนไข TOR เพิ่มเติม (4.2.3+)', pExtra, nExtra);

  const pInsp = (Array.isArray(p.inspectors) ? p.inspectors : [])
    .map((m: Record<string, unknown>) => String(m.fullName || ''))
    .filter(Boolean)
    .join(', ');
  const nInsp = (Array.isArray(n.inspectors) ? n.inspectors : [])
    .map((m: Record<string, unknown>) => String(m.fullName || ''))
    .filter(Boolean)
    .join(', ');
  pushDiff(out, 'ผู้ตรวจรับ / คณะกรรมการ', pInsp, nInsp);

  const pDocs = (p.docs ?? {}) as Record<string, Record<string, unknown> | string | undefined>;
  const nDocs = (n.docs ?? {}) as Record<string, Record<string, unknown> | string | undefined>;
  for (const [key, label] of Object.entries(PROC_DOC_LABELS)) {
    const pd = (pDocs[key] ?? {}) as Record<string, unknown>;
    const nd = (nDocs[key] ?? {}) as Record<string, unknown>;
    const pNum = key === 'doc8_winnerAnnouncement' ? pd.registryLogNo : pd.runningNo;
    const nNum = key === 'doc8_winnerAnnouncement' ? nd.registryLogNo : nd.runningNo;
    pushDiff(out, `${label} · เลขที่`, pNum, nNum);
    pushDiff(out, `${label} · วันที่`, pd.date, nd.date);
  }
  pushDiff(out, 'เลขโครงการ e-GP', pDocs.egpProjectNo, nDocs.egpProjectNo);
  pushDiff(out, 'เลขคุมสัญญา LAAS', pDocs.laasContractNo, nDocs.laasContractNo);
  pushDiff(out, 'เลขคุมตรวจรับ', pDocs.inspectionControlNo, nDocs.inspectionControlNo);

  const pt = (prevRec.tracker ?? {}) as Record<string, unknown>;
  const nt = (nextRec.tracker ?? {}) as Record<string, unknown>;
  pushDiff(out, 'สถานะงาน', pt.status, nt.status);
  pushDiff(out, 'บันทึกช่วยจำ', pt.note, nt.note);

  return out;
}

export function diffCoreDrafts(
  prevDraft: Record<string, unknown> | null,
  nextDraft: Record<string, unknown>,
): FieldChange[] {
  if (!prevDraft) {
    return [{field: 'สร้างร่างเอกสารใหม่', before: '—', after: clip(nextDraft.subject || 'หนังสือราชการ')}];
  }
  const out: FieldChange[] = [];
  pushDiff(out, 'เรื่อง', prevDraft.subject, nextDraft.subject);
  pushDiff(out, 'เลขที่หนังสือ', prevDraft.number, nextDraft.number);
  pushDiff(out, 'วันที่', prevDraft.date, nextDraft.date);
  pushDiff(out, 'เรียน', prevDraft.recipient, nextDraft.recipient);
  pushDiff(out, 'ผู้ลงนาม', prevDraft.signer, nextDraft.signer);
  pushDiff(out, 'ตำแหน่งผู้ลงนาม', prevDraft.position, nextDraft.position);
  pushDiff(out, 'สถานะเอกสาร', prevDraft.status, nextDraft.status);

  const pBody = String(prevDraft.body ?? '');
  const nBody = String(nextDraft.body ?? '');
  if (pBody !== nBody) {
    const delta = nBody.length - pBody.length;
    const sign = delta >= 0 ? `+${delta}` : `${delta}`;
    out.push({
      field: 'เนื้อหาหนังสือ',
      before: `${pBody.length} ตัวอักษร`,
      after: `${nBody.length} ตัวอักษร (${sign})`,
    });
  }
  return out;
}

export function diffCaseFolders(
  prevFolder: Record<string, unknown> | null,
  nextFolder: Record<string, unknown>,
): FieldChange[] {
  if (!prevFolder) {
    return [{field: 'สร้างแฟ้มงานใหม่', before: '—', after: clip(nextFolder.title || 'แฟ้มงาน')}];
  }
  const out: FieldChange[] = [];
  pushDiff(out, 'ชื่อแฟ้มงาน', prevFolder.title, nextFolder.title);
  pushDiff(out, 'ปีงบประมาณ', prevFolder.fiscalYearBE, nextFolder.fiscalYearBE);
  pushDiff(out, 'สถานะแฟ้ม', prevFolder.status, nextFolder.status);
  const pItems = Array.isArray(prevFolder.items) ? prevFolder.items.length : 0;
  const nItems = Array.isArray(nextFolder.items) ? nextFolder.items.length : 0;
  if (pItems !== nItems) {
    out.push({field: 'จำนวนเอกสารในแฟ้ม', before: `${pItems} รายการ`, after: `${nItems} รายการ`});
  }
  return out;
}
