import {describe, expect, it} from 'vitest';
import {diffCoreDrafts, diffProcurementCases, diffCaseFolders} from '../../work-lock-history';

describe('work lock & Thai field diff engine', () => {
  it('produces readable Thai diffs for procurement changes', () => {
    const prev = {
      caseInput: {
        procurementType: 'BUY',
        projectTitleShort: 'จัดซื้อวัสดุสำนักงาน',
        purposeText: 'ใช้ในงานราชการ',
        items: [{description: 'กระดาษ A4', quantity: 10, unitPrice: 120}],
        vendor: {shopName: 'ร้าน ก'},
        deliveryDays: 5,
        inspectors: [{fullName: 'นายสมชาย'}],
        docs: {doc9_contractNotice: {runningNo: '5078', date: '2026-12-23'}, egpProjectNo: ''},
      },
      tracker: {status: 'PREPARING_APPROVAL', note: ''},
    };
    const next = {
      caseInput: {
        procurementType: 'BUY',
        projectTitleShort: 'จัดซื้อวัสดุสำนักงาน',
        purposeText: 'ใช้ในงานราชการ',
        items: [{description: 'กระดาษ A4', quantity: 20, unitPrice: 120}],
        vendor: {shopName: 'ร้าน ข จำกัด'},
        deliveryDays: 7,
        inspectors: [{fullName: 'นายสมชาย'}, {fullName: 'นางอรวรรณ'}],
        docs: {doc9_contractNotice: {runningNo: '5079', date: '2026-12-24'}, egpProjectNo: '69123456789'},
      },
      tracker: {status: 'COMPLETED', note: 'ตรวจรับแล้ว'},
    };

    const changes = diffProcurementCases(prev, next);
    const fields = changes.map(c => c.field);
    expect(fields).toContain('วงเงินรวม (บาท)');
    expect(fields).toContain('ร้านค้า / ผู้รับจ้าง');
    expect(fields).toContain('กำหนดส่งมอบ (วัน)');
    expect(fields).toContain('ผู้ตรวจรับ / คณะกรรมการ');
    expect(fields).toContain('เอกสาร 9 (แจ้งลงนาม) · เลขที่');
    expect(fields).toContain('เลขโครงการ e-GP');
    expect(fields).toContain('สถานะงาน');
  });

  it('produces readable Thai diffs for Core drafts and case folders', () => {
    const docDiffs = diffCoreDrafts(
      {subject: 'เรื่องเดิม', number: '100', body: 'ข้อความเดิม'},
      {subject: 'เรื่องใหม่', number: '101', body: 'ข้อความใหม่ยาวขึ้นกว่าเดิม'},
    );
    expect(docDiffs.map(d => d.field)).toEqual(['เรื่อง', 'เลขที่หนังสือ', 'เนื้อหาหนังสือ']);

    const folderDiffs = diffCaseFolders(
      {title: 'แฟ้ม A', fiscalYearBE: 2569, status: 'IN_PROGRESS', items: [{id: '1'}]},
      {title: 'แฟ้ม A แก้ไข', fiscalYearBE: 2570, status: 'COMPLETED', items: [{id: '1'}, {id: '2'}]},
    );
    expect(folderDiffs.map(d => d.field)).toEqual([
      'ชื่อแฟ้มงาน',
      'ปีงบประมาณ',
      'สถานะแฟ้ม',
      'จำนวนเอกสารในแฟ้ม',
    ]);
  });
});
