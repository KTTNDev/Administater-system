import {z} from 'zod';
import {requireUser} from '@/lib/auth';
import {sqliteRepository} from '@/lib/procurement/storage/sqlite';
import {TIMELINE, type TimelineKey, type StoredCase} from '@/lib/procurement/workspace/model';
import {formatDocumentNumbers, suggestNextNumber, type NumberTrack} from '@/lib/procurement/numbering';
import {formatThaiShortDate, WORK_STATUS_MAP} from '@/lib/procurement/workspace/tracker';
import {PRIVATE_HEADERS} from '@/lib/procurement/exporters/api';

export const runtime = 'nodejs';

export interface WidgetRoadmapItem {
  docId: string;
  key: TimelineKey;
  label: string;
  stage: number;
  track: NumberTrack;
  runningNo: string;
  formattedNo: string;
  date: string;
  dateDisplay: string;
  booked: boolean;
}

export interface WidgetCaseSummary {
  id: string;
  version: number;
  title: string;
  procurementType: 'BUY' | 'HIRE' | 'RENT';
  grandTotal: number;
  status: string;
  statusLabel: string;
  exportSignDate: string;
  exportSignDateDisplay: string;
  note: string;
  updatedAt: string;
  bookedCount: number;
  totalSlots: number;
  missingDocIds: string[];
  roadmap: WidgetRoadmapItem[];
}

export interface WidgetTrackLatest {
  track: NumberTrack;
  label: string;
  prefix: string;
  latestNo: string;
  nextNo: string;
  yearBE: number;
}

export interface WidgetDateGroup {
  date: string;
  dateDisplay: string;
  items: Array<{
    caseId: string;
    caseTitle: string;
    docId: string;
    label: string;
    formattedNo: string;
  }>;
}

function caseGrandTotal(sc: StoredCase): number {
  return sc.caseInput.items.reduce((sum, item) => {
    const line =
      item.pricingMode === 'LUMP_SUM'
        ? Number(item.lumpSumTotal ?? 0)
        : Number(item.quantity || 0) * Number(item.unitPrice || 0);
    return sum + (Number.isFinite(line) ? line : 0);
  }, 0);
}

function buildSummaryPayload() {
  const cases = sqliteRepository.listCases();
  const registry = sqliteRepository.getNumberingRegistry();
  const master = sqliteRepository.getMasterData();
  const codes = master.data.agency.codes;
  const nowYearBE = new Date().getFullYear() + 543;
  const nowFiscalBE = new Date().getMonth() >= 9 ? nowYearBE + 1 : nowYearBE;

  const trackDefs: Array<{track: NumberTrack; label: string; prefix: string; yearBE: number}> = [
    {track: 'INTERNAL_MEMO', label: 'บันทึกข้อความ', prefix: `${codes.internalMemoPrefix}/`, yearBE: nowYearBE},
    {track: 'MUNICIPAL_ORDER', label: 'คำสั่งเทศบาล', prefix: 'คำสั่ง ', yearBE: nowYearBE},
    {track: 'PURCHASE_ORDER', label: 'ใบสั่งซื้อ/จ้าง/เช่า', prefix: `${codes.poPrefix} `, yearBE: nowFiscalBE},
    {track: 'EXTERNAL_LETTER', label: 'หนังสือภายนอก', prefix: `${codes.externalLetterPrefix}/`, yearBE: nowYearBE},
    {track: 'ANNOUNCEMENT', label: 'ทะเบียนประกาศ', prefix: 'ประกาศ ', yearBE: nowYearBE},
  ];

  const caseTrackNums = new Map<NumberTrack, number[]>();
  for (const sc of cases) {
    const docs = sc.caseInput.docs;
    for (const [, key, , , rawTrack] of TIMELINE) {
      const entry = docs[key] as {runningNo?: string; registryLogNo?: string; docFormat?: 'MEMO' | 'ORDER'} | undefined;
      const track: NumberTrack = key === 'doc2_assignSpec' && entry?.docFormat === 'ORDER' ? 'MUNICIPAL_ORDER' : rawTrack;
      const rawNo = key === 'doc8_winnerAnnouncement' ? (entry?.registryLogNo ?? '') : (entry?.runningNo ?? '');
      const n = Number(String(rawNo).replace(/[^\d]/g, ''));
      if (Number.isFinite(n) && n > 0) {
        const arr = caseTrackNums.get(track) ?? [];
        arr.push(n);
        caseTrackNums.set(track, arr);
      }
    }
  }

  const latestNumbers: WidgetTrackLatest[] = trackDefs.map(def => {
    const regMatching = registry
      .filter(r => r.track === def.track)
      .map(r => Number(r.runningNo))
      .filter(n => Number.isFinite(n) && n > 0);
    const allNums = [...regMatching, ...(caseTrackNums.get(def.track) ?? [])];
    const maxNo = allNums.length ? Math.max(...allNums) : 0;
    const nextNo = maxNo > 0 ? String(maxNo + 1) : suggestNextNumber(registry, def.track, def.yearBE);
    return {
      track: def.track,
      label: def.label,
      prefix: def.prefix,
      latestNo: maxNo > 0 ? String(maxNo) : '-',
      nextNo,
      yearBE: def.yearBE,
    };
  });

  const dateMap = new Map<string, WidgetDateGroup['items']>();

  const summaries: WidgetCaseSummary[] = cases
    .map(sc => {
      const ci = sc.caseInput;
      const docs = ci.docs;
      const formatted = formatDocumentNumbers(docs as Parameters<typeof formatDocumentNumbers>[0], sc.agency);
      const isHire = ci.procurementType === 'HIRE';
      const isRent = ci.procurementType === 'RENT';
      const title =
        ci.projectTitleShort?.trim() ||
        ci.budgetLine.projectItemName?.trim() ||
        ci.budgetLine.categoryType?.trim() ||
        'งานจัดซื้อจัดจ้าง';

      const roadmap: WidgetRoadmapItem[] = TIMELINE.map(([docId, key, rawLabel, stage, rawTrack]) => {
        const entry = docs[key] as {runningNo?: string; registryLogNo?: string; date?: string; docFormat?: 'MEMO' | 'ORDER'} | undefined;
        const track: NumberTrack =
          key === 'doc2_assignSpec' && entry?.docFormat === 'ORDER' ? 'MUNICIPAL_ORDER' : rawTrack;
        const runningNo = key === 'doc8_winnerAnnouncement' ? (entry?.registryLogNo ?? '') : (entry?.runningNo ?? '');
        const date = entry?.date ?? '';
        const booked = Boolean(runningNo.trim());
        const formattedNo = booked
          ? key === 'doc8_winnerAnnouncement'
            ? `ทะเบียนประกาศ ${runningNo}`
            : (formatted[key as keyof typeof formatted] || runningNo)
          : '';
        let label: string = rawLabel;
        if (docId === '6.1') label = isHire ? 'รายงานขอจ้าง' : isRent ? 'รายงานขอเช่า' : 'รายงานขอซื้อ';
        if (docId === '10') label = isHire ? 'ใบสั่งจ้าง' : isRent ? 'ใบสั่งเช่า' : 'ใบสั่งซื้อ';
        if (docId === '2' && entry?.docFormat === 'ORDER') label = 'คำสั่งแต่งตั้งกำหนดคุณลักษณะ';

        if (date && booked) {
          const list = dateMap.get(date) ?? [];
          list.push({caseId: ci.id, caseTitle: title, docId, label, formattedNo});
          dateMap.set(date, list);
        }

        return {
          docId,
          key,
          label,
          stage,
          track,
          runningNo,
          formattedNo,
          date,
          dateDisplay: date ? formatThaiShortDate(date) : '',
          booked,
        };
      });

      const bookedCount = roadmap.filter(r => r.booked).length;
      const missingDocIds = roadmap.filter(r => !r.booked).map(r => r.docId);
      const status = sc.tracker?.status ?? 'PREPARING_APPROVAL';
      const statusInfo = WORK_STATUS_MAP[status] ?? WORK_STATUS_MAP.PREPARING_APPROVAL;
      const exportSignDate = sc.tracker?.exportSignDate ?? '';

      return {
        id: ci.id,
        version: sc.version,
        title,
        procurementType: ci.procurementType,
        grandTotal: caseGrandTotal(sc),
        status,
        statusLabel: statusInfo.shortLabel,
        exportSignDate,
        exportSignDateDisplay: exportSignDate ? formatThaiShortDate(exportSignDate) : '',
        note: sc.tracker?.note ?? '',
        updatedAt: sc.updatedAt,
        bookedCount,
        totalSlots: roadmap.length,
        missingDocIds,
        roadmap,
      };
    })
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

  const byDate: WidgetDateGroup[] = Array.from(dateMap.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 14)
    .map(([date, items]) => ({
      date,
      dateDisplay: formatThaiShortDate(date),
      items,
    }));

  const dueTasks = summaries
    .filter(c => c.status !== 'COMPLETED')
    .sort((a, b) => {
      if (a.exportSignDate && b.exportSignDate) return a.exportSignDate.localeCompare(b.exportSignDate);
      if (a.exportSignDate) return -1;
      if (b.exportSignDate) return 1;
      return b.missingDocIds.length - a.missingDocIds.length;
    })
    .slice(0, 12);

  return {
    generatedAt: new Date().toISOString(),
    latestNumbers,
    cases: summaries,
    dueTasks,
    byDate,
  };
}

export async function GET() {
  try {
    await requireUser();
  } catch {
    return Response.json({error: 'กรุณาเข้าสู่ระบบใหม่'}, {status: 401, headers: PRIVATE_HEADERS});
  }
  try {
    return Response.json(buildSummaryPayload(), {headers: PRIVATE_HEADERS});
  } catch (e) {
    console.error('[widget/summary GET]', e);
    return Response.json(
      {error: 'โหลดข้อมูล Widget ไม่สำเร็จ'},
      {status: 500, headers: PRIVATE_HEADERS},
    );
  }
}

const QuickBookSchema = z.object({
  caseId: z.string().min(1).max(200),
  key: z.string().min(1).max(80),
  runningNo: z.string().max(40).optional(),
  date: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).optional(),
  autoSuggest: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    await requireUser();
  } catch {
    return Response.json({error: 'กรุณาเข้าสู่ระบบใหม่'}, {status: 401, headers: PRIVATE_HEADERS});
  }
  try {
    const input = QuickBookSchema.parse(await request.json());
    const existing = sqliteRepository.listCases().find(c => c.caseInput.id === input.caseId);
    if (!existing) {
      return Response.json({error: 'ไม่พบงานจัดซื้อจัดจ้างนี้'}, {status: 404, headers: PRIVATE_HEADERS});
    }
    const timelineDef = TIMELINE.find(([, k]) => k === input.key);
    if (!timelineDef) {
      return Response.json({error: 'ไม่พบช่องเอกสารที่ระบุ'}, {status: 400, headers: PRIVATE_HEADERS});
    }

    const updated = structuredClone(existing);
    const docs = updated.caseInput.docs as unknown as Record<string, Record<string, unknown>>;
    const entry = (docs[input.key] ?? {}) as {
      runningNo?: string;
      registryLogNo?: string;
      date?: string;
      docFormat?: 'MEMO' | 'ORDER';
      yearBE?: number;
      fiscalYearBE?: number;
    };

    const rawTrack: NumberTrack =
      input.key === 'doc2_assignSpec' && entry.docFormat === 'ORDER'
        ? 'MUNICIPAL_ORDER'
        : timelineDef[4];

    const todayIso = new Date().toISOString().slice(0, 10);
    const nextDate = input.date !== undefined ? input.date : entry.date || todayIso;
    const yearBE = nextDate
      ? Number(nextDate.slice(0, 4)) + 543
      : new Date().getFullYear() + 543;
    const fiscalYearBE = nextDate
      ? Number(nextDate.slice(0, 4)) + 543 + (Number(nextDate.slice(5, 7)) >= 10 ? 1 : 0)
      : updated.caseInput.budgetLine.fiscalYearBE;
    const trackYearBE = rawTrack === 'PURCHASE_ORDER' ? fiscalYearBE : yearBE;

    const registry = sqliteRepository.getNumberingRegistry();
    let numStr = (input.runningNo ?? '')
      .replace(/[๐-๙]/g, d => String('๐๑๒๓๔๕๖๗๘๙'.indexOf(d)))
      .replace(/[^\d]/g, '');
    if (input.autoSuggest || (!numStr && input.runningNo === undefined)) {
      numStr = suggestNextNumber(registry, rawTrack, trackYearBE);
    }

    if (input.key === 'doc8_winnerAnnouncement') {
      entry.registryLogNo = numStr;
    } else {
      entry.runningNo = numStr;
    }
    entry.date = nextDate;
    if (rawTrack === 'MUNICIPAL_ORDER') entry.yearBE = yearBE;
    if (rawTrack === 'PURCHASE_ORDER') entry.fiscalYearBE = fiscalYearBE;

    docs[input.key] = entry;
    sqliteRepository.saveCase(updated);
    if (numStr) {
      sqliteRepository.advanceNumberingRegistry({
        track: rawTrack,
        yearBE: trackYearBE,
        runningNo: numStr,
      });
    }

    return Response.json(buildSummaryPayload(), {headers: PRIVATE_HEADERS});
  } catch (e) {
    console.error('[widget/summary POST]', e);
    return Response.json(
      {error: e instanceof Error ? e.message : 'จองเลขไม่สำเร็จ'},
      {status: 400, headers: PRIVATE_HEADERS},
    );
  }
}
