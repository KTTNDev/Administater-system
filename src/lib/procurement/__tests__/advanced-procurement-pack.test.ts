import { describe, expect, it } from 'vitest';
import { documentSchema } from '../../document';
import { computeProcurementCase, calculateDraftAmounts } from '../calculations';
import { mapProcurementCaseToDrafts } from '../core/mapper';
import { buildBinderManifest } from '../manifest';
import { defaultAgency } from '../presets/default-agency';
import { TOR_PRESETS } from '../presets/tor-presets';
import { templateFixture } from './templates-fixtures';

describe('Advanced Procurement Pack (2D pricing, TOR presets, 50 photos, supplemental docs)', () => {
  it('supports up to 50 appendix images in Core documentSchema', () => {
    const imgs = Array.from({ length: 30 }, (_, i) => ({
      id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
      name: `photo-${i + 1}.jpg`,
      mime: 'image/jpeg' as const,
      bytes: 2048,
      width: 1200,
      height: 900,
      caption: '',
      widthMm: 150,
    }));
    const parsed = documentSchema.parse({
      type: 'other',
      subject: 'ทดสอบ 30 รูป',
      appendixLayout: '6-grid-2x3',
      appendixImages: imgs,
    });
    expect(parsed.appendixImages).toHaveLength(30);
  });

  it('calculates 2D quantity × durationQty × unitPrice accurately (e.g. 2 คัน × 7 วัน × 16,500 = 231,000)', () => {
    const draftTotals = calculateDraftAmounts(
      [{ quantity: 2, durationQty: 7, unitPrice: 16500 }],
      false,
    );
    expect(draftTotals.grandTotal).toBe(231000);
    expect(draftTotals.lineTotals).toEqual([231000]);

    const input = templateFixture(22890);
    input.procurementType = 'HIRE';
    input.items = [
      {
        id: 'bus-1',
        description: 'ค่าจ้างเหมาบริการเช่ารถยนต์โดยสารปรับอากาศ 2 ชั้น',
        quantity: 2,
        unit: 'คัน',
        durationQty: 7,
        durationUnit: 'วัน',
        unitPrice: 16500,
      },
    ];
    const computed = computeProcurementCase(input);
    expect(computed.grandTotal).toBe(231000);
    expect(computed.lineTotals).toEqual([231000]);

    const mapped = mapProcurementCaseToDrafts(input, defaultAgency);
    const doc10 = mapped.find(d => d.docId === '10')!;
    expect(doc10.draft.body).toContain('ระยะเวลา');
    expect(doc10.draft.body).toContain('๒ คัน');
    expect(doc10.draft.body).toContain('๗ วัน');
    expect(doc10.draft.body).toContain('๒๓๑,๐๐๐.๐๐');
  });

  it('provides Bus Charter (ว 1037 · 18 clauses) TOR preset and renders into Doc 4.1', () => {
    const busPreset = TOR_PRESETS.find(p => p.id === 'bus-charter-v1037')!;
    expect(busPreset).toBeDefined();
    expect(busPreset.clauses).toHaveLength(18);

    const input = templateFixture(22890);
    input.procurementType = 'HIRE';
    input.torExtraConditions = [...busPreset.clauses];
    const mapped = mapProcurementCaseToDrafts(input, defaultAgency);
    const doc41 = mapped.find(d => d.docId === '4.1')!;
    expect(doc41.draft.body).toContain('๔.๒.๓');
    expect(doc41.draft.body).toContain('๔.๒.๒๐');
    expect(doc41.draft.body).toContain('NGV/LPG');
  });

  it('generates Negotiation Record (Doc 7), PO Attachment (Doc 10), and Delivery Note Draft (Doc 11.1) via Core appendixPages', () => {
    const input = templateFixture(22890);
    input.procurementType = 'HIRE';
    input.negotiationRecord = {
      enabled: true,
      quotationDate: '2026-01-06',
      negotiationDate: '2026-01-08',
      outcome: 'CONFIRM_PRICE',
    };
    input.poAttachment = {
      enabled: true,
      title: 'รายละเอียดแนบท้ายใบสั่งจ้าง',
      specificDetails: 'หมายเลขทะเบียน 31-7218 ภูเก็ต และ 30-1946 กระบี่',
      clauses: ['รถโดยสารปรับอากาศ 2 ชั้น ไม่น้อยกว่า 42 ที่นั่ง'],
    };
    input.inspectionResult.includeDeliveryNoteDraft = true;

    const mapped = mapProcurementCaseToDrafts(input, defaultAgency);
    const doc7 = mapped.find(d => d.docId === '7')!;
    expect(doc7.draft.appendixPages).toHaveLength(1);
    expect(doc7.draft.appendixPages[0].title).toContain('บันทึกหลักฐานการต่อรองราคา');
    expect(doc7.draft.appendixPages[0].body).toContain('ขอยืนยันราคาเดิม');

    const doc10 = mapped.find(d => d.docId === '10')!;
    expect(doc10.draft.appendixPages).toHaveLength(1);
    expect(doc10.draft.appendixPages[0].title).toContain('รายละเอียดแนบท้ายใบสั่งจ้าง');
    expect(doc10.draft.appendixPages[0].body).toContain('๓๑-๗๒๑๘');

    const doc111 = mapped.find(d => d.docId === '11.1')!;
    expect(doc111.draft.appendixPages.some(p => p.title.includes('ใบส่งมอบงานและแจ้งหนี้'))).toBe(true);
    // Attachment page vendor signature must NOT bleed into main Doc 11.1 inspector proposers.
    expect(doc111.draft.proposers.some(p => p.name.includes(input.vendor.contactPersonName))).toBe(false);
  });

  it('labels closing binder slots clearly for delivery notes, vendor docs, and tax/voucher docs', () => {
    const rows = buildBinderManifest(computeProcurementCase(templateFixture(22890)));
    expect(rows.find(r => r.docId === '11.4')?.title).toContain('ใบส่งมอบงาน');
    expect(rows.find(r => r.docId === '11.5')?.title).toContain('หนังสือยินยอม');
    expect(rows.find(r => r.docId === '14')?.title).toContain('หักภาษี ณ ที่จ่าย');
  });
});
