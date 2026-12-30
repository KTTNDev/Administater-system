import {z} from 'zod';
import {requireUser} from '@/lib/auth';
import {PRIVATE_HEADERS} from '@/lib/procurement/exporters/api';
import {
  getTwoPcSyncStatus,
  loadLocalDeviceConfig,
  pullFromCloudSync,
  pushToCloudSync,
  saveLocalDeviceConfig,
} from '@/lib/two-pc-sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireUser();
  } catch {
    return Response.json({error: 'กรุณาเข้าสู่ระบบใหม่'}, {status: 401, headers: PRIVATE_HEADERS});
  }
  try {
    return Response.json(getTwoPcSyncStatus(), {headers: PRIVATE_HEADERS});
  } catch (e) {
    return Response.json(
      {error: e instanceof Error ? e.message : 'ตรวจสอบสถานะซิงก์ข้ามเครื่องไม่สำเร็จ'},
      {status: 500, headers: PRIVATE_HEADERS},
    );
  }
}

const PostSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('saveConfig'),
    deviceLabel: z.string().trim().min(1).max(80),
    syncFolder: z.string().trim().max(500),
    autoPushOnExit: z.boolean(),
    keepHistory: z.coerce.number().int().min(2).max(30).default(10),
  }),
  z.object({
    action: z.literal('push'),
    force: z.boolean().optional(),
    reason: z.string().max(40).optional(),
  }),
  z.object({
    action: z.literal('pull'),
    historyFile: z.string().max(200).optional(),
  }),
]);

export async function POST(request: Request) {
  // Allow localhost Electron auto-exit push via internal header without browser session cookie
  const isInternalExit = request.headers.get('x-workworkwork-exit-sync') === '1';
  if (!isInternalExit) {
    try {
      await requireUser();
    } catch {
      return Response.json({error: 'กรุณาเข้าสู่ระบบใหม่'}, {status: 401, headers: PRIVATE_HEADERS});
    }
  }

  try {
    const body = PostSchema.parse(await request.json());

    if (body.action === 'saveConfig') {
      const current = loadLocalDeviceConfig();
      saveLocalDeviceConfig({
        ...current,
        deviceLabel: body.deviceLabel,
        syncFolder: body.syncFolder,
        autoPushOnExit: body.autoPushOnExit,
        keepHistory: body.keepHistory,
      });
      return Response.json(
        {
          ok: true,
          message: 'บันทึกการตั้งค่าซิงก์ข้ามเครื่องเรียบร้อยแล้ว',
          ...getTwoPcSyncStatus(),
        },
        {headers: PRIVATE_HEADERS},
      );
    }

    if (body.action === 'push') {
      const result = pushToCloudSync({force: body.force, reason: body.reason});
      return Response.json(
        {
          ok: true,
          skipped: Boolean(result.skipped),
          message: result.skipped
            ? 'ข้อมูลบน Cloud เป็นฉบับล่าสุดอยู่แล้ว'
            : `ส่งข้อมูลขึ้น Cloud เรียบร้อยแล้ว (${result.manifest.stats.documents} เอกสาร · ${result.manifest.stats.procurementCases} งานจัดซื้อ)`,
          ...result.status,
        },
        {headers: PRIVATE_HEADERS},
      );
    }

    const result = pullFromCloudSync({historyFile: body.historyFile});
    return Response.json(
      {
        ok: true,
        safetyBackupPath: result.safetyBackupPath,
        message: 'ดึงข้อมูลล่าสุดจาก Cloud เรียบร้อยแล้ว (สำรองข้อมูลเดิมเก็บไว้ให้แล้ว)',
        ...result.status,
      },
      {headers: PRIVATE_HEADERS},
    );
  } catch (e) {
    return Response.json(
      {error: e instanceof Error ? e.message : 'ดำเนินการซิงก์ข้ามเครื่องไม่สำเร็จ'},
      {status: 400, headers: PRIVATE_HEADERS},
    );
  }
}
