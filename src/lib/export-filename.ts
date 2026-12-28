import type {Draft} from './document';

const THAI_MONTHS_SHORT = [
  'มค',
  'กพ',
  'มีค',
  'เมย',
  'พค',
  'มิย',
  'กค',
  'สค',
  'กย',
  'ตค',
  'พย',
  'ธค',
] as const;

const DOC_TYPE_SHORT: Record<string, string> = {
  internal: 'บันทึก',
  memorandum: 'บันทึก',
  external: 'ภายนอก',
  stamped: 'ประทับตรา',
  order: 'คำสั่ง',
  regulation: 'ระเบียบ',
  rule: 'ข้อบังคับ',
  announcement: 'ประกาศ',
  statement: 'แถลงการณ์',
  news: 'ข่าว',
  certificate: 'รับรอง',
  minutes: 'รายงานประชุม',
  tor: 'TOR',
  plan: 'แผนพัฒนา',
  blank: 'เอกสาร',
  other: 'เอกสาร',
};

const PROCUREMENT_WORK_SHORT: Record<'BUY' | 'HIRE' | 'RENT', string> = {
  BUY: 'จัดซื้อ',
  HIRE: 'จัดจ้าง',
  RENT: 'เช่า',
};

/** Strip illegal Windows filename characters and normalize whitespace. */
export function sanitizeFilePart(value: string, maxLen = 36): string {
  let clean = String(value || '')
    .normalize('NFC')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '-')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[-_.\s]+|[-_.\s]+$/g, '')
    .trim();

  if (clean.length > maxLen) {
    if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
      const seg = new Intl.Segmenter('th', {granularity: 'word'});
      let out = '';
      for (const {segment} of seg.segment(clean)) {
        if (out.length + segment.length > maxLen) break;
        out += segment;
      }
      clean = (out.length >= Math.floor(maxLen * 0.45) ? out : clean.slice(0, maxLen))
        .replace(/[-_.\s]+$/g, '')
        .trim();
    } else {
      const sliced = clean.slice(0, maxLen);
      const lastSpace = sliced.lastIndexOf(' ');
      clean = (lastSpace >= Math.floor(maxLen * 0.6) ? sliced.slice(0, lastSpace) : sliced)
        .replace(/[-_.\s]+$/g, '')
        .trim();
    }
  }

  if (/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(clean)) {
    clean = '_' + clean;
  }
  return clean;
}

/** Format an ISO date (YYYY-MM-DD) or Thai date string into compact `18ธค69`. */
export function formatCompactDateTag(dateInput?: string | null): string {
  if (!dateInput) return '';
  const raw = String(dateInput)
    .trim()
    .replace(/[๐-๙]/g, ch => String('๐๑๒๓๔๕๖๗๘๙'.indexOf(ch)));
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    const yearAD = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const yearBE = yearAD > 2400 ? yearAD : yearAD + 543;
      const yy = String(yearBE).slice(-2);
      return `${String(day).padStart(2, '0')}${THAI_MONTHS_SHORT[month - 1]}${yy}`;
    }
  }
  // Handle Thai formatted date like "18 ธันวาคม 2569" or "18 ธ.ค. 2569"
  const thaiMonthMap: Array<[RegExp, number]> = [
    [/มกราคม|ม\.?ค\.?/, 1],
    [/กุมภาพันธ์|ก\.?พ\.?/, 2],
    [/มีนาคม|มี\.?ค\.?/, 3],
    [/เมษายน|เม\.?ย\.?/, 4],
    [/พฤษภาคม|พ\.?ค\.?/, 5],
    [/มิถุนายน|มิ\.?ย\.?/, 6],
    [/กรกฎาคม|ก\.?ค\.?/, 7],
    [/สิงหาคม|ส\.?ค\.?/, 8],
    [/กันยายน|ก\.?ย\.?/, 9],
    [/ตุลาคม|ต\.?ค\.?/, 10],
    [/พฤศจิกายน|พ\.?ย\.?/, 11],
    [/ธันวาคม|ธ\.?ค\.?/, 12],
  ];
  const dayMatch = raw.match(/^(\d{1,2})\s+/);
  const yearMatch = raw.match(/(25\d{2}|26\d{2})/);
  if (dayMatch && yearMatch) {
    const foundMonth = thaiMonthMap.find(([re]) => re.test(raw))?.[1];
    if (foundMonth) {
      return `${dayMatch[1].padStart(2, '0')}${THAI_MONTHS_SHORT[foundMonth - 1]}${yearMatch[1].slice(-2)}`;
    }
  }
  return '';
}

/** Format fiscal year BE (e.g. 2570) as compact `งบ70`. */
export function formatFiscalYearTag(fiscalYearBE?: number | string | null): string {
  if (fiscalYearBE === undefined || fiscalYearBE === null || fiscalYearBE === '') return '';
  const digits = String(fiscalYearBE)
    .replace(/[๐-๙]/g, ch => String('๐๑๒๓๔๕๖๗๘๙'.indexOf(ch)))
    .replace(/\D/g, '');
  if (!digits) return '';
  const yy = digits.length >= 4 ? digits.slice(-2) : digits;
  return `งบ${yy}`;
}

/** Infer fiscal year BE from an ISO date (Oct–Dec belongs to next fiscal year). */
export function inferFiscalYearBEFromDate(dateInput?: string | null): number | undefined {
  if (!dateInput) return undefined;
  const m = String(dateInput).trim().match(/^(\d{4})-(\d{1,2})-/);
  if (!m) return undefined;
  const yearAD = Number(m[1]);
  const month = Number(m[2]);
  if (!Number.isFinite(yearAD) || !Number.isFinite(month)) return undefined;
  const yearBE = yearAD > 2400 ? yearAD : yearAD + 543;
  return month >= 10 ? yearBE + 1 : yearBE;
}

/** Short Thai document type label for any Core Draft. */
export function shortDraftDocType(draft: Pick<Draft, 'type' | 'layout' | 'subject'>): string {
  const layout = String(draft.layout || '');
  if (layout === 'asset-register-landscape') return 'ทะเบียนครุภัณฑ์';
  if (layout === 'spending-plan-quarterly') return 'แผนใช้เงิน';
  if (layout === 'budget-reference') return 'อ้างอิงงบ';
  if (layout === 'procurement-tor') return 'TOR';
  if (layout === 'procurement-po') {
    if (draft.subject?.includes('เช่า')) return 'ใบสั่งเช่า';
    if (draft.subject?.includes('จ้าง')) return 'ใบสั่งจ้าง';
    return 'ใบสั่งซื้อ';
  }
  if (layout === 'procurement-inspection') return 'ใบตรวจรับ';
  if (layout === 'procurement-photos') return 'รูปตรวจรับ';
  if (draft.subject?.includes('ผ.03')) return 'ผ.03';
  if (draft.subject?.includes('ผ.02')) return 'ผ.02';
  return DOC_TYPE_SHORT[draft.type] || 'เอกสาร';
}

/** Short procurement doc label by docId + procurementType. */
export function shortProcurementDocLabel(
  docId: string,
  procurementType: 'BUY' | 'HIRE' | 'RENT',
  doc2Format?: 'MEMO' | 'ORDER',
): {code: string; label: string} {
  const verb = procurementType === 'HIRE' ? 'จ้าง' : procurementType === 'RENT' ? 'เช่า' : 'ซื้อ';
  const map: Record<string, {code: string; label: string}> = {
    '1': {code: '01', label: 'บันทึกขออนุมัติ'},
    '2': {code: '02', label: doc2Format === 'ORDER' ? 'คำสั่งสเปก' : 'บันทึกสเปก'},
    '3': {code: '03', label: 'รายงานสเปก'},
    '4.1': {code: '04-1', label: 'TOR'},
    '6.1': {code: '06-1', label: `รายงานขอ${verb}`},
    '6.2': {code: '06-2', label: 'คำสั่งตรวจรับ'},
    '7': {code: '07', label: 'รายงานผล'},
    '8': {code: '08', label: 'ประกาศผู้ชนะ'},
    '9': {code: '09', label: 'แจ้งลงนาม'},
    '10': {code: '10', label: `ใบสั่ง${verb}`},
    '11.1': {code: '11-1', label: 'รายงานตรวจรับ'},
    '11.2': {code: '11-2', label: 'ใบตรวจรับ'},
    '11.3': {code: '11-3', label: 'รูปตรวจรับ'},
    '12': {code: '12', label: `รายงานผลจัด${verb}`},
    '13': {code: '13', label: 'ขออนุมัติเบิก'},
  };
  const found = map[docId];
  if (found) return found;
  return {code: docId.replace('.', '-').padStart(2, '0'), label: 'เอกสาร'};
}

/** Clean up redundant prefixes in a subject so the short title stays punchy. */
function shortenSubject(rawTitle: string, maxLen = 30): string {
  const trimmed = String(rawTitle || '')
    .replace(/^(?:เรื่อง\s*|บันทึกข้อความ\s*|ขออนุมัติจัดซื้อจัดจ้าง\s*|ขออนุมัติจัดซื้อ\s*|ขออนุมัติจัดจ้าง\s*|ขออนุมัติเช่า\s*|รายงานขอซื้อ\s*|รายงานขอจ้าง\s*|รายงานขอเช่า\s*|ใบสั่งซื้อ\s*|ใบสั่งจ้าง\s*|ใบสั่งเช่า\s*|ใบตรวจรับ(?:การซื้อ|การจ้าง|การเช่า|พัสดุ)?\s*)/, '')
    .trim();
  return sanitizeFilePart(trimmed || rawTitle, maxLen);
}

export interface UnifiedFilenameOptions {
  /** Optional leading order/doc code, e.g. "01", "06-1" */
  seqCode?: string;
  /** Short document type label, e.g. "บันทึก", "คำสั่ง", "TOR", "ผ.02" */
  docType: string;
  /** Short work/module label, e.g. "จัดซื้อ", "จัดจ้าง", "เช่า", "สารบรรณ", "แผนพัฒนา", "แผนใช้เงิน", "แฟ้มงาน" */
  workType?: string;
  /** Short subject / case title */
  shortTitle?: string;
  /** Fiscal year BE (e.g. 2570 -> งบ70) */
  fiscalYearBE?: number | string;
  /** ISO or Thai date (e.g. 2026-12-18 -> 18ธค69) */
  date?: string;
  /** Optional extra suffix (e.g. "ใบเซ็นชื่อ", "Q1", shortId) */
  extraTag?: string;
  /** File extension without leading dot (e.g. "docx", "pdf", "zip") */
  ext?: string;
  /** Max length of shortTitle segment */
  titleMaxLen?: number;
}

/**
 * Unified filename pattern across all exports and folder syncs:
 * `[seqCode]_[docType]_[workType]_[shortTitle]_[extraTag]_[งบYY]_[ddมคYY].[ext]`
 * - Always keeps docType + workType at the front for instant scanning
 * - Always keeps fiscalYear + date consistently at the trailing end
 * - Caps total filename length cleanly so Windows paths stay short and tidy
 */
export function buildUnifiedFilename(opts: UnifiedFilenameOptions): string {
  const parts: string[] = [];
  if (opts.seqCode) parts.push(sanitizeFilePart(opts.seqCode, 10));

  const docType = sanitizeFilePart(opts.docType, 20) || 'เอกสาร';
  parts.push(docType);

  if (opts.workType) {
    const workType = sanitizeFilePart(opts.workType, 16);
    if (workType && !docType.includes(workType)) {
      parts.push(workType);
    }
  }

  if (opts.shortTitle) {
    const title = shortenSubject(opts.shortTitle, opts.titleMaxLen ?? 30);
    if (title) parts.push(title);
  }

  if (opts.extraTag) {
    const extra = sanitizeFilePart(opts.extraTag, 16);
    if (extra) parts.push(extra);
  }

  const fyTag = formatFiscalYearTag(opts.fiscalYearBE);
  if (fyTag) parts.push(fyTag);

  const dateTag = formatCompactDateTag(opts.date);
  if (dateTag) parts.push(dateTag);

  const stem = parts.filter(Boolean).join('_').slice(0, 88).replace(/[-_.\s]+$/g, '') || 'เอกสาร';
  return opts.ext ? `${stem}.${opts.ext.replace(/^\./, '')}` : stem;
}

/** Convenience builder for Core standalone / direct document exports. */
export function buildDraftExportFilename(
  draft: Pick<Draft, 'type' | 'layout' | 'subject' | 'date'>,
  ext: 'docx' | 'pdf',
  opts?: {
    seqCode?: string;
    workType?: string;
    fiscalYearBE?: number;
    extraTag?: string;
    titleMaxLen?: number;
  },
): string {
  const fiscalYearBE = opts?.fiscalYearBE ?? inferFiscalYearBEFromDate(draft.date);
  return buildUnifiedFilename({
    seqCode: opts?.seqCode,
    docType: shortDraftDocType(draft),
    workType: opts?.workType ?? 'สารบรรณ',
    shortTitle: draft.subject || 'หนังสือราชการ',
    extraTag: opts?.extraTag,
    fiscalYearBE,
    date: draft.date,
    ext,
    titleMaxLen: opts?.titleMaxLen ?? 30,
  });
}

/** Convenience builder for Procurement document exports & mirror files. */
export function buildProcurementExportFilename(params: {
  docId?: string;
  bundleKind?: 'PDF_BINDER' | 'WORD_ZIP';
  procurementType: 'BUY' | 'HIRE' | 'RENT';
  doc2Format?: 'MEMO' | 'ORDER';
  shortTitle?: string;
  fiscalYearBE?: number;
  date?: string;
  ext: 'docx' | 'pdf' | 'zip';
}): string {
  const workType = PROCUREMENT_WORK_SHORT[params.procurementType] || 'จัดซื้อ';
  if (params.bundleKind === 'PDF_BINDER') {
    return buildUnifiedFilename({
      docType: 'แฟ้มรวม',
      workType,
      shortTitle: params.shortTitle || 'จัดซื้อจัดจ้าง',
      fiscalYearBE: params.fiscalYearBE,
      date: params.date,
      ext: params.ext,
      titleMaxLen: 32,
    });
  }
  if (params.bundleKind === 'WORD_ZIP') {
    return buildUnifiedFilename({
      docType: 'ชุดWord',
      workType,
      shortTitle: params.shortTitle || 'จัดซื้อจัดจ้าง',
      fiscalYearBE: params.fiscalYearBE,
      date: params.date,
      ext: params.ext,
      titleMaxLen: 32,
    });
  }
  const {code, label} = shortProcurementDocLabel(params.docId || '00', params.procurementType, params.doc2Format);
  return buildUnifiedFilename({
    seqCode: code,
    docType: label,
    workType,
    shortTitle: params.shortTitle,
    fiscalYearBE: params.fiscalYearBE,
    date: params.date,
    ext: params.ext,
    titleMaxLen: 26,
  });
}
