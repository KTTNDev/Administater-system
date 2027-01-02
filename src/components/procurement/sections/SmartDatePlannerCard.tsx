'use client';
import {useMemo, useState} from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Wand2,
} from 'lucide-react';
import {
  applyFullDatePlan,
  cascadeDatesFrom,
  computeProcurementDatePlan,
  type PlannerStepKey,
} from '@/lib/procurement/workspace/date-planner';
import {defaultCaseTracker, type StoredCase} from '@/lib/procurement/workspace/model';
import {formatThaiShortDate} from '@/lib/procurement/workspace/tracker';
import {appConfirm} from '@/components/ui/AppDialogProvider';

interface Props {
  record: StoredCase;
  update: (fn: (draft: StoredCase) => void) => void;
  busy?: boolean;
}

export function SmartDatePlannerCard({record, update, busy}: Props) {
  const [expanded, setExpanded] = useState(true);
  const [statusMsg, setStatusMsg] = useState('');
  const d = record.caseInput;
  const hardDeadline = record.tracker?.hardDeadline ?? '';
  const startDate = d.docs.doc1_approvePrinciple.date || '';

  const plan = useMemo(
    () =>
      computeProcurementDatePlan(d, {
        startDate: startDate || undefined,
        hardDeadline: hardDeadline || undefined,
      }),
    [d, startDate, hardDeadline],
  );

  const hasAnyFilledDate = useMemo(
    () => plan.steps.some(s => Boolean(s.currentDate)),
    [plan.steps],
  );

  const issueSteps = useMemo(
    () => plan.steps.filter(s => s.status === 'BEFORE_MIN' || s.status === 'ON_HOLIDAY' || s.status === 'AFTER_DEADLINE'),
    [plan.steps],
  );

  async function handleApplyPlan(overwriteExisting: boolean) {
    if (overwriteExisting && hasAnyFilledDate) {
      const ok = await appConfirm({
        title: 'จัดเรียงวันที่เอกสารทั้งชุดใหม่?',
        description: `ระบบจะคำนวณและตั้งวันที่ใหม่ให้เอกสารทั้ง 14 ขั้นตอน เริ่มจากวันที่ ${formatThaiShortDate(plan.startDate)} โดยหลบเสาร์-อาทิตย์และวันหยุดราชการอัตโนมัติ`,
        warnings: [
          'วันที่เอกสารที่คุณเคยกรอกไว้ก่อนหน้านี้ทั้งหมดจะถูกปรับตามแผนใหม่',
          'เลขที่หนังสือ รายการสินค้า และข้อมูลร้านค้าจะยังคงเดิมทั้งหมด',
        ],
        variant: 'warning',
        confirmLabel: 'จัดเรียงวันที่ทั้งชุดใหม่',
        cancelLabel: 'ยกเลิก',
      });
      if (!ok) return;
    }

    const res = applyFullDatePlan(d, plan.startDate, {
      hardDeadline: hardDeadline || undefined,
      overwriteExisting,
    });
    update(n => {
      n.caseInput = res.nextInput;
      n.dueAcknowledged = false;
    });
    setStatusMsg(
      res.deadlineExceeded
        ? `จัดวันที่อัตโนมัติแล้ว ${res.filledCount} รายการ (คำเตือน: ปลายทางเลยเส้นตาย ${formatThaiShortDate(hardDeadline)})`
        : `จัดวันที่อัตโนมัติตามวันทำการเรียบร้อยแล้ว ${res.filledCount} รายการ`,
    );
  }

  function handleAutoCascadeFix() {
    const firstAnchor: PlannerStepKey = 'doc1_approvePrinciple';
    const anchorDate = d.docs.doc1_approvePrinciple.date || plan.startDate;
    const res = cascadeDatesFrom(d, firstAnchor, anchorDate, {
      hardDeadline: hardDeadline || undefined,
    });
    update(n => {
      n.caseInput = res.nextInput;
      n.dueAcknowledged = false;
    });
    setStatusMsg(res.summaryTh);
  }

  function handleStepDateChange(key: PlannerStepKey, nextDate: string) {
    if (!nextDate) {
      update(n => {
        if (key === 'laasDate') n.caseInput.docs.laasDate = '';
        else if (key === 'deliveryDate') n.caseInput.inspectionResult.deliveryDate = '';
        else n.caseInput.docs[key].date = '';
      });
      return;
    }
    const res = cascadeDatesFrom(d, key, nextDate, {
      hardDeadline: hardDeadline || undefined,
    });
    update(n => {
      n.caseInput = res.nextInput;
      n.dueAcknowledged = false;
    });
    if (res.shiftedKeys.length > 0 || res.deadlineExceeded) {
      setStatusMsg(res.summaryTh);
    }
  }

  const compactInputStyle: React.CSSProperties = {
    height: 28,
    minHeight: 28,
    padding: '2px 7px',
    borderRadius: 6,
    border: '1px solid #CBD5E1',
    background: 'var(--t-surface, #FFFFFF)',
    fontSize: 11.5,
    lineHeight: 1.3,
    fontVariantNumeric: 'tabular-nums',
  };

  return (
    <section
      aria-label="วางแผนและขยับวันที่อัตโนมัติ"
      style={{
        background: 'var(--t-canvas, #F2F4F7)',
        border: `1px solid ${plan.deadlineExceeded || plan.outOfOrderCount > 0 ? '#FCA5A5' : '#CBD5E1'}`,
        borderRadius: 10,
        padding: '8px 11px',
        marginBottom: 10,
        display: 'flex',
        flexDirection: 'column',
        gap: 7,
      }}
    >
      {/* Header Row */}
      <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap'}}>
        <button
          type="button"
          onClick={() => setExpanded(v => !v)}
          aria-expanded={expanded}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            background: 'transparent',
            border: 'none',
            padding: 0,
            minHeight: 24,
            color: 'var(--t-ink, #0F172A)',
            fontWeight: 700,
            fontSize: 12.5,
            cursor: 'pointer',
          }}
        >
          <CalendarClock size={15} strokeWidth={1.8} color="#05386B" />
          <span>วางแผนและขยับวันที่อัตโนมัติ</span>
          {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>

        <div style={{display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap'}}>
          {plan.deadlineExceeded ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '2px 8px',
                borderRadius: 999,
                background: 'var(--t-danger-bg, #FEE2E2)',
                border: '1px solid #FCA5A5',
                color: 'var(--t-danger-text, #991B1B)',
                fontSize: 11,
                fontWeight: 700,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <AlertTriangle size={11.5} />
              เลยเส้นตาย {plan.workingDaysToDeadline !== null ? `${Math.abs(plan.workingDaysToDeadline)} วันทำการ` : ''}
            </span>
          ) : plan.outOfOrderCount > 0 || plan.holidayCount > 0 ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '2px 8px',
                borderRadius: 999,
                background: 'var(--t-warn-bg, #FEF3C7)',
                border: '1px solid #FCD34D',
                color: 'var(--t-warn-text, #92400E)',
                fontSize: 11,
                fontWeight: 700,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <AlertTriangle size={11.5} />
              พบวันที่ต้องแก้ {plan.outOfOrderCount + plan.holidayCount} จุด
            </span>
          ) : (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '2px 8px',
                borderRadius: 999,
                background: '#DCFCE7',
                border: '1px solid #86EFAC',
                color: 'var(--t-ok-text, #166534)',
                fontSize: 11,
                fontWeight: 700,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <CheckCircle2 size={11.5} />
              {plan.workingDaysToDeadline !== null
                ? `สอดคล้อง · เหลือ ${plan.workingDaysToDeadline} วันทำการ`
                : 'ลำดับวันที่สอดคล้อง'}
            </span>
          )}
        </div>
      </div>

      {statusMsg && (
        <div
          role="status"
          style={{
            padding: '5px 9px',
            borderRadius: 7,
            background: 'var(--t-accent-soft-bg, #EFF6FF)',
            border: '1px solid #BFDBFE',
            color: '#1E3A8A',
            fontSize: 11.5,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg('')}
            style={{background: 'transparent', border: 'none', color: '#1E3A8A', fontSize: 11, minHeight: 20, padding: '0 4px', cursor: 'pointer'}}
          >
            ปิด
          </button>
        </div>
      )}

      {expanded && (
        <>
          {/* Controls Bar: Aligned 1-row controls */}
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              flexWrap: 'wrap',
              gap: 8,
              padding: '7px 9px',
              borderRadius: 8,
              background: 'var(--t-canvas, #E6EBF0)',
              border: '1px solid #CBD5E1',
            }}
          >
            <label style={{display: 'flex', flexDirection: 'column', gap: 2, fontSize: 11, fontWeight: 500, color: '#475569', margin: 0, flex: '1 1 120px', minWidth: 112}}>
              <span style={{whiteSpace: 'nowrap'}}>วันเริ่มเรื่อง (ข้อ 1)</span>
              <input
                type="date"
                disabled={busy}
                value={startDate}
                onChange={e => handleStepDateChange('doc1_approvePrinciple', e.target.value)}
                style={compactInputStyle}
              />
            </label>

            <label style={{display: 'flex', flexDirection: 'column', gap: 2, fontSize: 11, fontWeight: 500, color: '#475569', margin: 0, flex: '0 1 84px', minWidth: 72}}>
              <span style={{whiteSpace: 'nowrap'}}>ส่งมอบ (วัน)</span>
              <input
                type="number"
                min={1}
                max={365}
                disabled={busy}
                value={d.deliveryDays}
                onChange={e => {
                  const days = Math.max(1, Math.min(365, Math.floor(Number(e.target.value) || 1)));
                  update(n => {
                    n.caseInput.deliveryDays = days;
                    n.dueAcknowledged = false;
                  });
                }}
                style={compactInputStyle}
              />
            </label>

            <label style={{display: 'flex', flexDirection: 'column', gap: 2, fontSize: 11, fontWeight: 500, color: '#475569', margin: 0, flex: '1 1 120px', minWidth: 112}}>
              <span style={{whiteSpace: 'nowrap'}}>เส้นตายจริง (ถ้ามี)</span>
              <input
                type="date"
                disabled={busy}
                value={hardDeadline}
                onChange={e =>
                  update(n => {
                    const cur = n.tracker ?? defaultCaseTracker();
                    n.tracker = {...cur, hardDeadline: e.target.value};
                  })
                }
                style={{
                  ...compactInputStyle,
                  border: `1px solid ${plan.deadlineExceeded ? '#DC2626' : '#CBD5E1'}`,
                }}
              />
            </label>

            <div style={{display: 'flex', flexDirection: 'column', gap: 3, flex: '1 1 200px', minWidth: 190}}>
              <span style={{fontSize: 11, color: '#475569', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap'}}>
                ครบกำหนดส่งมอบ:{' '}
                <strong style={{color: 'var(--t-accent-strong, #05386B)'}}>
                  {plan.deliveryDue ? formatThaiShortDate(plan.deliveryDue.effectiveDueDate) : '-'}
                </strong>
                {plan.deliveryDue?.shiftedForHoliday ? ' (เลื่อนหนีวันหยุด)' : ''}
              </span>
              <div style={{display: 'flex', gap: 5, flexWrap: 'wrap'}}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleApplyPlan(false)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    height: 28,
                    minHeight: 28,
                    padding: '0 9px',
                    borderRadius: 6,
                    border: '1px solid #05386B',
                    background: 'var(--t-primary-bg, #05386B)',
                    color: '#FFFFFF',
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Wand2 size={12} strokeWidth={1.75} />
                  เติมวันที่อัตโนมัติ
                </button>
                {hasAnyFilledDate && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleApplyPlan(true)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      height: 28,
                      minHeight: 28,
                      padding: '0 9px',
                      borderRadius: 6,
                      border: '1px solid #CBD5E1',
                      background: 'var(--t-surface, #FFFFFF)',
                      color: 'var(--t-ink, #334155)',
                      fontSize: 11.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <RefreshCw size={11.5} strokeWidth={1.75} />
                    จัดใหม่ทั้งชุด
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Instant Cascade Fix Banner when out-of-order / holiday issues exist */}
          {issueSteps.length > 0 && (
            <div
              style={{
                background: 'var(--t-danger-bg, #FEF2F2)',
                border: '1px solid #FECACA',
                borderRadius: 8,
                padding: '6px 10px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <div style={{fontSize: 11.5, color: 'var(--t-danger-text, #991B1B)', flex: '1 1 260px', lineHeight: 1.4}}>
                <strong>พบวันที่ไม่สอดคล้อง {issueSteps.length} รายการ:</strong>{' '}
                {issueSteps.slice(0, 3).map((s, idx) => (
                  <span key={s.key}>
                    {idx > 0 ? ' · ' : ''}
                    <strong>{s.docId} {s.label}:</strong> {s.warningTh}
                  </span>
                ))}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleAutoCascadeFix}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  height: 26,
                  minHeight: 26,
                  padding: '0 10px',
                  borderRadius: 6,
                  border: '1px solid #DC2626',
                  background: '#DC2626',
                  color: '#FFFFFF',
                  fontSize: 11.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                <CalendarCheck2 size={12} strokeWidth={1.75} />
                ขยับวันต่อเนื่องอัตโนมัติ
              </button>
            </div>
          )}

          {/* Compact Interactive Schedule Matrix (edit any date -> cascades downstream!) */}
          <div style={{overflowX: 'auto', border: '1px solid #CBD5E1', borderRadius: 8, background: 'var(--t-surface, #FFFFFF)'}}>
            <table className="pw-sdp-table" style={{width: '100%', borderCollapse: 'collapse', fontSize: 11.5}}>
              <thead>
                <tr style={{background: 'var(--t-canvas, #E6EBF0)', color: '#475569', textAlign: 'left', fontSize: 11}}>
                  <th style={{padding: '4px 6px', width: 38}}>ฉบับ</th>
                  <th style={{padding: '4px 6px'}}>รายการเอกสาร</th>
                  <th style={{padding: '4px 6px', width: 126}}>วันที่ใช้งาน</th>
                  <th style={{padding: '4px 6px', width: 86}}>แนะนำ</th>
                  <th style={{padding: '4px 6px'}}>สถานะ</th>
                </tr>
              </thead>
              <tbody>
                {plan.steps.map(step => {
                  const isBad = step.status === 'BEFORE_MIN' || step.status === 'AFTER_DEADLINE';
                  const isWarn = step.status === 'ON_HOLIDAY';
                  return (
                    <tr
                      key={step.key}
                      style={{
                        borderTop: '1px solid #EEF2F6',
                        background: isBad ? '#FEF2F2' : isWarn ? '#FFFBEB' : undefined,
                      }}
                    >
                      <td style={{padding: '3px 6px', fontWeight: 700, color: 'var(--t-accent-strong, #05386B)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap'}}>
                        {step.docId}
                      </td>
                      <td style={{padding: '3px 6px', color: 'var(--t-ink, #0F172A)', fontWeight: 500}}>{step.label}</td>
                      <td style={{padding: '2px 6px'}}>
                        <input
                          type="date"
                          aria-label={`วันที่ ${step.docId} ${step.label}`}
                          disabled={busy}
                          value={step.currentDate}
                          onChange={e => handleStepDateChange(step.key, e.target.value)}
                          style={{
                            ...compactInputStyle,
                            width: '100%',
                            height: 25,
                            minHeight: 25,
                            padding: '1px 5px',
                            border: `1px solid ${isBad ? '#DC2626' : isWarn ? '#D97706' : '#CBD5E1'}`,
                          }}
                        />
                      </td>
                      <td style={{padding: '3px 6px', color: '#475569', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap'}}>
                        {formatThaiShortDate(step.recommendedDate)}
                      </td>
                      <td style={{padding: '3px 6px', fontSize: 11}}>
                        {step.warningTh ? (
                          <span style={{color: isBad ? '#B91C1C' : '#92400E', fontWeight: 600}}>
                            {step.warningTh}
                          </span>
                        ) : (
                          <span style={{color: '#64748B', fontVariantNumeric: 'tabular-nums'}}>
                            ไม่ก่อน {formatThaiShortDate(step.minDate)}
                            {step.maxDate ? ` · ไม่เกิน ${formatThaiShortDate(step.maxDate)}` : ''}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
