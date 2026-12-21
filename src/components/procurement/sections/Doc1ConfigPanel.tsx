'use client';

import {useMemo, useState} from 'react';
import {FilePlus2, Pencil, Plus, Table2, Trash2} from 'lucide-react';
import {TableBuilderModal} from '@/components/table-builder-modal';
import {
  findCustomTableTokens,
  serializeCustomTableToken,
  type CustomTable,
  type CustomTableCell,
} from '@/lib/custom-table';
import {toThaiBahtText, toThaiDigits} from '@/lib/procurement/formatting';
import {DOC1_REGULATION_PRESETS} from '@/lib/procurement/templates/docs/doc01-approve-principle';
import {formAmounts, money, type EditorProps} from '../fields';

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
  const bodyRows: CustomTableCell[][] = items.map((item, idx) => [
    {text: toThaiDigits(idx + 1), align: 'center'},
    {text: item.description || `รายการที่ ${toThaiDigits(idx + 1)}`, align: 'left'},
    {text: `${toThaiDigits(item.quantity)} ${item.unit}`, align: 'center'},
    {text: toThaiDigits(money(item.unitPrice)), align: 'right'},
    {text: toThaiDigits(money(lineTotals[idx] ?? item.quantity * item.unitPrice)), align: 'right'},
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

  const extraCount = [
    cfg.extraFacts?.trim() ? 1 : 0,
    (cfg.regulations?.length ?? 0) > 1 ? 1 : 0,
    cfg.showApprovalOpinions ? 1 : 0,
    cfg.enableAttachmentTable ? 1 : 0,
  ].reduce((a, b) => a + b, 0);

  return (
    <details
      style={{
        marginTop: 12,
        padding: '10px 12px',
        borderRadius: 8,
        border: '1px solid var(--t-border-strong, #CBD5E1)',
        background: 'var(--t-surface-subtle, #F8FAFC)',
      }}
    >
      <summary style={{cursor: 'pointer', fontWeight: 600, fontSize: 13.5, color: 'var(--t-ink, #171717)'}}>
        ตั้งค่าเพิ่มเติมเอกสารข้อ 1 · บันทึกขออนุมัติจัดซื้อ/จัดจ้าง (ข้อเท็จจริง · ระเบียบ · ความเห็น · ตารางแนบท้าย)
        {extraCount > 0 && (
          <span style={{marginLeft: 8, fontSize: 11.5, fontWeight: 500, color: 'var(--t-accent-ink, #065F46)'}}>
            เปิดใช้งาน {extraCount} รายการ
          </span>
        )}
      </summary>

      <div style={{display: 'grid', gap: 12, marginTop: 10}}>
        {/* 1. Extra facts */}
        <label className="pw-field">
          <span>เนื้อหาเพิ่มเติมใน "ข้อเท็จจริง" (เช่น ชื่อโครงการ วันที่จัดกิจกรรม สถานที่ วัตถุประสงค์)</span>
          <textarea
            rows={3}
            value={cfg.extraFacts ?? ''}
            placeholder="เช่น ในวันที่ ๑๒ - ๑๓ ธันวาคม ๒๕๖๙ ณ ... โดยมีวัตถุประสงค์เพื่อ..."
            onChange={e => patchDoc1(next => { next.extraFacts = e.target.value; })}
          />
        </label>

        {/* 2. Regulations presets + custom */}
        <fieldset style={{margin: 0}}>
          <legend>ข้อระเบียบและกฎหมายที่เกี่ยวข้อง (เลือกได้หลายข้อ หรือเพิ่มข้อเอง)</legend>
          <div style={{display: 'grid', gap: 6}}>
            {DOC1_REGULATION_PRESETS.map((reg, idx) => {
              const checked = selectedRegs.includes(reg);
              return (
                <label
                  key={idx}
                  style={{display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12.5, lineHeight: 1.5, cursor: 'pointer'}}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={e => toggleRegulation(reg, e.target.checked)}
                    style={{marginTop: 3}}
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
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '4px 8px',
                    borderRadius: 6,
                    background: 'var(--t-surface, #FFFFFF)',
                    border: '1px solid var(--t-border, #E2E8F0)',
                    fontSize: 12.5,
                  }}
                >
                  <span>{reg}</span>
                  <button
                    type="button"
                    className="secondary"
                    aria-label="ลบข้อระเบียบนี้"
                    onClick={() => toggleRegulation(reg, false)}
                    style={{padding: '2px 6px', height: 24}}
                  >
                    <Trash2 size={12} strokeWidth={1.75} />
                  </button>
                </div>
              ))}

            <div className="pw-row" style={{gap: 6, marginTop: 4}}>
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
          </div>
        </fieldset>

        {/* 3. Proposal & Approval Opinions toggles */}
        <div style={{display: 'grid', gap: 6}}>
          <label style={{display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer'}}>
            <input
              type="checkbox"
              checked={Boolean(cfg.includeW119Proposal)}
              onChange={e => patchDoc1(next => { next.includeW119Proposal = e.target.checked; })}
            />
            <span>เพิ่มหัวข้อ "กรณีใช้ระเบียบรายงานเกี่ยวกับค่าใช้จ่ายในการบริหารงานของหน่วยงานของรัฐ (ว 119)" ในข้อเสนอ</span>
          </label>
          <label style={{display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer'}}>
            <input
              type="checkbox"
              checked={Boolean(cfg.showApprovalOpinions)}
              onChange={e => patchDoc1(next => { next.showApprovalOpinions = e.target.checked; })}
            />
            <span>แสดงช่องความเห็นผู้มีอำนาจลงความเห็นท้ายบันทึกข้อ 1 (หัวหน้าเจ้าหน้าที่ / ปลัดเทศบาล / นายกเทศมนตรี ตามรายชื่อผู้ลงนาม)</span>
          </label>
        </div>

        {/* 4. Optional Attachment Table (Core Table Builder) */}
        <fieldset style={{margin: 0}}>
          <legend>หน้าแนบท้ายตารางค่าใช้จ่าย (แนบท้ายเอกสารข้อ 1)</legend>
          <label style={{display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer', marginBottom: 8}}>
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
            <span>เพิ่มหน้าแนบท้ายแบบตารางต่อท้ายเอกสารข้อ 1 (สร้างตารางอิสระด้วยเครื่องมือตารางของระบบหลัก)</span>
          </label>

          {cfg.enableAttachmentTable && (
            <div style={{display: 'grid', gap: 8}}>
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
                  สร้างตารางอิสระ (Merge / เพิ่ม-ลบแถว)
                </button>
                {customTables.map(item => (
                  <button
                    key={item.index}
                    type="button"
                    onClick={() => {
                      setEditingTableIndex(item.index);
                      setTableModalOpen(true);
                    }}
                    style={{display: 'inline-flex', alignItems: 'center', gap: 5}}
                  >
                    <Pencil size={13} strokeWidth={1.75} />
                    แก้ไขตารางที่ {item.index + 1} ({item.table.rows.length} แถว × {item.table.colWidths.length} คอลัมน์)
                  </button>
                ))}
              </div>

              {customTables.length === 0 && (
                <small className="pw-muted">
                  กด "ดึงตารางตั้งต้นจากรายการในข้อ 2" หรือ "สร้างตารางอิสระ" เพื่อออกแบบตารางแนบท้าย (รองรับผสานเซลล์ ปรับความกว้างคอลัมน์ และเพิ่มรายการย่อย)
                </small>
              )}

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
        </fieldset>
      </div>

      <TableBuilderModal
        open={tableModalOpen}
        initialTable={editingTableIndex !== null ? customTables[editingTableIndex]?.table ?? null : null}
        onClose={() => {
          setTableModalOpen(false);
          setEditingTableIndex(null);
        }}
        onSave={handleSaveTable}
      />
    </details>
  );
}
