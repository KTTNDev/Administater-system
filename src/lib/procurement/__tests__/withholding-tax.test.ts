import {describe, expect, it} from 'vitest';
import {
  calculateWithholdingTax,
  createDefaultWithholdingTaxDoc,
  detectPayeeType,
  splitTaxIdDigits,
} from '../../withholding-tax';

describe('Withholding Tax (แบบ 4235) calculation & rules', () => {
  it('withholds 1% for juristic persons at any amount (even <= 10,000 THB)', () => {
    const res = calculateWithholdingTax({
      ...createDefaultWithholdingTaxDoc(),
      payeeType: 'juristic',
      incomeAmount: 5000,
    });
    expect(res.isExempt).toBe(false);
    expect(res.taxAmount).toBe(50);
    expect(res.netPayable).toBe(4950);
  });

  it('calculates 1% withholding tax and Thai Baht words for 238,000 THB juristic contract', () => {
    const res = calculateWithholdingTax({
      ...createDefaultWithholdingTaxDoc(),
      payeeType: 'juristic',
      incomeAmount: 238000,
    });
    expect(res.isExempt).toBe(false);
    expect(res.taxAmount).toBe(2380);
    expect(res.netPayable).toBe(235620);
    expect(res.taxWords).toBe('สองพันสามร้อยแปดสิบบาทถ้วน');
  });

  it('exempts individuals when incomeAmount <= 10,000 THB', () => {
    const atLimit = calculateWithholdingTax({
      ...createDefaultWithholdingTaxDoc(),
      payeeType: 'individual',
      incomeAmount: 10000,
    });
    expect(atLimit.isExempt).toBe(true);
    expect(atLimit.taxAmount).toBe(0);
    expect(atLimit.netPayable).toBe(10000);
  });

  it('withholds 1% for individuals when incomeAmount > 10,000 THB', () => {
    const overLimit = calculateWithholdingTax({
      ...createDefaultWithholdingTaxDoc(),
      payeeType: 'individual',
      incomeAmount: 15000,
    });
    expect(overLimit.isExempt).toBe(false);
    expect(overLimit.taxAmount).toBe(150);
    expect(overLimit.netPayable).toBe(14850);
  });

  it('auto-detects juristic vs individual payee types accurately', () => {
    expect(detectPayeeType('ห้างหุ้นส่วนจำกัด ช้างกลางทรานสปอร์ท', '0813541000140')).toBe('juristic');
    expect(detectPayeeType('บริษัท บีทีอี จำกัด', '0105551234567')).toBe('juristic');
    expect(detectPayeeType('นายสมชาย ใจดี', '1839900012345')).toBe('individual');
  });

  it('splits Thai or Arabic tax IDs into exactly 13 cells', () => {
    expect(splitTaxIdDigits('0994000578032').join('')).toBe('0994000578032');
    expect(splitTaxIdDigits('๐๙๙๔๐๐๐๕๗๘๐๓๒')).toHaveLength(13);
    expect(splitTaxIdDigits('')).toEqual(Array(13).fill(''));
  });
});
