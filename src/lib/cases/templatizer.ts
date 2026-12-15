import type {Draft, SavedDraft} from '../document';
import type {CaseFolder, CaseVariable, CaseVariableKind} from './types';

export interface TemplatizeRule {
  id: string;
  kind: 'var' | 'ref';
  findText: string;
  replaceToken: string;
  varKey?: string;
  varLabel?: string;
  varKind?: CaseVariableKind;
  refItemId?: string;
  refDocTitle?: string;
  enabled: boolean;
}

export interface TemplatizeCandidate extends TemplatizeRule {
  matchCount: number;
  matchedDocCount: number;
  matchedDocLabels: string[];
  reason: string;
}

const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙';
const THAI_MONTHS =
  'มกราคม|กุมภาพันธ์|มีนาคม|เมษายน|พฤษภาคม|มิถุนายน|กรกฎาคม|สิงหาคม|กันยายน|ตุลาคม|พฤศจิกายน|ธันวาคม';

function toArabic(s: string): string {
  return s.replace(/[๐-๙]/g, ch => String(THAI_DIGITS.indexOf(ch)));
}

function toThai(s: string): string {
  return s.replace(/[0-9]/g, ch => THAI_DIGITS[Number(ch)] ?? ch);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Builds a regex that matches `findText` with either Arabic or Thai numerals interchangeably.
 */
function buildDigitFlexibleRegex(findText: string): RegExp {
  const arabic = toArabic(findText.trim());
  let pattern = '';
  for (const ch of arabic) {
    if (ch >= '0' && ch <= '9') {
      pattern += `[${ch}${THAI_DIGITS[Number(ch)]}]`;
    } else if (/\s/.test(ch)) {
      pattern += '\\s+';
    } else {
      pattern += escapeRegExp(ch);
    }
  }
  return new RegExp(pattern, 'g');
}

function extractDraftTextStrings(draft: Draft | SavedDraft): string[] {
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
  ].filter((s): s is string => typeof s === 'string' && s.length > 0);
}

export function countRuleMatchesInFolder(
  folder: CaseFolder,
  draftsById: ReadonlyMap<string, SavedDraft | Draft>,
  findText: string,
  excludeItemId?: string,
): {matchCount: number; matchedDocCount: number; matchedDocLabels: string[]} {
  const trimmed = findText.trim();
  if (trimmed.length < 2) return {matchCount: 0, matchedDocCount: 0, matchedDocLabels: []};
  const re = buildDigitFlexibleRegex(trimmed);
  let matchCount = 0;
  const matchedDocLabels: string[] = [];

  for (const item of folder.items) {
    if (item.kind !== 'CORE_DOCUMENT') continue;
    if (excludeItemId && item.id === excludeItemId) continue;
    const draft = draftsById.get(item.documentId);
    if (!draft) continue;
    let docHits = 0;
    for (const chunk of extractDraftTextStrings(draft)) {
      const m = chunk.match(re);
      if (m) docHits += m.length;
    }
    if (docHits > 0) {
      matchCount += docHits;
      matchedDocLabels.push(draft.subject?.trim() || item.id);
    }
  }

  return {matchCount, matchedDocCount: matchedDocLabels.length, matchedDocLabels};
}

/**
 * Generates a valid `CaseVariable.key` (`^[A-Za-z_][A-Za-z0-9_]*$`) avoiding collisions.
 */
export function makeUniqueVarKey(base: string, usedKeys: Set<string>): string {
  const clean = base.replace(/[^A-Za-z0-9_]/g, '').replace(/^[0-9]+/, '') || 'customField';
  let key = clean;
  let i = 2;
  while (usedKeys.has(key)) {
    key = `${clean}${i++}`;
  }
  usedKeys.add(key);
  return key;
}

/**
 * Scans all Core drafts in a CaseFolder and suggests variable & cross-document reference
 * replacements so the user can turn any real completed folder into a reusable Blueprint
 * in one click without ever typing `{{var.xxx}}` by hand.
 */
export function detectTemplatizeCandidates(
  folder: CaseFolder,
  draftsById: ReadonlyMap<string, SavedDraft | Draft>,
): TemplatizeCandidate[] {
  const candidates: TemplatizeCandidate[] = [];
  const seenFindKeys = new Set<string>();
  const usedVarKeys = new Set<string>(folder.variables.map(v => v.key));

  const pushCandidate = (
    item: Omit<TemplatizeCandidate, 'id' | 'matchCount' | 'matchedDocCount' | 'matchedDocLabels'>,
    excludeItemId?: string,
  ) => {
    const normFind = toArabic(item.findText.trim()).replace(/\s+/g, ' ');
    if (normFind.length < 2 || seenFindKeys.has(normFind)) return;
    const stats = countRuleMatchesInFolder(folder, draftsById, item.findText, excludeItemId);
    if (stats.matchCount === 0) return;
    seenFindKeys.add(normFind);
    candidates.push({
      ...item,
      id: `cand-${candidates.length + 1}`,
      ...stats,
    });
  };

  // 1. Existing folder variables whose literal values still appear in drafts
  for (const v of folder.variables) {
    const val = v.value.trim();
    if (val.length < 2) continue;
    pushCandidate({
      kind: 'var',
      findText: val,
      replaceToken: `{{var.${v.key}}}`,
      varKey: v.key,
      varLabel: v.label,
      varKind: v.kind,
      enabled: true,
      reason: `ตรงกับตัวแปรเดิม “${v.label}”`,
    });
  }

  // 2. Folder title (if it looks like a real project/case title appearing in docs)
  const cleanTitle = folder.title.replace(/\s*\(แม่แบบ\)\s*$/, '').trim();
  if (cleanTitle.length >= 6) {
    const key = usedVarKeys.has('projectName') ? 'projectName' : makeUniqueVarKey('projectName', usedVarKeys);
    pushCandidate({
      kind: 'var',
      findText: cleanTitle,
      replaceToken: `{{var.${key}}}`,
      varKey: key,
      varLabel: 'ชื่อโครงการ / เรื่องหลัก',
      varKind: 'text',
      enabled: true,
      reason: 'ชื่อแฟ้ม / โครงการที่ปรากฏในเอกสาร',
    });
  }

  // 3. Cross-document book numbers: if Draft A has `number`, check if other drafts cite it
  for (const item of folder.items) {
    if (item.kind !== 'CORE_DOCUMENT') continue;
    const draft = draftsById.get(item.documentId);
    const num = draft?.number?.trim();
    if (!draft || !num || num.length < 3) continue;
    pushCandidate(
      {
        kind: 'ref',
        findText: num,
        replaceToken: `{{ref:${item.id}:short}}`,
        refItemId: item.id,
        refDocTitle: draft.subject?.trim() || item.id,
        enabled: true,
        reason: `อ้างอิงเลขที่ของ “${(draft.subject || item.id).slice(0, 40)}”`,
      },
      item.id,
    );
  }

  // Gather all draft text to detect recurring dates, money amounts, and project phrases
  const allTexts: string[] = [];
  for (const item of folder.items) {
    if (item.kind !== 'CORE_DOCUMENT') continue;
    const d = draftsById.get(item.documentId);
    if (d) allTexts.push(...extractDraftTextStrings(d));
  }
  const joined = allTexts.join('\n');

  // 4. Project name phrases (`โครงการ...`) if distinct from folder title
  const projectRe = /โครงการ[ก-๙A-Za-z0-9\s\-–()]{4,70}/g;
  const projCounts = new Map<string, number>();
  for (const m of joined.matchAll(projectRe)) {
    const phrase = m[0].trim().replace(/\s+(?:ประจำปี|พ\.ศ\.|เพื่อ|ตาม|และ|ใน|โดย|วันที่|งบประมาณ).*$/, '').trim();
    if (phrase.length >= 10) {
      projCounts.set(phrase, (projCounts.get(phrase) ?? 0) + 1);
    }
  }
  for (const [phrase] of [...projCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2)) {
    const key = makeUniqueVarKey('projectName', usedVarKeys);
    pushCandidate({
      kind: 'var',
      findText: phrase,
      replaceToken: `{{var.${key}}}`,
      varKey: key,
      varLabel: 'ชื่อโครงการ',
      varKind: 'text',
      enabled: true,
      reason: 'ชื่อโครงการที่ตรวจพบซ้ำในเอกสาร',
    });
  }

  // 5. Money amounts (e.g. 103,000.00 / ๑๐๓,๐๐๐.๐๐ / 450,000)
  const moneyRe = /(?:[0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]{2})?|[๐-๙]{1,3}(?:,[๐-๙]{3})+(?:\.[๐-๙]{2})?)/g;
  const moneyCounts = new Map<string, number>();
  for (const m of joined.matchAll(moneyRe)) {
    const arab = toArabic(m[0]);
    moneyCounts.set(arab, (moneyCounts.get(arab) ?? 0) + 1);
  }
  let moneyIdx = 0;
  for (const [amt] of [...moneyCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)) {
    moneyIdx++;
    const key = makeUniqueVarKey(moneyIdx === 1 ? 'budgetAmount' : 'amount', usedVarKeys);
    pushCandidate({
      kind: 'var',
      findText: amt,
      replaceToken: `{{var.${key}}}`,
      varKey: key,
      varLabel: moneyIdx === 1 ? 'วงเงิน / งบประมาณ (บาท)' : `จำนวนเงิน ${moneyIdx} (บาท)`,
      varKind: 'money',
      enabled: moneyIdx === 1,
      reason: 'ตัวเลขจำนวนเงินที่พบในเอกสาร',
    });
  }

  // 6. Thai full dates (e.g. 12 ธันวาคม 2569)
  const dateRe = new RegExp(`(?:[0-9๐-๙]{1,2})\\s+(?:${THAI_MONTHS})\\s+(?:25[0-9]{2}|๒๕[๐-๙]{2})`, 'g');
  const dateCounts = new Map<string, number>();
  for (const m of joined.matchAll(dateRe)) {
    const arab = toArabic(m[0]).replace(/\s+/g, ' ');
    dateCounts.set(arab, (dateCounts.get(arab) ?? 0) + 1);
  }
  let dateIdx = 0;
  for (const [dt] of [...dateCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)) {
    dateIdx++;
    const key = makeUniqueVarKey(dateIdx === 1 ? 'activityDate' : 'eventDate', usedVarKeys);
    pushCandidate({
      kind: 'var',
      findText: dt,
      replaceToken: `{{var.${key}}}`,
      varKey: key,
      varLabel: dateIdx === 1 ? 'วันที่ดำเนินการ' : `วันที่อ้างอิง ${dateIdx}`,
      varKind: 'text',
      enabled: dateIdx === 1,
      reason: 'วันที่ภาษาไทยที่ปรากฏในเอกสาร',
    });
  }

  // 7. Fiscal year BE matching folder.fiscalYearBE
  const fyStr = String(folder.fiscalYearBE);
  if (fyStr.length === 4) {
    const key = makeUniqueVarKey('fiscalYear', usedVarKeys);
    pushCandidate({
      kind: 'var',
      findText: fyStr,
      replaceToken: `{{var.${key}}}`,
      varKey: key,
      varLabel: 'ปีงบประมาณ (พ.ศ.)',
      varKind: 'text',
      enabled: false, // off by default so user chooses intentionally (avoids touching law years if same)
      reason: `ปีงบประมาณ พ.ศ. ${fyStr} / ${toThai(fyStr)}`,
    });
  }

  return candidates;
}

/**
 * Replaces every enabled `TemplatizeRule.findText` (both Arabic & Thai digit forms)
 * with its `replaceToken` (`{{var.key}}` or `{{ref:id:short}}`) across all text fields of a Draft.
 */
export function applyTemplatizeRulesToDraft<T extends Draft>(
  draft: T,
  rules: readonly TemplatizeRule[],
  currentItemId?: string,
): T {
  const active = rules
    .filter(r => r.enabled && r.findText.trim().length >= 2 && r.replaceToken.trim().length > 0)
    // Never let a document replace its own book number with a self-ref
    .filter(r => !(r.kind === 'ref' && currentItemId && r.refItemId === currentItemId))
    // Replace longer strings first so partial substrings never clobber longer matches
    .sort((a, b) => b.findText.trim().length - a.findText.trim().length);

  if (!active.length) return draft;

  const compiled = active.map(r => ({
    regex: buildDigitFlexibleRegex(r.findText),
    token: r.replaceToken.trim(),
  }));

  const replaceInString = (text: string): string => {
    if (!text) return text;
    let out = text;
    for (const {regex, token} of compiled) {
      out = out.replace(regex, token);
    }
    return out;
  };

  return {
    ...draft,
    subject: replaceInString(draft.subject),
    headerSubtitle: replaceInString(draft.headerSubtitle),
    reference: replaceInString(draft.reference),
    attachments: replaceInString(draft.attachments),
    body: replaceInString(draft.body),
    background: replaceInString(draft.background),
    facts: replaceInString(draft.facts),
    legalBasis: replaceInString(draft.legalBasis),
    consideration: replaceInString(draft.consideration),
    proposal: replaceInString(draft.proposal),
    closing: replaceInString(draft.closing),
    opinions: draft.opinions.map(o => ({...o, comment: replaceInString(o.comment)})),
    appendixPages: draft.appendixPages.map(p => ({...p, body: replaceInString(p.body)})),
  };
}

/**
 * Merges newly created variables from enabled `TemplatizeRule`s into the folder's variable list.
 */
export function mergeVariablesFromRules(
  existing: readonly CaseVariable[],
  rules: readonly TemplatizeRule[],
  clearValues: boolean,
): CaseVariable[] {
  const result: CaseVariable[] = existing.map(v => ({
    ...structuredClone(v),
    value: clearValues ? '' : v.value,
  }));
  const byKey = new Map(result.map(v => [v.key, v]));

  for (const r of rules) {
    if (!r.enabled || r.kind !== 'var' || !r.varKey) continue;
    const found = byKey.get(r.varKey);
    if (found) {
      if (!clearValues && !found.value.trim()) found.value = r.findText.trim();
      continue;
    }
    const created: CaseVariable = {
      key: r.varKey,
      label: r.varLabel?.trim() || r.varKey,
      value: clearValues ? '' : r.findText.trim(),
      kind: r.varKind ?? 'text',
    };
    result.push(created);
    byKey.set(created.key, created);
  }

  return result;
}
