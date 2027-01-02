import {z} from 'zod';
import {toThaiBahtText} from './procurement/formatting';

export const PayeeTypeSchema = z.enum(['juristic', 'individual']);
export type PayeeType = z.infer<typeof PayeeTypeSchema>;

export const WithholdingTaxDocSchema = z.object({
  formCode: z.string().max(40).default('แบบ 4235'),
  payerName: z.string().max(300).default('สำนักงานเทศบาลตำบลฉลอง'),
  payerTaxId: z.string().max(30).default('0994000578032'),
  payerAddress: z.string().max(500).default('38 หมู่ที่ 4 ตำบลฉลอง อำเภอเมืองภูเก็ต จังหวัดภูเก็ต 83130'),
  voucherNo: z.string().max(120).default(''),
  voucherDate: z.string().max(20).default(''),
  contractNo: z.string().max(120).default(''),
  contractDate: z.string().max(20).default(''),
  incomeDescription: z.string().max(400).default(''),
  payeeType: PayeeTypeSchema.default('juristic'),
  payeeName: z.string().max(300).default(''),
  payeeCitizenId: z.string().max(30).default(''),
  payeeTaxId: z.string().max(30).default(''),
  payeeAddress: z.string().max(500).default(''),
  assigneeName: z.string().max(300).default(''),
  assigneeAddress: z.string().max(500).default(''),
  payDate: z.string().max(20).default(''),
  incomeAmount: z.number().min(0).default(0),
  penaltyAmount: z.number().min(0).default(0),
  taxRatePercent: z.number().min(0).max(100).default(1),
  autoCalculate: z.boolean().default(true),
  manualTaxAmount: z.number().min(0).default(0),
  signerName: z.string().max(200).default(''),
  signerPosition: z.string().max(300).default(''),
});

export type WithholdingTaxDoc = z.infer<typeof WithholdingTaxDocSchema>;

export function createDefaultWithholdingTaxDoc(): WithholdingTaxDoc {
  return WithholdingTaxDocSchema.parse({});
}

export interface WithholdingTaxCalculation {
  payeeType: PayeeType;
  incomeAmount: number;
  penaltyAmount: number;
  taxRatePercent: number;
  isExempt: boolean;
  exemptReason: string;
  taxAmount: number;
  netPayable: number;
  taxWords: string;
}

/**
 * Thai local government withholding tax rule (ป.รัษฎากร ม.69 ทวิ / ม.3 เตรส):
 * - นิติบุคคล (juristic): หักภาษี ณ ที่จ่าย 1% ทุกจำนวนเงิน (ไม่มีข้อยกเว้นขั้นต่ำ)
 * - บุคคลธรรมดา (individual): ยกเว้นเฉพาะยอดไม่เกิน 10,000 บาท; หากเกิน 10,000 บาท หัก 1%
 */
export function calculateWithholdingTax(doc: Pick<WithholdingTaxDoc, 'payeeType' | 'incomeAmount' | 'penaltyAmount' | 'taxRatePercent' | 'autoCalculate' | 'manualTaxAmount'>): WithholdingTaxCalculation {
  const income = Math.max(0, Number.isFinite(doc.incomeAmount) ? doc.incomeAmount : 0);
  const penalty = Math.max(0, Number.isFinite(doc.penaltyAmount) ? doc.penaltyAmount : 0);
  const rate = Math.max(0, Number.isFinite(doc.taxRatePercent) ? doc.taxRatePercent : 1);
  const isExempt = doc.payeeType === 'individual' && income <= 10000;
  const exemptReason = isExempt
    ? 'ยกเว้นการหักภาษี ณ ที่จ่าย (บุคคลธรรมดา ยอดไม่เกิน 10,000 บาท)'
    : '';

  const computed = isExempt ? 0 : Math.round(income * (rate / 100) * 100) / 100;
  const taxAmount = doc.autoCalculate
    ? computed
    : Math.max(0, Math.round((Number.isFinite(doc.manualTaxAmount) ? doc.manualTaxAmount : 0) * 100) / 100);
  const netPayable = Math.max(0, Math.round((income - taxAmount - penalty) * 100) / 100);
  const taxWords = taxAmount > 0 ? toThaiBahtText(taxAmount) : 'ศูนย์บาทถ้วน';

  return {
    payeeType: doc.payeeType,
    incomeAmount: income,
    penaltyAmount: penalty,
    taxRatePercent: rate,
    isExempt,
    exemptReason,
    taxAmount,
    netPayable,
    taxWords,
  };
}

/** Auto-detect whether a vendor is a juristic person (หจก./บริษัท/สหกรณ์/มูลนิธิ) or individual. */
export function detectPayeeType(shopName?: string, taxId?: string): PayeeType {
  const name = (shopName || '').trim();
  if (/(?:บริษัท|บจก\.?|ห้างหุ้นส่วน|หจก\.?|สหกรณ์|มูลนิธิ|สมาคม|จำกัด|มหาชน)/.test(name)) {
    return 'juristic';
  }
  const digits = (taxId || '').replace(/\D/g, '');
  if (digits.length === 13 && digits.startsWith('0')) {
    return 'juristic';
  }
  return 'individual';
}

/** Normalize any Thai/Arabic tax ID string into exactly 13 cells (digits or empty string). */
export function splitTaxIdDigits(raw?: string): string[] {
  const normalized = (raw || '')
    .replace(/[๐-๙]/g, d => String('๐๑๒๓๔๕๖๗๘๙'.indexOf(d)))
    .replace(/\D/g, '')
    .slice(0, 13);
  return Array.from({length: 13}, (_, i) => normalized[i] || '');
}
