'use client';

import {useMemo, useState} from 'react';
import {
  AlignLeft,
  ChevronDown,
  ChevronUp,
  FilePlus2,
  FileText,
  Pencil,
  Plus,
  Scale,
  Table2,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {TableBuilderModal} from '@/components/table-builder-modal';
import {
  findCustomTableTokens,
  serializeCustomTableToken,
  type CustomTable,
  type CustomTableCell,
} from '@/lib/custom-table';
import {formatMayorTitle} from '@/lib/mayor-title';
import {getProcurementTerms} from '@/lib/procurement/calculations';
import {toThaiBahtText, toThaiDigits} from '@/lib/procurement/formatting';
import {
  buildDoc01FactsText,
  DOC1_REGULATION_PRESETS,
} from '@/lib/procurement/templates/docs/doc01-approve-principle';
import {formAmounts, money, type EditorProps} from '../fields';

type Doc1Tab = 'facts' | 'regulations' | 'opinions' | 'table';

function buildTableFromProcurementItems(
  items: EditorProps['record']['caseInput']['items'],
  lineTotals: number[],
  grandTotal: number,
): CustomTable {
  const header: CustomTableCell[] = [
    {text: 'ลำดับที่', align: 'center', bold: true},
    {text: 'รายการ', align: 'center', bold: true},
    {text: 'จำนวน (หน่วย)', align: 'center', bold: true},
    {text: 'ราคา (บาท)', align: 'center', bold: true},
    {text: 'จำนวนเงิน (บาท)', align: 'center', bold: true},
  ];
  const bodyRows: CustomTableCell[][] = items.flatMap((item, idx) => [
    [
      {text: toThaiDigits(idx + 1), align: 'center'},
      {text: item.description || `รายการที่ ${toThaiDigits(idx + 1)}`, align: 'left'},
      {text: `${toThaiDigits(item.quantity)} ${item.unit}`, align: 'center'},
      {text: item.pricingMode === 'LUMP_SUM' ? '-' : toThaiDigits(money(item.unitPrice)), align: 'right'},
      {text: toThaiDigits(money(lineTotals[idx] ?? (item.pricingMode === 'LUMP_SUM' ? (item.lumpSumTotal ?? 0) : item.quantity * item.unitPrice))), align: 'right'},
    ],
    ...(() => {
      const grouped: string[] = [];
      for (const raw of item.subItems ?? []) {
        const isNested = /^\s{2,}|\t/.test(raw);
        const clean = raw.trim();
        if (!clean) continue;
        const formatted = isNested
          ? `\u00A0\u00A0\u00A0\u00A0- ${clean.replace(/^[-•–—]\s*/, '')}`
          : /^(?:[-•–—]|[๐-๙0-9]+[.)]|\([๐-๙0-9]+\))/.test(clean)
            ? clean
            : `- ${clean}`;
        if (isNested && grouped.length > 0) grouped[grouped.length - 1] += `\n${formatted}`;
        else grouped.push(formatted);
      }
      return grouped.map((textVal): CustomTableCell[] => [
        {text: '', align: 'center'},
        {text: textVal, align: 'left'},
        {text: '', align: 'center'},
        {text: '', align: 'right'},
        {text: '', align: 'right'},
      ]);
    })(),
  ]);
  const totalRow: CustomTableCell[] = [
    {text: 'รวมเป็นเงิน', colSpan: 2, align: 'right', bold: true},
    {text: '', hidden: true},
    {text: toThaiBahtText(grandTotal), colSpan: 2, align: 'center', bold: true},
    {text: '', hidden: true},
    {text: toThaiDigits(money(grandTotal)), align: 'right', bold: true},
  ];
  return {
    widthPct: 100,
    align: 'center',
    fontPt: 15,
    compact: true,
    bordered: true,
    headerRow: true,
    colWidths: [10, 44, 16, 15, 15],
    rows: [header, ...bodyRows, totalRow],
  };
}

export function Doc1ConfigPanel({record, update}: Pick<EditorProps, 'record' | 'update'>) {
  const d = record.caseInput;
  const cfg = d.doc1Config ?? {};
  const totals = formAmounts(d.items, d.vendor.isVatRegistered);

  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<Doc1Tab>('facts');
  const [customReg, setCustomReg] = useState('');
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [editingTableIndex, setEditingTableIndex] = useState<number | null>(null);

  const selectedRegs =
    cfg.regulations && cfg.regulations.length > 0 ? cfg.regulations : [DOC1_REGULATION_PRESETS[0]];
  const attachBody = cfg.attachmentTableBody ?? '';
  const customTables = useMemo(() => findCustomTableTokens(attachBody), [attachBody]);

  const patchDoc1 = (fn: (next: NonNullable<typeof d.doc1Config>) => void) =>
    update(n => {
      if (!n.caseInput.doc1Config) n.caseInput.doc1Config = {};
      fn(n.caseInput.doc1Config);
    });

  function toggleRegulation(reg: string, checked: boolean) {
    patchDoc1(next => {
      const current =
        next.regulations && next.regulations.length > 0
          ? [...next.regulations]
          : [DOC1_REGULATION_PRESETS[0]];
      if (checked) {
        if (!current.includes(reg)) current.push(reg);
      } else {
        const filtered = current.filter(item => item !== reg);
        next.regulations = filtered.length > 0 ? filtered : [DOC1_REGULATION_PRESETS[0]];
        return;
      }
      next.regulations = current;
    });
  }

  function addCustomRegulation() {
    const trimmed = customReg.trim();
    if (!trimmed) return;
    patchDoc1(next => {
      const current =
        next.regulations && next.regulations.length > 0
          ? [...next.regulations]
          : [DOC1_REGULATION_PRESETS[0]];
      if (!current.includes(trimmed)) current.push(trimmed);
      next.regulations = current;
    });
    setCustomReg('');
  }

  function handleSaveTable(table: CustomTable) {
    const token = serializeCustomTableToken(table);
    patchDoc1(next => {
      const prev = next.attachmentTableBody ?? '';
      if (editingTableIndex !== null && customTables[editingTableIndex]) {
        const target = customTables[editingTableIndex];
        next.attachmentTableBody = prev.slice(0, target.start) + token + prev.slice(target.end);
      } else {
        next.attachmentTableBody = prev.trim() ? `${prev.trim()}\n${token}` : token;
      }
    });
    setTableModalOpen(false);
    setEditingTableIndex(null);
  }

  function generateStarterTableFromItems() {
    const table = buildTableFromProcurementItems(d.items, totals.lineTotals, totals.grandTotal);
    const token = serializeCustomTableToken(table);
    patchDoc1(next => {
      next.enableAttachmentTable = true;
      if (!next.attachmentTitle?.trim()) next.attachmentTitle = 'รายละเอียดแนบท้ายค่าใช้จ่าย';
      if (!next.attachmentSubtitle?.trim()) {
        next.attachmentSubtitle =
          d.budgetLine.projectItemName?.trim() || d.projectTitleShort?.trim() || '';
      }
      if (!next.attachmentNote?.trim()) {
        next.attachmentNote = 'หมายเหตุ : ทุกรายการสามารถถัวเฉลี่ยกันได้ตามความเป็นจริง';
      }
      next.attachmentTableBody = token;
    });
  }

  const factsCustomized = Boolean(
    cfg.factsIntro?.trim() || cfg.factsClosing?.trim() || cfg.extraFacts?.trim(),
  );
  const regsCustomized = selectedRegs.length > 1 || Boolean(cfg.includeW119Proposal);
  const opinionsCustomized = Boolean(cfg.showApprovalOpinions);
  const tableCustomized = Boolean(cfg.enableAttachmentTable);
  const extraCount = [factsCustomized, regsCustomized, opinionsCustomized, tableCustomized].filter(Boolean).length;

  const terms = getProcurementTerms(d.procurementType);
  const division = record.agency.divisionName;
  const previewTitle = d.projectTitleShort?.trim() || d.budgetLine.categoryType || '(ชื่อเรื่องย่อ)';
  const subCount = d.items.reduce((n, it) => n + (it.subItems?.filter(s => s.trim()).length ?? 0), 0);
  const totalDescChars = d.items.reduce(
    (n, it) => n + [...it.description].length + (it.subItems ?? []).reduce((m, s) => m + [...s].length, 0),
    0,
  );
  const autoNeedsAttach = d.items.length > 3 || subCount > 0 || totalDescChars > 240;
  const itemsPlacement = cfg.itemsPlacement ?? 'AUTO';
  const doc1Override = d.docItemDisplayOverrides?.['1'] ?? 'INHERIT';
  const doc1EffectiveAllItems =
    doc1Override === 'ALL_ITEMS_NUMBERED' || doc1Override === 'ALL_ITEMS_TABLE'
      ? true
      : doc1Override === 'COUNT_ONLY'
        ? false
        : d.itemDetailScope === 'ALL_ITEMS';
  const effectiveDoc1Attached =
    Boolean(cfg.enableAttachmentTable) ||
    (doc1EffectiveAllItems &&
      (itemsPlacement === 'ATTACHED' || (itemsPlacement === 'AUTO' && autoNeedsAttach)));
  const factsPreview = buildDoc01FactsText({
    divisionName: division,
    actionVerb: terms.actionVerb,
    title: previewTitle,
    countText: toThaiDigits(d.items.length),
    factsIntro: cfg.factsIntro,
    factsClosing: cfg.factsClosing,
    hasAttachTable: effectiveDoc1Attached,
    allItemsScope: doc1EffectiveAllItems && !effectiveDoc1Attached,
  });
  const closingPresets = [
    `เพื่อใช้ในการปฏิบัติงานราชการภายในสำนักงาน${division}`,
    'เพื่อเป็นค่าใช้จ่ายในการจัดโครงการดังกล่าวให้เป็นไปตามวัตถุประสงค์ต่อไป',
    `เพื่อใช้ในการจัดกิจกรรมและให้บริการประชาชนของ${division}`,
  ];

  const tabs: Array<{id: Doc1Tab; label: string; icon: typeof AlignLeft; activeDot: boolean}> = [
    {id: 'facts', label: 'ข้อเท็จจริง', icon: AlignLeft, activeDot: factsCustomized},
    {id: 'regulations', label: 'ระเบียบ / ข้อเสนอ', icon: Scale, activeDot: regsCustomized},
    {id: 'opinions', label: 'ช่องความเห็น', icon: UserCheck, activeDot: opinionsCustomized},
    {id: 'table', label: 'ตารางแนบท้าย', icon: Table2, activeDot: tableCustomized},
  ];

  const approvalPreview = [
    {
      heading: 'ความเห็นของหัวหน้าเจ้าหน้าที่',
      name: d.signatories.divisionDirector.fullName || 'ยังไม่ได้ระบุชื่อ',
      position: d.signatories.divisionDirector.position || 'ผู้อำนวยการกอง',
    },
    {
      heading: 'ความเห็นของปลัดเทศบาล',
      name: d.signatories.municipalClerk.fullName || 'ยังไม่ได้ระบุชื่อ',
      position: d.signatories.municipalClerk.position || 'ปลัดเทศบาล',
    },
    {
      heading: `ความเห็นของ${formatMayorTitle(record.agency.municipalityName)}`,
      name: d.signatories.mayor.fullName || 'ยังไม่ได้ระบุชื่อ',
      position: d.signatories.mayor.position || formatMayorTitle(record.agency.municipalityName),
    },
  ];

  return (
    <div className="pw-doc1-card">
      <button
        type="button"
        className="pw-doc1-head"
        aria-expanded={open}
        onClick={() => setOpen(v => !v)}
      >
        <div className="pw-doc1-head-left">
          <span className="pw-doc1-badge-icon" aria-hidden="true">
            <FileText size={16} strokeWidth={1.75} />
          </span>
          <div style={{minWidth: 0}}>
            <div className="pw-doc1-title">ปรับแต่งเอกสารข้อ 1 · บันทึกขออนุมัติจัดซื้อ/จัดจ้าง</div>
            <div className="pw-doc1-sub">ข้อเท็จจริง · ข้อระเบียบ · ช่องความเห็นผู้มีอำนาจ · หน้าแนบท้ายตาราง</div>
          </div>
        </div>
        <div className="pw-doc1-head-right">
          {extraCount > 0 && (
            <span className="pw-doc1-count-pill">เปิดใช้ {extraCount} ส่วน</span>
          )}
          {open ? <ChevronUp size={16} strokeWidth={1.75} /> : <ChevronDown size={16} strokeWidth={1.75} />}
        </div>
      </button>

      {open && (
        <div className="pw-doc1-body">
          <div className="pw-doc1-tabs" role="tablist" aria-label="หมวดปรับแต่งเอกสารข้อ 1">
            {tabs.map(({id, label, icon: Icon, activeDot}) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeTab === id}
                className={`pw-doc1-tab${activeTab === id ? ' is-active' : ''}`}
                onClick={() => setActiveTab(id)}
              >
                <Icon size={14} strokeWidth={1.75} />
                <span>{label}</span>
                {activeDot && <span className="pw-doc1-dot" aria-hidden="true" />}
              </button>
            ))}
          </div>

          {activeTab === 'facts' && (
            <div style={{display: 'grid', gap: 10}}>
              <div className="pw-doc1-flow-pill">
                <span>โครงสร้างประโยค:</span>
                <span>เนื่องจาก {division} + [ข้อความนำหน้า]</span>
                <span>→</span>
                <span className="pw-doc1-var-chip">
                  มีความจำเป็นต้อง{terms.actionVerb}{previewTitle} จำนวน {d.items.length} รายการ
                </span>
                <span>→</span>
                <span>[ข้อความปิดท้าย]</span>
              </div>

              <label className="pw-field">
                <span>ข้อความนำหน้า (แทรกก่อน "มีความจำเป็นต้อง...")</span>
                <textarea
                  rows={2}
                  value={cfg.factsIntro ?? ''}
                  placeholder="เว้นว่างได้ หรือพิมพ์เพิ่ม เช่น ได้จัดโครงการ... ในวันที่ ๑๒ - ๑๓ ธันวาคม ๒๕๖๙ ณ ... จึง"
                  onChange={e => patchDoc1(next => { next.factsIntro = e.target.value; })}
                />
              </label>

              <label className="pw-field">
                <span>ข้อความปิดท้าย (แทน "เพื่อใช้ในการปฏิบัติงานราชการภายในสำนักงาน{division}")</span>
                <textarea
                  rows={2}
                  value={cfg.factsClosing ?? ''}
                  placeholder={`เพื่อใช้ในการปฏิบัติงานราชการภายในสำนักงาน${division}`}
                  onChange={e => patchDoc1(next => { next.factsClosing = e.target.value; })}
                />
                <div className="pw-chips" style={{marginTop: 5}} aria-label="ข้อความปิดท้ายสำเร็จรูป">
                  {closingPresets.map(preset => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => patchDoc1(next => { next.factsClosing = preset; })}
                    >
                      {preset.length > 44 ? `${preset.slice(0, 44)}…` : preset}
                    </button>
                  ))}
                </div>
              </label>

              <label className="pw-field">
                <span>ย่อหน้าเพิ่มเติมใน "ข้อเท็จจริง" (ถ้าต้องการขึ้นย่อหน้าใหม่)</span>
                <textarea
                  rows={2}
                  value={cfg.extraFacts ?? ''}
                  placeholder="เว้นว่างได้ หรือพิมพ์รายละเอียดเพิ่มเติมเป็นอีกย่อหน้าหนึ่ง..."
                  onChange={e => patchDoc1(next => { next.extraFacts = e.target.value; })}
                />
              </label>

              <div className="pw-grid">
                <label className="pw-field">
                  <span>รูปแบบการแสดงรายการในเอกสารข้อ 1</span>
                  <select
                    aria-label="รูปแบบการแสดงรายการในเอกสารข้อ 1"
                    value={doc1Override}
                    onChange={e => {
                      const nextVal = e.target.value as 'INHERIT' | 'COUNT_ONLY' | 'ALL_ITEMS_NUMBERED' | 'ALL_ITEMS_TABLE';
                      update(n => {
                        const cur = {...(n.caseInput.docItemDisplayOverrides ?? {})};
                        if (nextVal === 'INHERIT') delete cur['1'];
                        else cur['1'] = nextVal;
                        n.caseInput.docItemDisplayOverrides = Object.keys(cur).length ? cur : undefined;
                      });
                    }}
                  >
                    <option value="INHERIT">
                      ตามค่าหลักทั้งชุด ({d.itemDetailScope === 'COUNT_ONLY' ? 'เฉพาะจำนวนรวม' : d.itemListStyle === 'TABLE' ? 'รายการทั้งหมด · ตาราง' : 'รายการทั้งหมด · เป็นข้อ'})
                    </option>
                    <option value="ALL_ITEMS_TABLE">แสดงรายการทั้งหมด · แบบตาราง</option>
                    <option value="ALL_ITEMS_NUMBERED">แสดงรายการทั้งหมด · แบบข้อ (รายการที่ ๑, ๒, ...)</option>
                    <option value="COUNT_ONLY">แสดงเฉพาะจำนวนรวม (เช่น จำนวน {d.items.length} รายการ)</option>
                  </select>
                </label>

                <label className="pw-field">
                  <span>ตำแหน่งตาราง / รายการสินค้าในเอกสารข้อ 1</span>
                  <select
                    aria-label="ตำแหน่งตารางรายการในเอกสารข้อ 1"
                    value={itemsPlacement}
                    onChange={e =>
                      patchDoc1(next => {
                        next.itemsPlacement = e.target.value as 'AUTO' | 'INLINE' | 'ATTACHED';
                      })
                    }
                  >
                    <option value="AUTO">
                      อัตโนมัติ ({autoNeedsAttach ? 'งานนี้เนื้อหายาว/มีข้อย่อย → แยกเป็นเอกสารแนบท้าย' : 'งานนี้เนื้อหาสั้น → แสดงในข้อเท็จจริง'})
                    </option>
                    <option value="ATTACHED">แยกเป็นหน้าเอกสารแนบท้าย (ต่อจากลายเซ็น/ช่องความเห็น)</option>
                    <option value="INLINE">แสดงในหัวข้อ "ข้อเท็จจริง" โดยตรง</option>
                  </select>
                </label>
              </div>

              <div className="pw-doc1-preview">
                <span className="pw-doc1-preview-label">ตัวอย่างประโยค "ข้อเท็จจริง" ที่จะแสดงในเอกสารข้อ 1</span>
                {factsPreview}
              </div>
            </div>
          )}

          {activeTab === 'regulations' && (
            <div style={{display: 'grid', gap: 10}}>
              <div style={{display: 'grid', gap: 6}}>
                {DOC1_REGULATION_PRESETS.map((reg, idx) => {
                  const checked = selectedRegs.includes(reg);
                  return (
                    <label
                      key={idx}
                      className={`pw-doc1-check-card${checked ? ' is-checked' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={e => toggleRegulation(reg, e.target.checked)}
                      />
                      <span>{reg}</span>
                    </label>
                  );
                })}

                {selectedRegs
                  .filter(r => !(DOC1_REGULATION_PRESETS as readonly string[]).includes(r))
                  .map((reg, idx) => (
                    <div
                      key={`custom-${idx}`}
                      className="pw-doc1-check-card is-checked"
                      style={{justifyContent: 'space-between', alignItems: 'center', cursor: 'default'}}
                    >
                      <span>{reg}</span>
                      <button
                        type="button"
                        className="secondary"
                        aria-label="ลบข้อระเบียบนี้"
                        onClick={() => toggleRegulation(reg, false)}
                        style={{padding: '4px 7px', height: 26}}
                      >
                        <Trash2 size={12} strokeWidth={1.75} />
                      </button>
                    </div>
                  ))}
              </div>

              <div className="pw-row" style={{gap: 6}}>
                <input
                  style={{flex: 1, minWidth: 0}}
                  value={customReg}
                  placeholder="พิมพ์ข้อระเบียบหรือหนังสือสั่งการเพิ่มเติม..."
                  onChange={e => setCustomReg(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomRegulation();
                    }
                  }}
                />
                <button
                  type="button"
                  disabled={!customReg.trim()}
                  onClick={addCustomRegulation}
                  style={{display: 'inline-flex', alignItems: 'center', gap: 4}}
                >
                  <Plus size={13} strokeWidth={1.75} />
                  เพิ่มข้อระเบียบ
                </button>
              </div>

              <label className={`pw-doc1-check-card${cfg.includeW119Proposal ? ' is-checked' : ''}`}>
                <input
                  type="checkbox"
                  checked={Boolean(cfg.includeW119Proposal)}
                  onChange={e => patchDoc1(next => { next.includeW119Proposal = e.target.checked; })}
                />
                <span>
                  เพิ่มหัวข้อ <strong>"กรณีใช้ระเบียบรายงานเกี่ยวกับค่าใช้จ่ายในการบริหารงานของหน่วยงานของรัฐ (ว 119)"</strong> ในข้อพิจารณาและข้อเสนอ
                </span>
              </label>
            </div>
          )}

          {activeTab === 'opinions' && (
            <div style={{display: 'grid', gap: 10}}>
              <label className={`pw-doc1-check-card${cfg.showApprovalOpinions ? ' is-checked' : ''}`}>
                <input
                  type="checkbox"
                  checked={Boolean(cfg.showApprovalOpinions)}
                  onChange={e => patchDoc1(next => { next.showApprovalOpinions = e.target.checked; })}
                />
                <span>
                  แสดงช่องความเห็นผู้มีอำนาจลงความเห็นท้ายบันทึกข้อ 1 (ดึงรายชื่อจากแท็บ 3 · ผู้ลงนาม และปรับเพิ่ม/ลดต่อได้ในหน้าแก้ไขเอกสาร)
                </span>
              </label>

              {cfg.showApprovalOpinions && (
                <div className="pw-doc1-opinions-preview">
                  {approvalPreview.map((slot, idx) => (
                    <div key={idx} className="pw-doc1-opinion-slot">
                      <strong>{idx + 1}. {slot.heading}</strong>
                      <span>{slot.name}</span>
                      <small>{slot.position}</small>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'table' && (
            <div style={{display: 'grid', gap: 10}}>
              <label className={`pw-doc1-check-card${cfg.enableAttachmentTable ? ' is-checked' : ''}`}>
                <input
                  type="checkbox"
                  checked={Boolean(cfg.enableAttachmentTable)}
                  onChange={e =>
                    patchDoc1(next => {
                      next.enableAttachmentTable = e.target.checked;
                      if (e.target.checked && !next.attachmentTitle?.trim()) {
                        next.attachmentTitle = 'รายละเอียดแนบท้ายค่าใช้จ่าย';
                      }
                    })
                  }
                />
                <span>เพิ่มหน้าแนบท้ายแบบตารางขึ้นหน้าใหม่ต่อท้ายบันทึกข้อ 1</span>
              </label>

              {cfg.enableAttachmentTable && (
                <div style={{display: 'grid', gap: 10}}>
                  <div className="pw-grid">
                    <label className="pw-field">
                      <span>หัวเรื่องหน้าแนบท้าย</span>
                      <input
                        value={cfg.attachmentTitle ?? 'รายละเอียดแนบท้ายค่าใช้จ่าย'}
                        onChange={e => patchDoc1(next => { next.attachmentTitle = e.target.value; })}
                      />
                    </label>
                    <label className="pw-field">
                      <span>ชื่อโครงการ / กิจกรรมใต้หัวเรื่อง</span>
                      <input
                        value={cfg.attachmentSubtitle ?? ''}
                        placeholder="เช่น โครงการส่งเสริมพัฒนาศักยภาพเด็กและเยาวชน..."
                        onChange={e => patchDoc1(next => { next.attachmentSubtitle = e.target.value; })}
                      />
                    </label>
                  </div>

                  <div className="pw-row" style={{gap: 8, flexWrap: 'wrap'}}>
                    <button
                      type="button"
                      onClick={generateStarterTableFromItems}
                      style={{display: 'inline-flex', alignItems: 'center', gap: 5}}
                    >
                      <FilePlus2 size={14} strokeWidth={1.75} />
                      ดึงตารางตั้งต้นจากรายการในข้อ 2
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTableIndex(null);
                        setTableModalOpen(true);
                      }}
                      style={{display: 'inline-flex', alignItems: 'center', gap: 5}}
                    >
                      <Table2 size={14} strokeWidth={1.75} />
                      สร้างตารางอิสระ (ผสานเซลล์ / ปรับคอลัมน์)
                    </button>
                    {customTables.map(item => (
                      <button
                        key={item.index}
                        type="button"
                        className="pw-doc1-table-pill"
                        onClick={() => {
                          setEditingTableIndex(item.index);
                          setTableModalOpen(true);
                        }}
                      >
                        <Pencil size={13} strokeWidth={1.75} />
                        แก้ไขตารางที่ {item.index + 1} ({item.table.rows.length} แถว × {item.table.colWidths.length} คอลัมน์)
                      </button>
                    ))}
                  </div>

                  <label className="pw-field">
                    <span>หมายเหตุท้ายตาราง (ถ้ามี)</span>
                    <input
                      value={cfg.attachmentNote ?? ''}
                      placeholder="เช่น หมายเหตุ : ทุกรายการสามารถถัวเฉลี่ยกันได้ตามความเป็นจริง"
                      onChange={e => patchDoc1(next => { next.attachmentNote = e.target.value; })}
                    />
                  </label>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <TableBuilderModal
        open={tableModalOpen}
        initialTable={editingTableIndex !== null ? customTables[editingTableIndex]?.table ?? null : null}
        onClose={() => {
          setTableModalOpen(false);
          setEditingTableIndex(null);
        }}
        onSave={handleSaveTable}
      />
    </div>
  );
}
