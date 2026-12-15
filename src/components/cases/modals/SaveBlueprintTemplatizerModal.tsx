'use client';

import {useMemo, useState} from 'react';
import {CheckSquare, Layers, Link2, Plus, Sparkles, Square, Trash2, Variable, X} from 'lucide-react';
import type {SavedDraft} from '@/lib/document';
import {
  countRuleMatchesInFolder,
  detectTemplatizeCandidates,
  makeUniqueVarKey,
  type TemplatizeCandidate,
  type TemplatizeRule,
} from '@/lib/cases/templatizer';
import type {CaseFolder} from '@/lib/cases/types';

export interface SaveBlueprintWithRulesInput {
  name: string;
  description: string;
  clearVariableValues: boolean;
  rules: TemplatizeRule[];
  alsoApplyToFolder: boolean;
}

interface Props {
  folder: CaseFolder;
  draftsById: ReadonlyMap<string, SavedDraft>;
  busy?: boolean;
  onSave: (input: SaveBlueprintWithRulesInput) => Promise<void>;
  onClose: () => void;
}

export function SaveBlueprintTemplatizerModal({
  folder,
  draftsById,
  busy,
  onSave,
  onClose,
}: Props) {
  const [name, setName] = useState(`${folder.title} (แม่แบบ)`);
  const [description, setDescription] = useState(folder.description || '');
  const [clearVariableValues, setClearVariableValues] = useState(true);
  const [alsoApplyToFolder, setAlsoApplyToFolder] = useState(false);
  const [rules, setRules] = useState<TemplatizeCandidate[]>(() =>
    detectTemplatizeCandidates(folder, draftsById),
  );
  const [customFind, setCustomFind] = useState('');
  const [customLabel, setCustomLabel] = useState('');
  const [error, setError] = useState('');

  const customMatchPreview = useMemo(
    () => (customFind.trim().length >= 2 ? countRuleMatchesInFolder(folder, draftsById, customFind) : null),
    [customFind, folder, draftsById],
  );

  const enabledCount = rules.filter(r => r.enabled).length;
  const coreDocCount = folder.items.filter(i => i.kind === 'CORE_DOCUMENT').length;

  function toggleRule(id: string) {
    setRules(prev => prev.map(r => (r.id === id ? {...r, enabled: !r.enabled} : r)));
  }

  function updateRuleLabel(id: string, varLabel: string) {
    setRules(prev => prev.map(r => (r.id === id ? {...r, varLabel} : r)));
  }

  function removeRule(id: string) {
    setRules(prev => prev.filter(r => r.id !== id));
  }

  function handleAddCustomRule() {
    const find = customFind.trim();
    if (find.length < 2) return;
    const stats = countRuleMatchesInFolder(folder, draftsById, find);
    const usedKeys = new Set<string>([
      ...folder.variables.map(v => v.key),
      ...rules.map(r => r.varKey).filter((k): k is string => Boolean(k)),
    ]);
    const label = customLabel.trim() || `ข้อมูลกำหนดเอง ${rules.length + 1}`;
    const varKey = makeUniqueVarKey('field', usedKeys);
    setRules(prev => [
      ...prev,
      {
        id: `custom-${Date.now().toString(36)}`,
        kind: 'var',
        findText: find,
        replaceToken: `{{var.${varKey}}}`,
        varKey,
        varLabel: label,
        varKind: 'text',
        enabled: true,
        ...stats,
        reason: 'เพิ่มด้วยตนเอง',
      },
    ]);
    setCustomFind('');
    setCustomLabel('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('กรุณาระบุชื่อแม่แบบชุดงาน');
      return;
    }
    try {
      await onSave({
        name: name.trim(),
        description: description.trim(),
        clearVariableValues,
        rules: rules.map(({matchCount: _m, matchedDocCount: _d, matchedDocLabels: _l, reason: _r, ...rule}) => rule),
        alsoApplyToFolder,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกแม่แบบไม่สำเร็จ');
    }
  }

  return (
    <div
      className="cf-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="บันทึกเป็นแม่แบบชุดงานและแปลงตัวแปรอัตโนมัติ"
    >
      <form
        className="cf-modal"
        style={{maxWidth: 780, width: '94vw'}}
        onSubmit={handleSubmit}
      >
        <div className="cf-modal-head">
          <h2 style={{display: 'inline-flex', alignItems: 'center', gap: 8}}>
            <Layers size={18} strokeWidth={1.75} />
            บันทึกเป็นแม่แบบชุดงาน ({coreDocCount} เอกสาร)
          </h2>
          <button type="button" className="cf-btn cf-btn-sm" onClick={onClose} aria-label="ปิดหน้าต่าง">
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        <div className="cf-modal-body" style={{display: 'flex', flexDirection: 'column', gap: 14, maxHeight: '72vh', overflowY: 'auto'}}>
          {error && <div className="cf-error">{error}</div>}

          <div className="cf-form-grid">
            <div className="cf-field cf-wide">
              <label htmlFor="bp-title">ชื่อแม่แบบชุดงาน</label>
              <input
                id="bp-title"
                required
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="เช่น แม่แบบโครงการอบรมเยาวชน / แม่แบบขออนุมัติจัดงาน"
              />
            </div>
            <div className="cf-field cf-wide">
              <label htmlFor="bp-desc">คำอธิบายสั้น (ไม่บังคับ)</label>
              <input
                id="bp-desc"
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="ระบุลักษณะงานที่ใช้แม่แบบนี้"
              />
            </div>
          </div>

          {/* Detected variables & cross-document references */}
          <div
            style={{
              background: '#F2F4F7',
              border: '1px solid #CBD5E1',
              borderRadius: 10,
              padding: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8}}>
              <strong style={{fontSize: 13.5, display: 'inline-flex', alignItems: 'center', gap: 6, color: '#0F172A'}}>
                <Sparkles size={15} strokeWidth={1.75} color="#05386B" />
                แปลงคำที่เปลี่ยนตามรอบเป็นตัวแปรทั้งชุด ({enabledCount}/{rules.length} รายการ)
              </strong>
              {rules.length > 0 && (
                <button
                  type="button"
                  className="cf-btn cf-btn-sm"
                  onClick={() => {
                    const allOn = enabledCount === rules.length;
                    setRules(prev => prev.map(r => ({...r, enabled: !allOn})));
                  }}
                >
                  {enabledCount === rules.length ? 'ยกเลิกทั้งหมด' : 'เลือกทั้งหมด'}
                </button>
              )}
            </div>

            {rules.length === 0 ? (
              <div style={{fontSize: 12.5, color: '#64748B', padding: '6px 2px'}}>
                ไม่พบคำซ้ำอัตโนมัติ — สามารถเพิ่มคำที่ต้องการแปลงเป็นตัวแปรด้านล่างได้
              </div>
            ) : (
              <div style={{display: 'flex', flexDirection: 'column', gap: 6}}>
                {rules.map(rule => (
                  <div
                    key={rule.id}
                    style={{
                      background: rule.enabled ? '#FFFFFF' : '#F8FAFC',
                      border: `1px solid ${rule.enabled ? '#93C5FD' : '#E2E8F0'}`,
                      borderRadius: 8,
                      padding: '8px 10px',
                      display: 'grid',
                      gridTemplateColumns: '24px minmax(0, 1.2fr) minmax(0, 1fr) auto',
                      alignItems: 'center',
                      gap: 8,
                      opacity: rule.enabled ? 1 : 0.65,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => toggleRule(rule.id)}
                      aria-label={rule.enabled ? 'ปิดรายการนี้' : 'เปิดรายการนี้'}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        padding: 0,
                        cursor: 'pointer',
                        color: rule.enabled ? '#05386B' : '#94A3B8',
                        display: 'inline-flex',
                      }}
                    >
                      {rule.enabled ? <CheckSquare size={17} strokeWidth={1.75} /> : <Square size={17} strokeWidth={1.75} />}
                    </button>

                    <div style={{minWidth: 0}}>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          color: '#0F172A',
                          wordBreak: 'break-word',
                        }}
                      >
                        {rule.findText}
                      </div>
                      <div style={{fontSize: 11.5, color: '#64748B', fontVariantNumeric: 'tabular-nums'}}>
                        {rule.reason} · พบ {rule.matchCount} จุด ({rule.matchedDocCount} ฉบับ)
                      </div>
                    </div>

                    <div style={{display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0}}>
                      {rule.kind === 'var' ? (
                        <>
                          <input
                            type="text"
                            value={rule.varLabel ?? ''}
                            onChange={e => updateRuleLabel(rule.id, e.target.value)}
                            aria-label="ชื่อช่องกรอกตัวแปร"
                            style={{
                              padding: '4px 7px',
                              borderRadius: 6,
                              border: '1px solid #CBD5E1',
                              fontSize: 12.5,
                              background: '#FFFFFF',
                            }}
                          />
                          <span style={{fontSize: 11, color: '#05386B', display: 'inline-flex', alignItems: 'center', gap: 4}}>
                            <Variable size={11} strokeWidth={1.75} />
                            <code>{rule.replaceToken}</code>
                          </span>
                        </>
                      ) : (
                        <span
                          style={{
                            fontSize: 12,
                            color: '#0D9488',
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <Link2 size={13} strokeWidth={1.75} />
                          เชื่อมเลขที่ข้ามฉบับอัตโนมัติ
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => removeRule(rule.id)}
                      aria-label="ลบกฎนี้"
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: '#94A3B8',
                        cursor: 'pointer',
                        padding: 4,
                        display: 'inline-flex',
                      }}
                    >
                      <Trash2 size={14} strokeWidth={1.75} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Add custom find-and-replace variable */}
            <div
              style={{
                borderTop: '1px solid #CBD5E1',
                paddingTop: 10,
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr) auto',
                gap: 8,
                alignItems: 'end',
              }}
            >
              <div>
                <label style={{display: 'block', fontSize: 11.5, fontWeight: 600, color: '#334155', marginBottom: 3}}>
                  เพิ่มคำในเอกสารที่ต้องการแปลงเป็นตัวแปร
                </label>
                <input
                  type="text"
                  value={customFind}
                  onChange={e => setCustomFind(e.target.value)}
                  placeholder="พิมพ์คำจริงที่อยู่ในเอกสาร เช่น ห้องประชุมเทศบาล"
                  style={{width: '100%', padding: '6px 9px', borderRadius: 7, border: '1px solid #CBD5E1', background: '#FFFFFF', fontSize: 12.5}}
                />
              </div>
              <div>
                <label style={{display: 'block', fontSize: 11.5, fontWeight: 600, color: '#334155', marginBottom: 3}}>
                  ชื่อช่องกรอกรอบหน้า
                </label>
                <input
                  type="text"
                  value={customLabel}
                  onChange={e => setCustomLabel(e.target.value)}
                  placeholder="เช่น สถานที่จัดงาน"
                  style={{width: '100%', padding: '6px 9px', borderRadius: 7, border: '1px solid #CBD5E1', background: '#FFFFFF', fontSize: 12.5}}
                />
              </div>
              <button
                type="button"
                className="cf-btn"
                disabled={customFind.trim().length < 2}
                onClick={handleAddCustomRule}
                style={{display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap'}}
              >
                <Plus size={14} strokeWidth={2} />
                เพิ่ม
                {customMatchPreview ? ` (${customMatchPreview.matchedDocCount} ฉบับ)` : ''}
              </button>
            </div>
          </div>

          <div style={{display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13}}>
            <label style={{display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer'}}>
              <input
                type="checkbox"
                checked={clearVariableValues}
                onChange={e => setClearVariableValues(e.target.checked)}
              />
              <span>ล้างค่าตัวแปรในแม่แบบให้ว่างไว้สำหรับกรอกใหม่ในรอบถัดไป</span>
            </label>
            <label style={{display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer'}}>
              <input
                type="checkbox"
                checked={alsoApplyToFolder}
                onChange={e => setAlsoApplyToFolder(e.target.checked)}
              />
              <span>แปลงเอกสารในแฟ้มปัจจุบันให้เชื่อมตัวแปรชุดนี้ด้วยเลย (คงค่าเดิมไว้ในแถบตัวแปร)</span>
            </label>
          </div>
        </div>

        <div className="cf-modal-foot">
          <button type="button" className="cf-btn" onClick={onClose}>
            ยกเลิก
          </button>
          <button type="submit" className="cf-btn cf-btn-primary" disabled={busy}>
            {busy ? 'กำลังบันทึกแม่แบบ…' : `บันทึกแม่แบบ (${enabledCount} ตัวแปรเชื่อมโยง)`}
          </button>
        </div>
      </form>
    </div>
  );
}
