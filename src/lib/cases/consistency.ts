import type {Draft, SavedDraft} from '../document';
import {template} from '../templates';
import {extractCrossRefTokens, resolveCaseText} from './resolver';
import type {CaseFolder} from './types';

export type ConsistencySeverity = 'ERROR' | 'WARNING' | 'INFO';

export type ConsistencyIssueCode =
  | 'UNRESOLVED_VAR'
  | 'UNRESOLVED_REF'
  | 'REF_TARGET_UNNUMBERED'
  | 'STALE_YEAR'
  | 'DATE_CHRONOLOGY'
  | 'AMOUNT_MISMATCH';

export interface ConsistencyIssue {
  id: string;
  code: ConsistencyIssueCode;
  severity: ConsistencySeverity;
  itemId?: string;
  documentId?: string;
  docTitle?: string;
  varKey?: string;
  snippet?: string;
  messageTh: string;
  suggestedFix: string;
}

export interface ConsistencyReport {
  score: number;
  checkedDocCount: number;
  errorCount: number;
  warningCount: number;
  infoCount: number;
  issues: ConsistencyIssue[];
}

const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙';

function toArabic(s: string): string {
  return s.replace(/[๐-๙]/g, ch => String(THAI_DIGITS.indexOf(ch)));
}

function parseMoneyNumber(raw: string): number | null {
  const cleaned = toArabic(raw).replace(/,/g, '').trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function extractDraftTextChunks(draft: Draft | SavedDraft): string[] {
  return [
    draft.subject,
    draft.headerSubtitle,
    draft.reference,
    draft.attachments,
    draft.body,
    draft.background,
    draft.facts,
    draft.legalBasis,
    draft.consideration,
    draft.proposal,
    draft.closing,
    ...draft.opinions.map(o => o.comment),
    ...draft.appendixPages.map(p => p.body),
  ].filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
}

const LAW_OR_PLAN_CONTEXT_RE =
  /(?:พ\.ร\.บ\.|พระราชบัญญัติ|พระราชกฤษฎีกา|ระเบียบ|กฎกระทรวง|ประกาศคณะกรรมการ|มติคณะรัฐมนตรี|หนังสือเวียน|หนังสือ[^\n]{0,20}ว\s*[0-9๐-๙]+|แผนพัฒนาท้องถิ่น|แผนยุทธศาสตร์)(?:[^\n0-9๐-๙]|ฉบับที่\s*[0-9๐-๙]+|\(ฉบับที่\s*[0-9๐-๙]+\)){0,45}$/;

/**
 * Deterministic, instant (< 5ms) offline consistency guard for a CaseFolder.
 * Detects unresolved variables/refs, unnumbered cited docs, stale leftover years
 * from older rounds, date chronology inversions, and mismatched money totals.
 */
export function auditCaseConsistency(
  folder: CaseFolder,
  draftsById: ReadonlyMap<string, SavedDraft | Draft>,
): ConsistencyReport {
  const issues: ConsistencyIssue[] = [];
  const push = (issue: Omit<ConsistencyIssue, 'id'>) => {
    issues.push({...issue, id: `cons-${issues.length + 1}`});
  };

  const stageOrder = new Map(folder.stages.map(s => [s.id, s.order]));
  const stageTitle = new Map(folder.stages.map(s => [s.id, s.title]));
  const itemById = new Map(folder.items.map(i => [i.id, i]));
  const itemByDocId = new Map<string, string>();
  for (const item of folder.items) {
    if (item.kind === 'CORE_DOCUMENT') {
      itemByDocId.set(item.documentId, item.id);
    }
  }

  const orderedCoreItems = folder.items
    .filter(i => i.kind === 'CORE_DOCUMENT')
    .sort((a, b) => {
      const sa = stageOrder.get(a.stageId) ?? 9999;
      const sb = stageOrder.get(b.stageId) ?? 9999;
      return sa !== sb ? sa - sb : a.order - b.order;
    });

  // Collect all valid numeric values from folder's MONEY variables
  const moneyVars = folder.variables
    .map(v => ({...v, numeric: v.kind === 'money' ? parseMoneyNumber(v.value) : null}))
    .filter((v): v is typeof v & {numeric: number} => v.numeric !== null && v.numeric >= 1000);
  const validMoneySet = new Set(moneyVars.map(v => Math.round(v.numeric * 100)));
  const primaryMoneyVar = moneyVars[0] ?? null;

  let checkedDocCount = 0;

  // Track latest valid ISO date per earlier stage for stage chronology check
  const stageMaxDate = new Map<number, {date: string; title: string; itemId: string}>();

  for (const item of orderedCoreItems) {
    const draft = draftsById.get(item.documentId);
    if (!draft) continue;
    checkedDocCount++;

    const docLabel = draft.subject?.trim() || template(draft.type).name;
    const rawChunks = extractDraftTextChunks(draft);
    const rawJoined = rawChunks.join('\n');

    // 1. Check unresolved {{var.xxx}} & {{ref:...}} via Core resolver
    const seenUnresolvedVars = new Set<string>();
    const seenUnresolvedRefs = new Set<string>();
    const seenUnnumberedRefs = new Set<string>();

    for (const chunk of rawChunks) {
      if (!chunk.includes('{{')) continue;
      const res = resolveCaseText(folder, chunk, draftsById);
      for (const vk of res.unresolvedVars) {
        if (seenUnresolvedVars.has(vk)) continue;
        seenUnresolvedVars.add(vk);
        const existingVar = folder.variables.find(v => v.key === vk);
        push({
          code: 'UNRESOLVED_VAR',
          severity: 'ERROR',
          itemId: item.id,
          documentId: item.documentId,
          docTitle: docLabel,
          varKey: vk,
          snippet: `{{var.${vk}}}`,
          messageTh: existingVar
            ? `ตัวแปร “${existingVar.label}” ยังไม่ได้กรอกค่า (ปรากฏใน “${docLabel}”)`
            : `ไม่พบตัวแปร {{var.${vk}}} ในแฟ้มงาน (ปรากฏใน “${docLabel}”)`,
          suggestedFix: existingVar
            ? `กรอกค่าตัวแปร “${existingVar.label}” ในแถบตัวแปรกลางของแฟ้ม`
            : `เพิ่มตัวแปรชื่อ ${vk} หรือแก้ไขข้อความในเอกสาร`,
        });
      }

      for (const rk of res.unresolvedRefs) {
        if (seenUnresolvedRefs.has(rk)) continue;
        seenUnresolvedRefs.add(rk);
        push({
          code: 'UNRESOLVED_REF',
          severity: 'ERROR',
          itemId: item.id,
          documentId: item.documentId,
          docTitle: docLabel,
          snippet: `{{ref:${rk}}}`,
          messageTh: `เอกสาร “${docLabel}” อ้างอิงถึงเอกสารที่ไม่มีอยู่ในแฟ้ม (${rk})`,
          suggestedFix: 'เปิดแก้ไขเอกสารแล้วเลือกอ้างอิงฉบับอื่นในแฟ้มใหม่',
        });
      }

      // Check every cross-ref token for (a) unnumbered/undated target and (b) date chronology inversion
      const tokens = extractCrossRefTokens(chunk);
      for (const tok of tokens) {
        let targetDraft = draftsById.get(tok.targetId);
        let targetItemId = itemByDocId.get(tok.targetId);
        let targetDocId = targetDraft ? tok.targetId : undefined;
        const targetItem = itemById.get(tok.targetId);
        if (!targetDraft && targetItem?.kind === 'CORE_DOCUMENT') {
          targetDraft = draftsById.get(targetItem.documentId);
          targetItemId = targetItem.id;
          targetDocId = targetItem.documentId;
        }
        if (!targetDraft) continue;

        const targetTitle = targetDraft.subject?.trim() || template(targetDraft.type).name;
        const needsNumber = targetDraft.type !== 'announcement' && !targetDraft.number.trim();
        const needsDate = tok.mode === 'full' && !/^\d{4}-\d{2}-\d{2}$/.test(targetDraft.date);

        if ((needsNumber || needsDate) && !seenUnnumberedRefs.has(tok.targetId)) {
          seenUnnumberedRefs.add(tok.targetId);
          const missingParts = [needsNumber ? 'เลขที่หนังสือ' : '', needsDate ? 'วันที่' : '']
            .filter(Boolean)
            .join('และ');
          push({
            code: 'REF_TARGET_UNNUMBERED',
            severity: 'WARNING',
            itemId: targetItemId ?? item.id,
            documentId: targetDocId ?? item.documentId,
            docTitle: targetTitle,
            snippet: tok.raw,
            messageTh: `“${docLabel}” อ้างถึง “${targetTitle}” แต่ฉบับต้นทางยังไม่มี${missingParts}`,
            suggestedFix: `เปิด “${targetTitle}” เพื่อระบุ${missingParts} แล้วทุกฉบับที่อ้างถึงจะอัปเดตอัตโนมัติ`,
          });
        }

        // Chronology check: referencing doc must not be dated BEFORE the cited doc
        if (
          /^\d{4}-\d{2}-\d{2}$/.test(draft.date) &&
          /^\d{4}-\d{2}-\d{2}$/.test(targetDraft.date) &&
          draft.date < targetDraft.date
        ) {
          push({
            code: 'DATE_CHRONOLOGY',
            severity: 'ERROR',
            itemId: item.id,
            documentId: item.documentId,
            docTitle: docLabel,
            snippet: `${draft.date} < ${targetDraft.date}`,
            messageTh: `วันที่ของ “${docLabel}” (${draft.date}) มาก่อนเอกสารที่อ้างถึง “${targetTitle}” (${targetDraft.date})`,
            suggestedFix: 'ตรวจสอบและปรับวันที่ของเอกสารทั้ง 2 ฉบับให้เรียงลำดับถูกต้อง',
          });
        }
      }
    }

    // 2. Check stale Thai BE years left over from older rounds (using resolved text)
    const resolvedJoined = rawJoined.includes('{{')
      ? resolveCaseText(folder, rawJoined, draftsById).text
      : rawJoined;
    const minValidYear = folder.fiscalYearBE - 1; // Oct–Dec of previous calendar BE year is valid in fiscal year
    const maxValidYear = folder.fiscalYearBE + 1;
    const yearRe = /(?<![0-9๐-๙])(?:25[6-9][0-9]|๒๕[๖-๙][๐-๙])(?![0-9๐-๙])/g;
    const flaggedYearsForDoc = new Set<number>();

    for (const m of resolvedJoined.matchAll(yearRe)) {
      const idx = m.index ?? 0;
      const yearNum = Number(toArabic(m[0]));
      if (yearNum >= minValidYear && yearNum <= maxValidYear) continue;
      if (flaggedYearsForDoc.has(yearNum)) continue;

      // Ignore multi-year ranges like 2566-2570 or 2566–2570
      const after = resolvedJoined.slice(idx + m[0].length, idx + m[0].length + 10);
      const before = resolvedJoined.slice(Math.max(0, idx - 50), idx);
      if (/^\s*[-–—]\s*(?:25|๒๕)[0-9๐-๙]{2}/.test(after)) continue;
      if (/(?:25|๒๕)[0-9๐-๙]{2}\s*[-–—]\s*$/.test(before)) continue;
      // Ignore legal / regulatory citations (พ.ร.บ. 2560, ระเบียบ 2560, แผนพัฒนาท้องถิ่น 2566-2570)
      if (LAW_OR_PLAN_CONTEXT_RE.test(before)) continue;

      flaggedYearsForDoc.add(yearNum);
      const excerpt = resolvedJoined
        .slice(Math.max(0, idx - 18), Math.min(resolvedJoined.length, idx + 22))
        .replace(/\s+/g, ' ')
        .trim();
      push({
        code: 'STALE_YEAR',
        severity: 'WARNING',
        itemId: item.id,
        documentId: item.documentId,
        docTitle: docLabel,
        snippet: `…${excerpt}…`,
        messageTh: `พบปี พ.ศ. ${yearNum} ใน “${docLabel}” ซึ่งไม่ตรงกับปีงบประมาณของแฟ้ม (${folder.fiscalYearBE})`,
        suggestedFix: 'ตรวจสอบว่าเป็นปี พ.ศ. ตกค้างจากรอบเก่าหรือไม่ หากใช่ให้แก้ไขให้เป็นปีงบปัจจุบัน',
      });
    }

    // 3. Stage-order date chronology check
    const curStageOrd = stageOrder.get(item.stageId) ?? 0;
    if (/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) {
      for (const [prevOrd, prevInfo] of stageMaxDate.entries()) {
        if (prevOrd < curStageOrd && draft.date < prevInfo.date) {
          push({
            code: 'DATE_CHRONOLOGY',
            severity: 'WARNING',
            itemId: item.id,
            documentId: item.documentId,
            docTitle: docLabel,
            snippet: `${draft.date} < ${prevInfo.date}`,
            messageTh: `“${docLabel}” (${stageTitle.get(item.stageId) ?? 'ขั้นตอนถัดไป'}) ลงวันที่ ${draft.date} ซึ่งมาก่อน “${prevInfo.title}” (${prevInfo.date})`,
            suggestedFix: 'ตรวจลำดับวันที่ระหว่างขั้นตอนให้สอดคล้องกับลำดับการเสนอเซ็นจริง',
          });
          break;
        }
      }
      const existingMax = stageMaxDate.get(curStageOrd);
      if (!existingMax || draft.date > existingMax.date) {
        stageMaxDate.set(curStageOrd, {date: draft.date, title: docLabel, itemId: item.id});
      }
    }

    // 4. Money / budget amount mismatch check (when folder has MONEY variables)
    if (primaryMoneyVar && validMoneySet.size > 0) {
      const amountContextRe =
        /(?:วงเงิน|เป็นเงิน|จำนวนเงิน|รวมเป็นเงิน|งบประมาณทั้งสิ้น)\s*(?:ทั้งสิ้น\s*)?([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]{2})?|[๐-๙]{1,3}(?:,[๐-๙]{3})+(?:\.[๐-๙]{2})?)/g;
      const flaggedAmounts = new Set<number>();
      for (const m of resolvedJoined.matchAll(amountContextRe)) {
        const parsed = parseMoneyNumber(m[1] ?? '');
        if (parsed === null || parsed < 1000) continue;
        const cents = Math.round(parsed * 100);
        if (validMoneySet.has(cents) || flaggedAmounts.has(cents)) continue;
        flaggedAmounts.add(cents);
        push({
          code: 'AMOUNT_MISMATCH',
          severity: 'WARNING',
          itemId: item.id,
          documentId: item.documentId,
          docTitle: docLabel,
          varKey: primaryMoneyVar.key,
          snippet: m[0].trim(),
          messageTh: `ยอดเงิน “${toArabic(m[1] ?? '')} บาท” ใน “${docLabel}” ไม่ตรงกับตัวแปรกลาง “${primaryMoneyVar.label}” (${primaryMoneyVar.value} บาท)`,
          suggestedFix: `ตรวจสอบยอดเงินหรือเปลี่ยนมาใช้ {{var.${primaryMoneyVar.key}}} เพื่อให้ตรงกันทุกฉบับ`,
        });
      }
    }
  }

  const errorCount = issues.filter(i => i.severity === 'ERROR').length;
  const warningCount = issues.filter(i => i.severity === 'WARNING').length;
  const infoCount = issues.filter(i => i.severity === 'INFO').length;
  const score = Math.max(0, Math.min(100, 100 - errorCount * 15 - warningCount * 6 - infoCount * 2));

  return {
    score,
    checkedDocCount,
    errorCount,
    warningCount,
    infoCount,
    issues,
  };
}
