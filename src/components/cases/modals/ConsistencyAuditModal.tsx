'use client';

import {useMemo, useState} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Eye,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {ConsistencyIssueCode, ConsistencyReport} from '@/lib/cases/consistency';

interface Props {
  folderTitle: string;
  report: ConsistencyReport;
  onJumpToItem?: (itemId: string) => void;
  onOpenCoreDocument?: (documentId: string) => void;
  onOpenVariables?: () => void;
  onClose: () => void;
}

type FilterKey = 'ALL' | 'TOKENS' | 'YEAR' | 'DATE' | 'MONEY';

const CODE_LABELS: Record<ConsistencyIssueCode, string> = {
  UNRESOLVED_VAR: 'ตัวแปรยังไม่กรอก',
  UNRESOLVED_REF: 'อ้างอิงขาดหาย',
  REF_TARGET_UNNUMBERED: 'ฉบับอ้างอิงรอออกเลข',
  STALE_YEAR: 'ปี พ.ศ. ไม่ตรงปีงบ',
  DATE_CHRONOLOGY: 'ลำดับวันที่ย้อนแย้ง',
  AMOUNT_MISMATCH: 'ยอดเงินไม่ตรงกัน',
};

export function ConsistencyAuditModal({
  folderTitle,
  report,
  onJumpToItem,
  onOpenCoreDocument,
  onOpenVariables,
  onClose,
}: Props) {
  const [filter, setFilter] = useState<FilterKey>('ALL');

  const filteredIssues = useMemo(() => {
    if (filter === 'ALL') return report.issues;
    if (filter === 'TOKENS') {
      return report.issues.filter(
        i =>
          i.code === 'UNRESOLVED_VAR' ||
          i.code === 'UNRESOLVED_REF' ||
          i.code === 'REF_TARGET_UNNUMBERED',
      );
    }
    if (filter === 'YEAR') return report.issues.filter(i => i.code === 'STALE_YEAR');
    if (filter === 'DATE') return report.issues.filter(i => i.code === 'DATE_CHRONOLOGY');
    return report.issues.filter(i => i.code === 'AMOUNT_MISMATCH');
  }, [report.issues, filter]);

  const counts = useMemo(
    () => ({
      ALL: report.issues.length,
      TOKENS: report.issues.filter(
        i =>
          i.code === 'UNRESOLVED_VAR' ||
          i.code === 'UNRESOLVED_REF' ||
          i.code === 'REF_TARGET_UNNUMBERED',
      ).length,
      YEAR: report.issues.filter(i => i.code === 'STALE_YEAR').length,
      DATE: report.issues.filter(i => i.code === 'DATE_CHRONOLOGY').length,
      MONEY: report.issues.filter(i => i.code === 'AMOUNT_MISMATCH').length,
    }),
    [report.issues],
  );

  const scoreTone =
    report.errorCount > 0 ? '#b91c1c' : report.warningCount > 0 ? '#b45309' : '#15803d';
  const scoreBg =
    report.errorCount > 0 ? '#fef2f2' : report.warningCount > 0 ? '#fffbeb' : '#f0fdf4';

  return (
    <div
      className="cf-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="ตรวจความสอดคล้องทั้งแฟ้ม"
    >
      <div className="cf-modal" style={{maxWidth: 780, width: 'min(95vw, 780px)'}}>
        <div className="cf-modal-head">
          <h2 style={{display: 'inline-flex', alignItems: 'center', gap: 8}}>
            <ShieldCheck size={18} strokeWidth={1.75} style={{color: scoreTone}} />
            ตรวจความสอดคล้องทั้งแฟ้ม
          </h2>
          <button type="button" className="cf-btn cf-btn-sm" onClick={onClose} aria-label="ปิดหน้าต่าง">
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        <div className="cf-modal-body" style={{maxHeight: '76vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12}}>
          {/* Summary Strip */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
              padding: '12px 14px',
              borderRadius: 10,
              background: scoreBg,
              border: `1px solid ${scoreTone}33`,
            }}
          >
            <div>
              <div style={{fontSize: 13, fontWeight: 700, color: 'var(--t-ink, #0f172a)'}}>{folderTitle}</div>
              <div style={{fontSize: 12, color: 'var(--t-muted, #475569)', marginTop: 2, fontVariantNumeric: 'tabular-nums'}}>
                ตรวจเอกสารแล้ว {report.checkedDocCount} ฉบับ · ข้อผิดพลาด {report.errorCount} · คำเตือน {report.warningCount}
              </div>
            </div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'baseline',
                gap: 4,
                padding: '6px 12px',
                borderRadius: 8,
                background: 'var(--t-surface, #ffffff)',
                border: `1px solid ${scoreTone}44`,
                color: scoreTone,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <strong style={{fontSize: 20}}>{report.score}</strong>
              <span style={{fontSize: 12}}>/ 100</span>
            </div>
          </div>

          {/* Filter Chips */}
          {report.issues.length > 0 && (
            <div style={{display: 'flex', gap: 6, flexWrap: 'wrap'}}>
              {(
                [
                  ['ALL', 'ทั้งหมด'],
                  ['TOKENS', 'ตัวแปร / อ้างอิง'],
                  ['YEAR', 'ปี พ.ศ.'],
                  ['DATE', 'ลำดับวันที่'],
                  ['MONEY', 'ยอดเงิน'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`cf-btn cf-btn-xs ${filter === key ? 'cf-btn-primary' : ''}`}
                  onClick={() => setFilter(key)}
                  style={{fontVariantNumeric: 'tabular-nums'}}
                >
                  {label} ({counts[key]})
                </button>
              ))}
            </div>
          )}

          {/* Issue List or All Clear */}
          {report.issues.length === 0 ? (
            <div
              style={{
                padding: '28px 16px',
                borderRadius: 10,
                background: 'var(--t-canvas, #f2f4f7)',
                border: '1px solid #d5dce4',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <CheckCircle2 size={32} strokeWidth={1.75} color="#15803d" />
              <strong style={{fontSize: 14, color: 'var(--t-ink, #0f172a)'}}>
                ไม่พบความไม่สอดคล้องในแฟ้มงานนี้
              </strong>
              <span style={{fontSize: 12.5, color: 'var(--t-muted, #475569)'}}>
                ตัวแปร เลขอ้างอิง ปีงบประมาณ ลำดับวันที่ และยอดเงินในทุกฉบับสอดคล้องกันเรียบร้อยแล้ว
              </span>
            </div>
          ) : filteredIssues.length === 0 ? (
            <div className="cf-empty">ไม่พบรายการในหมวดที่เลือก</div>
          ) : (
            <div style={{display: 'flex', flexDirection: 'column', gap: 8}}>
              {filteredIssues.map(issue => {
                const isErr = issue.severity === 'ERROR';
                const accent = isErr ? '#dc2626' : '#d97706';
                return (
                  <div
                    key={issue.id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 9,
                      background: 'var(--t-canvas, #f2f4f7)',
                      border: '1px solid #d5dce4',
                      borderLeft: `4px solid ${accent}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap'}}>
                        {isErr ? (
                          <AlertCircle size={15} strokeWidth={1.75} color={accent} />
                        ) : (
                          <AlertTriangle size={15} strokeWidth={1.75} color={accent} />
                        )}
                        <span
                          className="cf-badge"
                          style={{
                            fontSize: 11,
                            background: isErr ? '#fee2e2' : '#fef3c7',
                            color: isErr ? '#991b1b' : '#92400e',
                          }}
                        >
                          {CODE_LABELS[issue.code]}
                        </span>
                        {issue.docTitle && (
                          <span style={{fontSize: 12, fontWeight: 600, color: 'var(--t-ink, #334155)'}}>
                            {issue.docTitle}
                          </span>
                        )}
                      </div>
                      {issue.snippet && (
                        <code
                          style={{
                            fontSize: 11,
                            padding: '2px 6px',
                            borderRadius: 5,
                            background: 'var(--t-surface, #ffffff)',
                            border: '1px solid #cbd5e1',
                            color: 'var(--t-ink, #1e293b)',
                          }}
                        >
                          {issue.snippet}
                        </code>
                      )}
                    </div>

                    <div style={{fontSize: 13, color: 'var(--t-ink, #0f172a)', fontWeight: 500}}>
                      {issue.messageTh}
                    </div>
                    <div style={{fontSize: 12, color: 'var(--t-muted, #475569)'}}>{issue.suggestedFix}</div>

                    <div style={{display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2}}>
                      {issue.varKey && onOpenVariables && (
                        <button
                          type="button"
                          className="cf-btn cf-btn-xs cf-btn-primary"
                          onClick={() => {
                            onOpenVariables();
                            onClose();
                          }}
                        >
                          <SlidersHorizontal size={12} strokeWidth={1.75} />
                          ไปกรอกตัวแปรกลาง
                        </button>
                      )}
                      {issue.itemId && onJumpToItem && (
                        <button
                          type="button"
                          className="cf-btn cf-btn-xs"
                          onClick={() => {
                            onJumpToItem(issue.itemId!);
                            onClose();
                          }}
                        >
                          <Eye size={12} strokeWidth={1.75} />
                          ดูในลายแทง
                        </button>
                      )}
                      {issue.documentId && onOpenCoreDocument && (
                        <button
                          type="button"
                          className="cf-btn cf-btn-xs"
                          onClick={() => {
                            onOpenCoreDocument(issue.documentId!);
                            onClose();
                          }}
                        >
                          <ExternalLink size={12} strokeWidth={1.75} />
                          เปิดแก้ไขเอกสาร
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="cf-modal-foot">
          <button type="button" className="cf-btn cf-btn-primary" onClick={onClose}>
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
