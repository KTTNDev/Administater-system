import {z} from 'zod';
import {requireUser} from '@/lib/auth';
import {readDraft, writeDraft} from '@/lib/db';
import {documentSchema} from '@/lib/document';
import {sqliteCaseRepository} from '@/lib/cases/server-context';
import {CaseFolderSchema} from '@/lib/cases/schema';
import {sqliteRepository} from '@/lib/procurement/storage/sqlite';
import {StoredCaseSchema} from '@/lib/procurement/workspace/model';
import {PRIVATE_HEADERS} from '@/lib/procurement/exporters/api';
import {
  assertWorkNotLocked,
  diffCaseFolders,
  diffCoreDrafts,
  diffProcurementCases,
  getRevisionSnapshot,
  getWorkLock,
  listWorkLocks,
  listWorkRevisions,
  recordWorkRevision,
  setWorkLock,
  type WorkModule,
} from '@/lib/work-lock-history';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ModuleSchema = z.enum(['procurement', 'document', 'case_folder']);

export async function GET(request: Request) {
  try {
    await requireUser();
  } catch {
    return Response.json({error: 'กรุณาเข้าสู่ระบบใหม่'}, {status: 401, headers: PRIVATE_HEADERS});
  }

  try {
    const url = new URL(request.url);
    const mod = ModuleSchema.parse(url.searchParams.get('module'));
    if (url.searchParams.get('listLocks') === '1') {
      return Response.json({lockedIds: listWorkLocks(mod)}, {headers: PRIVATE_HEADERS});
    }
    const id = url.searchParams.get('id')?.trim();
    if (!id) {
      return Response.json({error: 'กรุณาระบุรหัสงาน (id)'}, {status: 400, headers: PRIVATE_HEADERS});
    }
    return Response.json(
      {
        lock: getWorkLock(mod, id),
        revisions: listWorkRevisions(mod, id),
      },
      {headers: PRIVATE_HEADERS},
    );
  } catch (e) {
    return Response.json(
      {error: e instanceof Error ? e.message : 'โหลดข้อมูลล็อคและประวัติไม่สำเร็จ'},
      {status: 400, headers: PRIVATE_HEADERS},
    );
  }
}

const PostSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('lock'),
    module: ModuleSchema,
    id: z.string().min(1).max(200),
    reason: z.string().max(300).optional(),
  }),
  z.object({
    action: z.literal('unlock'),
    module: ModuleSchema,
    id: z.string().min(1).max(200),
    reason: z.string().max(300).optional(),
  }),
  z.object({
    action: z.literal('restore'),
    module: ModuleSchema,
    id: z.string().min(1).max(200),
    revisionId: z.string().min(1).max(200),
  }),
]);

function readCurrentSnapshot(mod: WorkModule, id: string): {version: number; data: unknown} | null {
  if (mod === 'procurement') {
    const rec = sqliteRepository.getCase(id);
    return rec ? {version: rec.version, data: rec} : null;
  }
  if (mod === 'document') {
    try {
      const d = readDraft(id);
      return {version: d.version, data: d};
    } catch {
      return null;
    }
  }
  const state = sqliteCaseRepository.load().data;
  const folder = state.folders.find(f => f.id === id);
  return folder ? {version: state.folders.length, data: folder} : null;
}

export async function POST(request: Request) {
  let actor = 'ผู้ใช้งาน';
  try {
    await requireUser();
  } catch {
    return Response.json({error: 'กรุณาเข้าสู่ระบบใหม่'}, {status: 401, headers: PRIVATE_HEADERS});
  }

  try {
    const body = PostSchema.parse(await request.json());

    if (body.action === 'lock' || body.action === 'unlock') {
      const cur = readCurrentSnapshot(body.module, body.id);
      const lock = setWorkLock({
        module: body.module,
        entityId: body.id,
        locked: body.action === 'lock',
        actor,
        reason: body.reason,
        version: cur?.version ?? 0,
        snapshot: cur?.data,
      });
      return Response.json(
        {
          ok: true,
          lock,
          revisions: listWorkRevisions(body.module, body.id),
          message: body.action === 'lock' ? 'ล็อคงานเรียบร้อยแล้ว' : 'ปลดล็อคงานแล้ว',
        },
        {headers: PRIVATE_HEADERS},
      );
    }

    // Restore a previous revision snapshot
    assertWorkNotLocked(body.module, body.id);
    const snap = getRevisionSnapshot(body.module, body.id, body.revisionId);
    if (!snap) {
      return Response.json(
        {error: 'ไม่พบข้อมูลรุ่นที่ต้องการย้อนกลับ'},
        {status: 404, headers: PRIVATE_HEADERS},
      );
    }

    if (body.module === 'procurement') {
      const current = sqliteRepository.getCase(body.id);
      if (!current) {
        return Response.json({error: 'ไม่พบงานจัดซื้อจัดจ้างนี้'}, {status: 404, headers: PRIVATE_HEADERS});
      }
      const target = StoredCaseSchema.parse(snap.snapshot);
      const restoredInput = {
        ...target,
        version: current.version,
      };
      const changes = diffProcurementCases(
        current as unknown as Record<string, unknown>,
        restoredInput as unknown as Record<string, unknown>,
      );
      const saved = sqliteRepository.saveCase(restoredInput, {skipHistory: true});
      recordWorkRevision({
        module: 'procurement',
        entityId: body.id,
        version: saved.version,
        action: 'RESTORE',
        actor,
        note: `ย้อนกลับไปรุ่น v${snap.revision.version}`,
        changes,
        snapshot: saved,
      });
      return Response.json(
        {
          ok: true,
          restoredVersion: saved.version,
          lock: getWorkLock(body.module, body.id),
          revisions: listWorkRevisions(body.module, body.id),
          message: `ย้อนกลับข้อมูลไปรุ่น v${snap.revision.version} เรียบร้อยแล้ว`,
        },
        {headers: PRIVATE_HEADERS},
      );
    }

    if (body.module === 'document') {
      const current = readDraft(body.id);
      const target = documentSchema.parse(snap.snapshot);
      const changes = diffCoreDrafts(
        current as unknown as Record<string, unknown>,
        target as unknown as Record<string, unknown>,
      );
      const saved = writeDraft(target, body.id, current.version);
      recordWorkRevision({
        module: 'document',
        entityId: body.id,
        version: saved.version,
        action: 'RESTORE',
        actor,
        note: `ย้อนกลับไปรุ่น v${snap.revision.version}`,
        changes,
        snapshot: saved,
      });
      return Response.json(
        {
          ok: true,
          restoredVersion: saved.version,
          lock: getWorkLock(body.module, body.id),
          revisions: listWorkRevisions(body.module, body.id),
          message: `ย้อนกลับเอกสารไปรุ่น v${snap.revision.version} เรียบร้อยแล้ว`,
        },
        {headers: PRIVATE_HEADERS},
      );
    }

    // case_folder
    const record = sqliteCaseRepository.load();
    const idx = record.data.folders.findIndex(f => f.id === body.id);
    if (idx < 0) {
      return Response.json({error: 'ไม่พบแฟ้มงานนี้'}, {status: 404, headers: PRIVATE_HEADERS});
    }
    const prevFolder = record.data.folders[idx];
    const targetFolder = CaseFolderSchema.parse(snap.snapshot);
    const restoredFolder = {...targetFolder, updatedAt: new Date().toISOString()};
    const savedState = sqliteCaseRepository.upsertFolder(restoredFolder);
    const changes = diffCaseFolders(
      prevFolder as unknown as Record<string, unknown>,
      restoredFolder as unknown as Record<string, unknown>,
    );
    recordWorkRevision({
      module: 'case_folder',
      entityId: body.id,
      version: savedState.version,
      action: 'RESTORE',
      actor,
      note: `ย้อนกลับไปรุ่น v${snap.revision.version}`,
      changes,
      snapshot: restoredFolder,
    });
    return Response.json(
      {
        ok: true,
        restoredVersion: savedState.version,
        lock: getWorkLock(body.module, body.id),
        revisions: listWorkRevisions(body.module, body.id),
        message: `ย้อนกลับแฟ้มงานไปรุ่น v${snap.revision.version} เรียบร้อยแล้ว`,
      },
      {headers: PRIVATE_HEADERS},
    );
  } catch (e) {
    return Response.json(
      {error: e instanceof Error ? e.message : 'ดำเนินการไม่สำเร็จ'},
      {status: (e as {status?: number})?.status || 400, headers: PRIVATE_HEADERS},
    );
  }
}
