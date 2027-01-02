'use client';

import type {Draft} from '@/lib/document';
import {
  calculateWithholdingTax,
  detectPayeeType,
  type PayeeType,
  type WithholdingTaxDoc,
} from '@/lib/withholding-tax';

interface Props {
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
}

const fmtMoney = (n: number) =>
  n.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});

export function WithholdingTaxEditor({draft, onChange}: Props) {
  const wt = draft.withholdingTaxDoc;
  const calc = calculateWithholdingTax(wt);

  const setWt = (patch: Partial<WithholdingTaxDoc>) => {
    const next = {...wt, ...patch};
    const nextSubject =
      next.payeeName.trim()
        ? `ใบรับรองการหักภาษี ณ ที่จ่าย (${next.payeeName.trim()})`
        : 'ใบรับรองการหักภาษี ณ ที่จ่าย (แบบ 4235)';
    onChange({
      withholdingTaxDoc: next,
      subject: nextSubject,
      signer: next.signerName || draft.signer,
      position: next.signerPosition || draft.position,
    });
  };

  return (
    <div style={{display: 'flex', flexDirection: 'column', gap: 10}}>
      {/* Live Auto-Calculation Summary Bar */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: 8,
          padding: '10px 12px',
          borderRadius: 9,
          background: calc.isExempt
            ? 'var(--t-warn-bg, #FFFBEB)'
            : 'var(--t-accent-soft-bg, #ECFDF5)',
          border: `1px solid ${calc.isExempt ? '#FDE68A' : '#A7F3D0'}`,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <div>
          <div style={{fontSize: 11, color: 'var(--t-muted, #475569)'}}>ฐานเงินได้</div>
          <strong style={{fontSize: 13.5, color: 'var(--t-ink, #0F172A)'}}>
            {fmtMoney(calc.incomeAmount)} ฿
          </strong>
        </div>
        <div>
          <div style={{fontSize: 11, color: 'var(--t-muted, #475569)'}}>
            ภาษีหัก ณ ที่จ่าย ({calc.isExempt ? 'ยกเว้น' : `${calc.taxRatePercent}%`})
          </div>
          <strong
            style={{
              fontSize: 13.5,
              color: calc.isExempt ? '#B45309' : '#047857',
            }}
          >
            {fmtMoney(calc.taxAmount)} ฿
          </strong>
        </div>
        <div>
          <div style={{fontSize: 11, color: 'var(--t-muted, #475569)'}}>ค่าปรับ</div>
          <strong style={{fontSize: 13.5, color: 'var(--t-ink, #0F172A)'}}>
            {fmtMoney(calc.penaltyAmount)} ฿
          </strong>
        </div>
        <div>
          <div style={{fontSize: 11, color: 'var(--t-muted, #475569)'}}>ยอดจ่ายสุทธิ</div>
          <strong style={{fontSize: 13.5, color: 'var(--t-accent-strong, #05386B)'}}>
            {fmtMoney(calc.netPayable)} ฿
          </strong>
        </div>
        <div
          style={{
            gridColumn: '1 / -1',
            fontSize: 11.5,
            color: calc.isExempt ? '#92400E' : '#065F46',
            borderTop: '1px solid rgba(15,23,42,0.08)',
            paddingTop: 5,
          }}
        >
          {calc.isExempt
            ? calc.exemptReason
            : `รวมเงินภาษี (ตัวอักษร): (${calc.taxWords})`}
        </div>
      </div>

      {/* Payee Type Segmented Selector */}
      <div style={{display: 'flex', flexDirection: 'column', gap: 4}}>
        <span style={{fontSize: 11, fontWeight: 700, color: 'var(--t-muted, #475569)'}}>
          ประเภทผู้ถูกหักภาษี ณ ที่จ่าย
        </span>
        <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6}}>
          {([
            {
              value: 'juristic' as PayeeType,
              label: 'นิติบุคคล (หจก. / บริษัท)',
              hint: 'หัก 1% ทุกจำนวนเงิน',
            },
            {
              value: 'individual' as PayeeType,
              label: 'บุคคลธรรมดา',
              hint: 'ยกเว้นเมื่อไม่เกิน 10,000 บาท',
            },
          ]).map(opt => {
            const active = wt.payeeType === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setWt({payeeType: opt.value})}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  gap: 2,
                  padding: '7px 10px',
                  borderRadius: 8,
                  border: `1px solid ${active ? 'var(--t-primary-border, #05386B)' : 'var(--t-border-strong, #CBD5E1)'}`,
                  background: active ? 'var(--t-accent-soft-bg, #E2F3EC)' : 'var(--t-surface, #FFFFFF)',
                  color: 'var(--t-ink, #0F172A)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  height: 'auto',
                }}
              >
                <strong style={{fontSize: 12}}>{opt.label}</strong>
                <span style={{fontSize: 11, color: 'var(--t-muted, #64748B)'}}>{opt.hint}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Payee Details */}
      <div className="field-grid">
        <label className="wide">
          ชื่อผู้ถูกหักภาษี (ร้านค้า / หจก. / บริษัท / บุคคลธรรมดา) <span className="required">*</span>
          <input
            value={wt.payeeName}
            maxLength={300}
            placeholder="เช่น ห้างหุ้นส่วนจำกัด ช้างกลางทรานสปอร์ท"
            onChange={e => {
              const name = e.target.value;
              setWt({
                payeeName: name,
                payeeType: detectPayeeType(name, wt.payeeTaxId || wt.payeeCitizenId),
              });
            }}
          />
        </label>

        {wt.payeeType === 'juristic' ? (
          <label>
            เลขประจำตัวผู้เสียภาษีอากร (13 หลัก)
            <input
              value={wt.payeeTaxId}
              maxLength={30}
              placeholder="0813541000140"
              onChange={e => setWt({payeeTaxId: e.target.value})}
            />
          </label>
        ) : (
          <label>
            เลขประจำตัวประชาชน (13 หลัก)
            <input
              value={wt.payeeCitizenId}
              maxLength={30}
              placeholder="1839900000000"
              onChange={e => setWt({payeeCitizenId: e.target.value})}
            />
          </label>
        )}

        <label>
          วันเดือนปีที่จ่ายเงิน
          <input
            type="date"
            value={wt.payDate}
            onChange={e => setWt({payDate: e.target.value})}
          />
        </label>

        <label className="wide">
          ที่อยู่ผู้ถูกหักภาษี
          <input
            value={wt.payeeAddress}
            maxLength={500}
            placeholder="เลขที่ ... ตำบล ... อำเภอ ... จังหวัด ..."
            onChange={e => setWt({payeeAddress: e.target.value})}
          />
        </label>

        <label className="wide">
          ประเภทเงินได้ที่จ่าย / รายการซื้อจ้าง <span className="required">*</span>
          <input
            value={wt.incomeDescription}
            maxLength={400}
            placeholder="เช่น ค่าจ้างเหมาบริการรถยนต์โดยสารปรับอากาศ"
            onChange={e => setWt({incomeDescription: e.target.value})}
          />
        </label>

        <label>
          จำนวนเงินได้ / ฐานคำนวณภาษี (บาท) <span className="required">*</span>
          <input
            type="number"
            min={0}
            step="0.01"
            value={wt.incomeAmount || ''}
            placeholder="0.00"
            onChange={e => setWt({incomeAmount: Math.max(0, Number(e.target.value) || 0)})}
          />
        </label>

        <label>
          ค่าปรับ (บาท · ถ้ามี)
          <input
            type="number"
            min={0}
            step="0.01"
            value={wt.penaltyAmount || ''}
            placeholder="0.00"
            onChange={e => setWt({penaltyAmount: Math.max(0, Number(e.target.value) || 0)})}
          />
        </label>

        <label>
          ตามสัญญา / ใบสั่งซื้อ-จ้าง เลขที่
          <input
            value={wt.contractNo}
            maxLength={120}
            placeholder="เช่น สว 19/2569"
            onChange={e => setWt({contractNo: e.target.value})}
          />
        </label>

        <label>
          ลงวันที่สัญญา / ใบสั่งซื้อ-จ้าง
          <input
            type="date"
            value={wt.contractDate}
            onChange={e => setWt({contractDate: e.target.value})}
          />
        </label>

        <label>
          เลขที่เอกสารขอเบิกเงิน (ถ้ามี)
          <input
            value={wt.voucherNo}
            maxLength={120}
            placeholder="เว้นว่างได้หากยังไม่ได้ออกเลขฎีกา"
            onChange={e => setWt({voucherNo: e.target.value})}
          />
        </label>

        <label>
          ลงวันที่เอกสารขอเบิกเงิน
          <input
            type="date"
            value={wt.voucherDate}
            onChange={e => setWt({voucherDate: e.target.value})}
          />
        </label>

        <label>
          ชื่อผู้ลงนาม (เว้นว่างได้)
          <input
            value={wt.signerName}
            maxLength={200}
            placeholder="เว้นว่างเพื่อพิมพ์เส้นจุดให้เซ็น"
            onChange={e => setWt({signerName: e.target.value})}
          />
        </label>

        <label>
          ตำแหน่งผู้ลงนาม
          <input
            value={wt.signerPosition}
            maxLength={300}
            placeholder="เช่น ผู้อำนวยการกองคลัง"
            onChange={e => setWt({signerPosition: e.target.value})}
          />
        </label>
      </div>

      {/* Collapsible Payer & Assignee Settings */}
      <details className="header-marks wide">
        <summary>
          ข้อมูลส่วนราชการผู้หักภาษี / ผู้รับโอนสิทธิเรียกร้อง{' '}
          <span>{wt.payerName} · {wt.payerTaxId}</span>
        </summary>
        <div className="field-grid">
          <label>
            ส่วนราชการผู้มีหน้าที่หักภาษี
            <input
              value={wt.payerName}
              maxLength={300}
              onChange={e => setWt({payerName: e.target.value})}
            />
          </label>
          <label>
            เลขประจำตัวผู้เสียภาษีอากรส่วนราชการ (13 หลัก)
            <input
              value={wt.payerTaxId}
              maxLength={30}
              onChange={e => setWt({payerTaxId: e.target.value})}
            />
          </label>
          <label className="wide">
            ที่อยู่ส่วนราชการ
            <input
              value={wt.payerAddress}
              maxLength={500}
              onChange={e => setWt({payerAddress: e.target.value})}
            />
          </label>
          <label>
            โอนสิทธิเรียกร้องให้แก่ (ถ้ามี)
            <input
              value={wt.assigneeName}
              maxLength={300}
              onChange={e => setWt({assigneeName: e.target.value})}
            />
          </label>
          <label>
            ที่อยู่ผู้รับโอนสิทธิ (ถ้ามี)
            <input
              value={wt.assigneeAddress}
              maxLength={500}
              onChange={e => setWt({assigneeAddress: e.target.value})}
            />
          </label>
          <label>
            อัตราหักภาษี (%)
            <input
              type="number"
              min={0}
              max={100}
              step="0.5"
              value={wt.taxRatePercent}
              onChange={e => setWt({taxRatePercent: Math.max(0, Number(e.target.value) || 0)})}
            />
          </label>
          <label style={{display: 'flex', alignItems: 'center', gap: 8, paddingTop: 14}}>
            <input
              type="checkbox"
              checked={wt.autoCalculate}
              onChange={e => setWt({autoCalculate: e.target.checked})}
            />
            <span>คำนวณภาษีอัตโนมัติ (ยกเว้นบุคคลธรรมดา ≤ 10,000 บาท)</span>
          </label>
          {!wt.autoCalculate && (
            <label>
              กำหนดยอดภาษีเอง (บาท)
              <input
                type="number"
                min={0}
                step="0.01"
                value={wt.manualTaxAmount}
                onChange={e => setWt({manualTaxAmount: Math.max(0, Number(e.target.value) || 0)})}
              />
            </label>
          )}
        </div>
      </details>
    </div>
  );
}
