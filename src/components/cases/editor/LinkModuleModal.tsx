'use client';
import {useMemo, useState} from 'react';
import {BookOpen, FileSpreadsheet, Link2, Plus, Search, X} from 'lucide-react';
import type {CaseStage, LinkedModuleTarget} from '@/lib/cases/types';
import type {
  AvailableAssetLoanLink,
  AvailableCircularProcurementLink,
  AvailableInventoryReqLink,
  AvailableLegalLink,
  AvailableProcurementLink,
} from '../client-api';

interface Props {
  stages: CaseStage[];
  initialStageId: string;
  availableProcurement: AvailableProcurementLink[];
  availableCircularProcurement: AvailableCircularProcurementLink[];
  availableRequisitions: AvailableInventoryReqLink[];
  availableAssetLoans: AvailableAssetLoanLink[];
  availableLegalDocs: AvailableLegalLink[];
  alreadyLinkedTargets?: ReadonlySet<string>;
  onCreateCircular?: (
    stageId: string,
    circularType: 'W804' | 'W119_TABLE1' | 'W119_TABLE2',
  ) => void;
  onCreateProcurement?: (
    stageId: string,
    procurementType: 'BUY' | 'HIRE' | 'RENT',
  ) => void;
  onLink: (selection: {
    stageId: string;
    targetModule: LinkedModuleTarget;
    targetId: string;
    title: string;
    includePdfInBinder: boolean;
  }) => void;
  onClose: () => void;
}

export function LinkModuleModal({
  stages,
  initialStageId,
  availableProcurement,
  availableCircularProcurement,
  availableRequisitions,
  availableAssetLoans,
  availableLegalDocs,
  alreadyLinkedTargets,
  onCreateCircular,
  onCreateProcurement,
  onLink,
  onClose,
}: Props) {
  const [tab, setTab] = useState<LinkedModuleTarget>('PROCUREMENT_CIRCULAR');
  const [stageId, setStageId] = useState(initialStageId || stages[0]?.id || '');
  const [search, setSearch] = useState('');
  const [includePdfInBinder, setIncludePdfInBinder] = useState(true);

  const q = search.trim().toLowerCase();

  const filteredCircular = useMemo(
    () =>
      availableCircularProcurement.filter(c =>
        [c.title, c.shortCode, c.vendorName, c.paymentModeLabel, String(c.fiscalYearBE)]
          .join(' ')
          .toLowerCase()
          .includes(q),
      ),
    [availableCircularProcurement, q],
  );

  const filteredProc = useMemo(
    () =>
      availableProcurement.filter(p =>
        [p.title, p.poNumber, p.vendorName, String(p.fiscalYearBE)].join(' ').toLowerCase().includes(q),
      ),
    [availableProcurement, q],
  );

  const filteredReq = useMemo(
    () =>
      availableRequisitions.filter(r =>
        [r.runningNo, r.requesterName, r.purpose, String(r.fiscalYearBE)].join(' ').toLowerCase().includes(q),
      ),
    [availableRequisitions, q],
  );

  const filteredLoans = useMemo(
    () =>
      availableAssetLoans.filter(l =>
        [l.runningNo, l.borrowerName, l.assetName, String(l.fiscalYearBE)].join(' ').toLowerCase().includes(q),
      ),
    [availableAssetLoans, q],
  );

  const filteredLegal = useMemo(
    () =>
      availableLegalDocs.filter(law =>
        [law.title, law.category, law.year, law.section, law.fileName ?? '']
          .join(' ')
          .toLowerCase()
          .includes(q),
      ),
    [availableLegalDocs, q],
  );

  return (
    <div className="cf-modal-backdrop" role="dialog" aria-modal="true" aria-label="ผูกงานจัดซื้อจัดจ้างหรือพัสดุ">
      <div className="cf-modal">
        <div className="cf-modal-head">
          <h2>
            <Link2 size={18} style={{display: 'inline', marginRight: 6}} />
            ผูกงาน / ระเบียบกฎหมายเข้าแฟ้ม
          </h2>
          <button type="button" className="cf-btn cf-btn-sm" onClick={onClose} aria-label="ปิดหน้าต่าง">
            <X size={16} />
          </button>
        </div>

        <div className="cf-modal-body">
          <div className="cf-form-grid">
            <div className="cf-field">
              <label htmlFor="cf-link-stage">รอบเสนอเซ็นปลายทาง</label>
              <select id="cf-link-stage" value={stageId} onChange={e => setStageId(e.target.value)}>
                {stages.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="cf-field">
              <label htmlFor="cf-link-search">ค้นหารายการ</label>
              <div style={{position: 'relative'}}>
                <Search size={14} style={{position: 'absolute', left: 10, top: 10, color: '#64748b'}} />
                <input
                  id="cf-link-search"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="พิมพ์ชื่อโครงการ เลขที่หนังสือ ระเบียบ หรือปี พ.ศ...."
                  style={{paddingLeft: 30}}
                />
              </div>
            </div>
          </div>

          <label className="cf-check-row">
            <input
              type="checkbox"
              checked={includePdfInBinder}
              onChange={e => setIncludePdfInBinder(e.target.checked)}
            />
            <span>รวมไฟล์ PDF ของงานที่ผูกไว้เข้าเล่มพิมพ์อัตโนมัติ</span>
          </label>

          <div className="cf-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'PROCUREMENT_CIRCULAR'}
              className={`cf-tab ${tab === 'PROCUREMENT_CIRCULAR' ? 'is-active' : ''}`}
              onClick={() => setTab('PROCUREMENT_CIRCULAR')}
            >
              <FileSpreadsheet size={13} strokeWidth={1.75} style={{display: 'inline', marginRight: 4}} />
              ว 804 / ว 119 ({availableCircularProcurement.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'PROCUREMENT'}
              className={`cf-tab ${tab === 'PROCUREMENT' ? 'is-active' : ''}`}
              onClick={() => setTab('PROCUREMENT')}
            >
              จัดซื้อ / จ้าง / เช่า ({availableProcurement.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'INVENTORY_REQUISITION'}
              className={`cf-tab ${tab === 'INVENTORY_REQUISITION' ? 'is-active' : ''}`}
              onClick={() => setTab('INVENTORY_REQUISITION')}
            >
              ใบเบิกพัสดุ ({availableRequisitions.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'INVENTORY_ASSET_LOAN'}
              className={`cf-tab ${tab === 'INVENTORY_ASSET_LOAN' ? 'is-active' : ''}`}
              onClick={() => setTab('INVENTORY_ASSET_LOAN')}
            >
              ใบยืมครุภัณฑ์ ({availableAssetLoans.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'LEGAL_DOCUMENT'}
              className={`cf-tab ${tab === 'LEGAL_DOCUMENT' ? 'is-active' : ''}`}
              onClick={() => setTab('LEGAL_DOCUMENT')}
            >
              <BookOpen size={13} style={{display: 'inline', marginRight: 4}} />
              คลังกฎหมาย ({availableLegalDocs.length})
            </button>
          </div>

          <div style={{display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 340, overflow: 'auto'}}>
            {tab === 'PROCUREMENT_CIRCULAR' && (
              <>
                {onCreateCircular && (
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 6,
                      padding: '8px 10px',
                      borderRadius: 9,
                      background: 'var(--t-surface-subtle, #F2F4F7)',
                      border: '1px solid var(--t-border-strong, #CBD5E1)',
                    }}
                  >
                    <span style={{fontSize: '0.8rem', fontWeight: 700, color: 'var(--t-ink, #0F172A)', marginRight: 4}}>
                      สร้างใหม่และผูกเข้าแฟ้ม:
                    </span>
                    <button
                      type="button"
                      className="cf-btn cf-btn-primary cf-btn-sm"
                      onClick={() => onCreateCircular(stageId, 'W804')}
                    >
                      <Plus size={13} strokeWidth={1.75} />
                      ว 804
                    </button>
                    <button
                      type="button"
                      className="cf-btn cf-btn-sm"
                      onClick={() => onCreateCircular(stageId, 'W119_TABLE1')}
                    >
                      <Plus size={13} strokeWidth={1.75} />
                      ว 119 ตาราง 1
                    </button>
                    <button
                      type="button"
                      className="cf-btn cf-btn-sm"
                      onClick={() => onCreateCircular(stageId, 'W119_TABLE2')}
                    >
                      <Plus size={13} strokeWidth={1.75} />
                      ว 119 ตาราง 2
                    </button>
                  </div>
                )}

                {filteredCircular.length === 0 ? (
                  <div className="cf-empty">ยังไม่มีชุดเอกสาร ว 804 / ว 119 ในระบบ</div>
                ) : (
                  filteredCircular.map(c => {
                    const isLinked = alreadyLinkedTargets?.has(`PROCUREMENT_CIRCULAR:${c.id}`) ?? false;
                    return (
                      <div
                        key={c.id}
                        style={{
                          border: '1px solid #dbe4f0',
                          borderRadius: 10,
                          padding: '10px 12px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 10,
                        }}
                      >
                        <div style={{minWidth: 0}}>
                          <div style={{display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap'}}>
                            <span
                              style={{
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                padding: '1px 7px',
                                borderRadius: 999,
                                background:
                                  c.circularType === 'W804'
                                    ? '#EFF6FF'
                                    : c.circularType === 'W119_TABLE1'
                                      ? '#FFFBEB'
                                      : '#ECFDF5',
                                color:
                                  c.circularType === 'W804'
                                    ? '#1D4ED8'
                                    : c.circularType === 'W119_TABLE1'
                                      ? '#B45309'
                                      : '#047857',
                              }}
                            >
                              {c.shortCode}
                            </span>
                            <span style={{fontWeight: 700, fontSize: '0.9rem'}}>{c.title}</span>
                          </div>
                          <div
                            style={{
                              fontSize: '0.8rem',
                              color: '#475569',
                              marginTop: 2,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            ผู้ขาย: {c.vendorName || '-'} · ปีงบ {c.fiscalYearBE} ·{' '}
                            <strong>
                              {c.grandTotal.toLocaleString('en-US', {minimumFractionDigits: 2})} บาท
                            </strong>
                            {c.date ? ` · วันที่ ${c.date}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isLinked}
                          className={`cf-btn cf-btn-sm ${isLinked ? '' : 'cf-btn-primary'}`}
                          style={{flexShrink: 0}}
                          onClick={() =>
                            onLink({
                              stageId,
                              targetModule: 'PROCUREMENT_CIRCULAR',
                              targetId: c.id,
                              title: c.title,
                              includePdfInBinder,
                            })
                          }
                        >
                          {isLinked ? 'ผูกในแฟ้มแล้ว' : 'ผูกเข้าแฟ้ม'}
                        </button>
                      </div>
                    );
                  })
                )}
              </>
            )}

            {tab === 'PROCUREMENT' && (
              <>
                {onCreateProcurement && (
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 6,
                      padding: '8px 10px',
                      borderRadius: 9,
                      background: 'var(--t-surface-subtle, #F2F4F7)',
                      border: '1px solid var(--t-border-strong, #CBD5E1)',
                    }}
                  >
                    <span style={{fontSize: '0.8rem', fontWeight: 700, color: 'var(--t-ink, #0F172A)', marginRight: 4}}>
                      สร้างใหม่และผูกเข้าแฟ้ม:
                    </span>
                    <button
                      type="button"
                      className="cf-btn cf-btn-primary cf-btn-sm"
                      onClick={() => onCreateProcurement(stageId, 'BUY')}
                    >
                      <Plus size={13} strokeWidth={1.75} />
                      จัดซื้อ
                    </button>
                    <button
                      type="button"
                      className="cf-btn cf-btn-sm"
                      onClick={() => onCreateProcurement(stageId, 'HIRE')}
                    >
                      <Plus size={13} strokeWidth={1.75} />
                      จัดจ้าง
                    </button>
                    <button
                      type="button"
                      className="cf-btn cf-btn-sm"
                      onClick={() => onCreateProcurement(stageId, 'RENT')}
                    >
                      <Plus size={13} strokeWidth={1.75} />
                      จัดเช่า
                    </button>
                  </div>
                )}

                {filteredProc.length === 0 ? (
                  <div className="cf-empty">ไม่พบงานจัดซื้อ / จัดจ้าง / จัดเช่าในระบบ</div>
                ) : (
                  filteredProc.map(p => {
                    const isLinked = alreadyLinkedTargets?.has(`PROCUREMENT:${p.id}`) ?? false;
                    const typeBadge =
                      p.procurementType === 'HIRE'
                        ? {label: 'จัดจ้าง', bg: 'var(--t-info-bg, #EFF6FF)', color: 'var(--t-info-text, #1D4ED8)'}
                        : p.procurementType === 'RENT'
                          ? {label: 'จัดเช่า', bg: 'var(--t-warn-bg, #FFFBEB)', color: 'var(--t-warn-text, #B45309)'}
                          : {label: 'จัดซื้อ', bg: 'var(--t-ok-bg, #ECFDF5)', color: 'var(--t-ok-text, #047857)'};
                    return (
                      <div
                        key={p.id}
                        style={{
                          border: '1px solid var(--t-border, #dbe4f0)',
                          borderRadius: 10,
                          padding: '10px 12px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 10,
                        }}
                      >
                        <div style={{minWidth: 0}}>
                          <div style={{display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap'}}>
                            <span
                              style={{
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                padding: '1px 7px',
                                borderRadius: 999,
                                background: typeBadge.bg,
                                color: typeBadge.color,
                              }}
                            >
                              {typeBadge.label}
                            </span>
                            <span style={{fontWeight: 700, fontSize: '0.9rem'}}>{p.title}</span>
                          </div>
                          <div
                            style={{
                              fontSize: '0.8rem',
                              color: 'var(--t-muted, #475569)',
                              marginTop: 2,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            เลขที่สั่ง: {p.poNumber || 'รอออกเลข'} · ผู้ขาย: {p.vendorName || '-'} · ปีงบ {p.fiscalYearBE} ·{' '}
                            <strong>{p.grandTotal.toLocaleString('en-US', {minimumFractionDigits: 2})} บาท</strong> ({p.methodLabel})
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isLinked}
                          className={`cf-btn cf-btn-sm ${isLinked ? '' : 'cf-btn-primary'}`}
                          style={{flexShrink: 0}}
                          onClick={() =>
                            onLink({
                              stageId,
                              targetModule: 'PROCUREMENT',
                              targetId: p.id,
                              title: p.title,
                              includePdfInBinder,
                            })
                          }
                        >
                          {isLinked ? 'ผูกในแฟ้มแล้ว' : 'ผูกเข้าแฟ้ม'}
                        </button>
                      </div>
                    );
                  })
                )}
              </>
            )}

            {tab === 'INVENTORY_REQUISITION' &&
              (filteredReq.length === 0 ? (
                <div className="cf-empty">ไม่พบใบเบิกพัสดุในคลัง FIFO</div>
              ) : (
                filteredReq.map(r => (
                  <div
                    key={r.id}
                    style={{
                      border: '1px solid #dbe4f0',
                      borderRadius: 10,
                      padding: '10px 12px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={{fontWeight: 700, fontSize: '0.9rem'}}>
                        ใบเบิกที่ {r.runningNo}/{r.fiscalYearBE} · {r.purpose}
                      </div>
                      <div style={{fontSize: '0.8rem', color: '#475569'}}>
                        ผู้เบิก: {r.requesterName} · มูลค่า {r.totalValue.toLocaleString('th-TH', {minimumFractionDigits: 2})} บาท · สถานะ: {r.status}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="cf-btn cf-btn-primary cf-btn-sm"
                      onClick={() =>
                        onLink({
                          stageId,
                          targetModule: 'INVENTORY_REQUISITION',
                          targetId: r.id,
                          title: `ใบเบิกพัสดุ ${r.runningNo}/${r.fiscalYearBE} (${r.purpose})`,
                          includePdfInBinder,
                        })
                      }
                    >
                      ผูกเข้าแฟ้ม
                    </button>
                  </div>
                ))
              ))}

            {tab === 'INVENTORY_ASSET_LOAN' &&
              (filteredLoans.length === 0 ? (
                <div className="cf-empty">ไม่พบใบยืมครุภัณฑ์ในทะเบียน</div>
              ) : (
                filteredLoans.map(l => (
                  <div
                    key={l.id}
                    style={{
                      border: '1px solid #dbe4f0',
                      borderRadius: 10,
                      padding: '10px 12px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={{fontWeight: 700, fontSize: '0.9rem'}}>
                        ใบยืมที่ {l.runningNo}/{l.fiscalYearBE} · {l.assetName}
                      </div>
                      <div style={{fontSize: '0.8rem', color: '#475569'}}>
                        ผู้ยืม: {l.borrowerName} · สถานะ: {l.status}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="cf-btn cf-btn-primary cf-btn-sm"
                      onClick={() =>
                        onLink({
                          stageId,
                          targetModule: 'INVENTORY_ASSET_LOAN',
                          targetId: l.id,
                          title: `ใบยืมครุภัณฑ์ ${l.runningNo}/${l.fiscalYearBE} (${l.assetName})`,
                          includePdfInBinder,
                        })
                      }
                    >
                      ผูกเข้าแฟ้ม
                    </button>
                  </div>
                ))
              ))}

            {tab === 'LEGAL_DOCUMENT' &&
              (filteredLegal.length === 0 ? (
                <div className="cf-empty">ไม่พบระเบียบหรือหนังสือเวียนในคลังกฎหมาย</div>
              ) : (
                filteredLegal.map(law => (
                  <div
                    key={law.id}
                    style={{
                      border: '1px solid #dbe4f0',
                      borderRadius: 10,
                      padding: '10px 12px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <div style={{minWidth: 0}}>
                      <div style={{fontWeight: 700, fontSize: '0.9rem'}}>{law.title}</div>
                      <div style={{fontSize: '0.8rem', color: '#475569'}}>
                        หมวด: {law.category}
                        {law.year ? ` · พ.ศ. ${law.year}` : ''}
                        {law.section ? ` · ${law.section}` : ''} ·{' '}
                        <span
                          style={{
                            color: law.hasFile ? '#15803d' : '#94a3b8',
                            fontWeight: law.hasFile ? 600 : 400,
                          }}
                        >
                          {law.hasFile ? 'มีไฟล์ PDF แนบพร้อมรวมเล่ม' : 'ยังไม่มีไฟล์ PDF'}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="cf-btn cf-btn-primary cf-btn-sm"
                      style={{flexShrink: 0}}
                      onClick={() =>
                        onLink({
                          stageId,
                          targetModule: 'LEGAL_DOCUMENT',
                          targetId: law.id,
                          title: law.title,
                          includePdfInBinder: includePdfInBinder && law.hasFile,
                        })
                      }
                    >
                      ดึงเข้าแฟ้ม
                    </button>
                  </div>
                ))
              ))}
          </div>
        </div>

        <div className="cf-modal-foot">
          <button type="button" className="cf-btn" onClick={onClose}>
            ปิด
          </button>
        </div>
      </div>
    </div>
  );
}
