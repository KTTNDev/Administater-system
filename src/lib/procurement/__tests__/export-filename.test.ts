import {describe, expect, it} from 'vitest';
import {
  buildDraftExportFilename,
  buildProcurementExportFilename,
  buildUnifiedFilename,
  formatCompactDateTag,
  formatFiscalYearTag,
} from '../../export-filename';

describe('unified export & sync filename standard', () => {
  it('formats ISO and Thai dates into compact ddมคYY tags', () => {
    expect(formatCompactDateTag('2026-12-18')).toBe('18ธค69');
    expect(formatCompactDateTag('2027-01-05')).toBe('05มค70');
    expect(formatCompactDateTag('14 ธันวาคม 2569')).toBe('14ธค69');
    expect(formatFiscalYearTag(2570)).toBe('งบ70');
  });

  it('builds consistent concise filenames for standalone Core drafts', () => {
    const name = buildDraftExportFilename(
      {
        type: 'internal',
        layout: 'standard',
        subject: 'ขออนุมัติจัดทำร่างแผนพัฒนาท้องถิ่น (พ.ศ. 2566 - 2570) เพิ่มเติม ครั้งที่ 1/2570',
        date: '2026-12-14',
      },
      'docx',
    );
    expect(name.startsWith('บันทึก_สารบรรณ_')).toBe(true);
    expect(name.endsWith('_งบ70_14ธค69.docx')).toBe(true);
    expect(name.length).toBeLessThanOrEqual(80);
  });

  it('builds consistent procurement single-doc, binder PDF, and Word ZIP filenames', () => {
    const single = buildProcurementExportFilename({
      docId: '6.1',
      procurementType: 'RENT',
      shortTitle: 'เช่าห้องอบรมและฝึกปฏิบัติทำ workshop จำนวน 3 ห้อง',
      fiscalYearBE: 2570,
      date: '2026-12-04',
      ext: 'docx',
    });
    expect(single.startsWith('06-1_รายงานขอเช่า_เช่าห้องอบรม')).toBe(true);
    expect(single.endsWith('_งบ70_04ธค69.docx')).toBe(true);
    expect(single).not.toContain('ปฏิบัติท_');

    const binder = buildProcurementExportFilename({
      bundleKind: 'PDF_BINDER',
      procurementType: 'RENT',
      shortTitle: 'เช่าห้องอบรมและฝึกปฏิบัติทำ workshop',
      fiscalYearBE: 2570,
      ext: 'pdf',
    });
    expect(binder.startsWith('แฟ้มรวม_เช่า_เช่าห้องอบรม')).toBe(true);
    expect(binder.endsWith('_งบ70.pdf')).toBe(true);

    const zip = buildProcurementExportFilename({
      bundleKind: 'WORD_ZIP',
      procurementType: 'BUY',
      shortTitle: 'วัสดุสำนักงาน',
      fiscalYearBE: 2570,
      ext: 'zip',
    });
    expect(zip).toBe('ชุดWord_จัดซื้อ_วัสดุสำนักงาน_งบ70.zip');
  });

  it('places fiscal year and date consistently at the trailing end for plan packs & spending plans', () => {
    const planDoc = buildUnifiedFilename({
      seqCode: '02',
      docType: 'ผ.02',
      workType: 'แผนพัฒนา',
      shortTitle: 'เพิ่มเติม ครั้งที่ 1/2570',
      fiscalYearBE: 2570,
      date: '2026-12-14',
      ext: 'docx',
    });
    expect(planDoc).toBe('02_ผ.02_แผนพัฒนา_เพิ่มเติม ครั้งที่ 1-2570_งบ70_14ธค69.docx');
  });
});
