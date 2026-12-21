'use client';

import {useCallback, useEffect, useMemo, useState} from 'react';
import {BookmarkPlus, Check, MapPin, Package, Plus, Search, Trash2, Users} from 'lucide-react';
import {
  CATALOG_KIND_LABELS,
  normalizeCatalogKey,
  type CatalogKind,
  type CatalogMeta,
  type FormCatalogEntry,
} from '@/lib/form-catalog';
import './form-catalog.css';

type Listener = (entries: FormCatalogEntry[]) => void;

let cachedEntries: FormCatalogEntry[] = [];
let loadedOnce = false;
let inflight: Promise<FormCatalogEntry[]> | null = null;
const listeners = new Set<Listener>();

function broadcast(next: FormCatalogEntry[]) {
  cachedEntries = next;
  for (const listener of listeners) listener(next);
}

async function fetchCatalog(force = false): Promise<FormCatalogEntry[]> {
  if (loadedOnce && !force) return cachedEntries;
  if (inflight && !force) return inflight;
  inflight = fetch('/api/form-catalog', {cache: 'no-store'})
    .then(async res => {
      if (!res.ok) return cachedEntries;
      const data = (await res.json()) as {entries?: FormCatalogEntry[]};
      loadedOnce = true;
      const list = Array.isArray(data.entries) ? data.entries : [];
      broadcast(list);
      return list;
    })
    .catch(() => cachedEntries)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export async function saveFormCatalogEntry(
  kind: CatalogKind,
  label: string,
  meta: CatalogMeta = {},
): Promise<FormCatalogEntry | null> {
  const trimmed = label.trim();
  if (!trimmed) return null;
  const res = await fetch('/api/form-catalog', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({kind, label: trimmed, meta}),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {entry?: FormCatalogEntry};
  if (!data.entry) return null;
  const saved = data.entry;
  const filtered = cachedEntries.filter(e => e.id !== saved.id);
  broadcast([saved, ...filtered]);
  return saved;
}

export async function deleteFormCatalogEntry(id: string): Promise<boolean> {
  const res = await fetch(`/api/form-catalog?id=${encodeURIComponent(id)}`, {method: 'DELETE'});
  if (!res.ok) return false;
  broadcast(cachedEntries.filter(e => e.id !== id));
  return true;
}

export function useFormCatalog() {
  const [entries, setEntries] = useState<FormCatalogEntry[]>(cachedEntries);

  useEffect(() => {
    listeners.add(setEntries);
    if (!loadedOnce) {
      void fetchCatalog();
    } else {
      setEntries(cachedEntries);
    }
    return () => {
      listeners.delete(setEntries);
    };
  }, []);

  const people = useMemo(() => entries.filter(e => e.kind === 'person'), [entries]);
  const places = useMemo(() => entries.filter(e => e.kind === 'place'), [entries]);
  const items = useMemo(() => entries.filter(e => e.kind === 'item'), [entries]);

  const findMatch = useCallback(
    (kind: CatalogKind, label: string) => {
      const key = normalizeCatalogKey(label);
      if (!key) return undefined;
      return entries.find(e => e.kind === kind && normalizeCatalogKey(e.label) === key);
    },
    [entries],
  );

  return {
    entries,
    people,
    places,
    items,
    findMatch,
    saveEntry: saveFormCatalogEntry,
    deleteEntry: deleteFormCatalogEntry,
    refresh: () => fetchCatalog(true),
  };
}

export function QuickSaveCatalogButton({
  kind,
  label,
  meta = {},
  buttonText = 'เก็บลงฐานข้อมูล',
  compact = false,
  disabled = false,
  onBeforeSave,
  onSaved,
}: {
  kind: CatalogKind;
  label: string;
  meta?: CatalogMeta;
  buttonText?: string;
  compact?: boolean;
  disabled?: boolean;
  onBeforeSave?: () => Promise<void> | void;
  onSaved?: (entry: FormCatalogEntry) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [savedTick, setSavedTick] = useState(false);
  const trimmed = label.trim();

  async function handleClick() {
    if (!trimmed || saving || disabled) return;
    setSaving(true);
    try {
      if (onBeforeSave) await onBeforeSave();
      const entry = await saveFormCatalogEntry(kind, trimmed, meta);
      if (entry) {
        setSavedTick(true);
        onSaved?.(entry);
        setTimeout(() => setSavedTick(false), 1800);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <button
      type="button"
      className={`fc-save-btn${compact ? ' is-compact' : ''}${savedTick ? ' is-saved' : ''}`}
      disabled={!trimmed || saving || disabled}
      onClick={() => void handleClick()}
      title={
        savedTick
          ? 'บันทึกลงฐานข้อมูลเรียบร้อยแล้ว'
          : `บันทึก "${trimmed || CATALOG_KIND_LABELS[kind]}" ลงฐานข้อมูลเพื่อใช้กรอกครั้งต่อไป`
      }
    >
      {savedTick ? <Check size={13} strokeWidth={2.2} /> : <BookmarkPlus size={13} strokeWidth={1.75} />}
      {!compact && <span>{savedTick ? 'เก็บแล้ว' : saving ? 'กำลังเก็บ…' : buttonText}</span>}
    </button>
  );
}

const KIND_TABS: Array<{kind: CatalogKind; label: string; icon: typeof Users}> = [
  {kind: 'person', label: 'รายชื่อบุคคล', icon: Users},
  {kind: 'place', label: 'สถานที่ / หน่วยงาน', icon: MapPin},
  {kind: 'item', label: 'รายการซื้อ-จ้าง-เช่า', icon: Package},
];

export function FormCatalogManager() {
  const {entries, saveEntry, deleteEntry} = useFormCatalog();
  const [activeKind, setActiveKind] = useState<CatalogKind>('person');
  const [query, setQuery] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newPosition, setNewPosition] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newUnit, setNewUnit] = useState('');
  const [newUnitPrice, setNewUnitPrice] = useState('');
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = normalizeCatalogKey(query);
    return entries.filter(e => {
      if (e.kind !== activeKind) return false;
      if (!q) return true;
      const hay = normalizeCatalogKey(
        [e.label, e.meta.position, e.meta.address, e.meta.unit].filter(Boolean).join(' '),
      );
      return hay.includes(q);
    });
  }, [entries, activeKind, query]);

  const ActiveIcon = KIND_TABS.find(t => t.kind === activeKind)?.icon ?? Users;

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newLabel.trim() || busy) return;
    setBusy(true);
    try {
      const meta: CatalogMeta =
        activeKind === 'person'
          ? {position: newPosition.trim() || undefined}
          : activeKind === 'place'
            ? {address: newAddress.trim() || undefined}
            : {
                unit: newUnit.trim() || undefined,
                unitPrice: newUnitPrice.trim() ? Number(newUnitPrice) : undefined,
              };
      await saveEntry(activeKind, newLabel.trim(), meta);
      setNewLabel('');
      setNewPosition('');
      setNewAddress('');
      setNewUnit('');
      setNewUnitPrice('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fc-manager">
      <div className="fc-manager-bar">
        <div className="fc-tabs" role="tablist" aria-label="หมวดฐานข้อมูล">
          {KIND_TABS.map(({kind, label, icon: Icon}) => {
            const count = entries.filter(e => e.kind === kind).length;
            const active = activeKind === kind;
            return (
              <button
                key={kind}
                type="button"
                role="tab"
                aria-selected={active}
                className={`fc-tab${active ? ' is-active' : ''}`}
                onClick={() => setActiveKind(kind)}
              >
                <Icon size={14} strokeWidth={1.75} />
                <span>{label}</span>
                <span className="fc-tab-count">{count}</span>
              </button>
            );
          })}
        </div>
        <label className="fc-search">
          <Search size={14} strokeWidth={1.75} className="fc-search-icon" />
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="ค้นหาในหมวดนี้..."
          />
        </label>
      </div>

      <form className="fc-add-form" onSubmit={e => void handleAdd(e)}>
        <label className="fc-add-field is-wide">
          <span>
            {activeKind === 'person'
              ? 'ชื่อ-นามสกุล'
              : activeKind === 'place'
                ? 'ชื่อสถานที่ / ห้องประชุม / ร้านค้า'
                : 'ชื่อรายการ'}
          </span>
          <input
            value={newLabel}
            onChange={e => setNewLabel(e.target.value)}
            placeholder={
              activeKind === 'person'
                ? 'เช่น นายสมชาย ใจดี'
                : activeKind === 'place'
                  ? 'เช่น ห้องประชุมสภาเทศบาลตำบลฉลอง'
                  : 'เช่น กระดาษถ่ายเอกสาร A4 80 แกรม'
            }
          />
        </label>
        {activeKind === 'person' && (
          <label className="fc-add-field is-wide">
            <span>ตำแหน่ง</span>
            <input
              value={newPosition}
              onChange={e => setNewPosition(e.target.value)}
              placeholder="เช่น นักวิชาการคอมพิวเตอร์ปฏิบัติการ"
            />
          </label>
        )}
        {activeKind === 'place' && (
          <label className="fc-add-field is-wide">
            <span>ที่อยู่ / รายละเอียดเพิ่มเติม</span>
            <input
              value={newAddress}
              onChange={e => setNewAddress(e.target.value)}
              placeholder="เช่น ชั้น 2 อาคารสำนักงานเทศบาลตำบลฉลอง"
            />
          </label>
        )}
        {activeKind === 'item' && (
          <>
            <label className="fc-add-field is-sm">
              <span>หน่วยนับ</span>
              <input value={newUnit} onChange={e => setNewUnit(e.target.value)} placeholder="รีม / เครื่อง" />
            </label>
            <label className="fc-add-field is-sm">
              <span>ราคา/หน่วย (บาท)</span>
              <input
                type="number"
                step="any"
                value={newUnitPrice}
                onChange={e => setNewUnitPrice(e.target.value)}
                placeholder="0.00"
              />
            </label>
          </>
        )}
        <button
          type="submit"
          className="primary"
          disabled={!newLabel.trim() || busy}
          style={{display: 'inline-flex', alignItems: 'center', gap: 5, height: 34}}
        >
          <Plus size={14} strokeWidth={1.75} />
          <span>เพิ่มลงฐานข้อมูล</span>
        </button>
      </form>

      {filtered.length === 0 ? (
        <div className="fc-empty">
          ยังไม่มีข้อมูลในหมวดนี้ — กดปุ่ม "เก็บลงฐานข้อมูล" จากหน้าฟอร์มต่าง ๆ หรือเพิ่มจากด้านบนได้ทันที
        </div>
      ) : (
        <div className="fc-list">
          {filtered.map(entry => (
            <div key={entry.id} className="fc-row">
              <div className="fc-row-main">
                <span className="fc-row-icon" aria-hidden="true">
                  <ActiveIcon size={15} strokeWidth={1.75} />
                </span>
                <div style={{minWidth: 0}}>
                  <div className="fc-row-title">{entry.label}</div>
                  <div className="fc-row-meta">
                    {entry.kind === 'person' && <span>{entry.meta.position || 'ไม่ระบุตำแหน่ง'}</span>}
                    {entry.kind === 'place' && <span>{entry.meta.address || 'สถานที่ / หน่วยงาน'}</span>}
                    {entry.kind === 'item' && (
                      <>
                        {entry.meta.unit && <span className="fc-meta-pill">หน่วย: {entry.meta.unit}</span>}
                        {typeof entry.meta.unitPrice === 'number' && (
                          <span className="fc-meta-pill">
                            {entry.meta.unitPrice.toLocaleString('en-US', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}{' '}
                            บาท
                          </span>
                        )}
                        {!entry.meta.unit && typeof entry.meta.unitPrice !== 'number' && (
                          <span>รายการพัสดุ</span>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="secondary"
                aria-label={`ลบ ${entry.label}`}
                onClick={() => void deleteEntry(entry.id)}
                style={{display: 'inline-flex', alignItems: 'center', padding: '5px 8px', height: 28}}
              >
                <Trash2 size={13} strokeWidth={1.75} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
