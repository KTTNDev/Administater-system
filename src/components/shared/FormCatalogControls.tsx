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
      className="secondary"
      disabled={!trimmed || saving || disabled}
      onClick={() => void handleClick()}
      title={
        savedTick
          ? 'บันทึกลงฐานข้อมูลเรียบร้อยแล้ว'
          : `บันทึก "${trimmed || CATALOG_KIND_LABELS[kind]}" ลงฐานข้อมูลเพื่อใช้กรอกครั้งต่อไป`
      }
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        height: compact ? 28 : 30,
        minHeight: compact ? 28 : 30,
        padding: compact ? '0 7px' : '0 10px',
        fontSize: 12,
        fontWeight: 500,
        whiteSpace: 'nowrap',
        flexShrink: 0,
        borderRadius: 6,
        border: '1px solid var(--t-border-strong, #CBD5E1)',
        background: savedTick ? 'var(--t-accent-soft, #DCFCE7)' : 'var(--t-surface, #FFFFFF)',
        color: savedTick ? 'var(--t-accent-ink, #166534)' : 'var(--t-ink, #171717)',
        cursor: !trimmed || saving || disabled ? 'not-allowed' : 'pointer',
        opacity: !trimmed || disabled ? 0.55 : 1,
      }}
    >
      {savedTick ? (
        <Check size={13} strokeWidth={2} />
      ) : (
        <BookmarkPlus size={13} strokeWidth={1.75} />
      )}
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
    <div style={{display: 'grid', gap: 12}}>
      <div style={{display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'space-between'}}>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 6}}>
          {KIND_TABS.map(({kind, label, icon: Icon}) => {
            const count = entries.filter(e => e.kind === kind).length;
            const active = activeKind === kind;
            return (
              <button
                key={kind}
                type="button"
                onClick={() => setActiveKind(kind)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 12px',
                  borderRadius: 8,
                  border: active
                    ? '1px solid var(--t-accent, #10B981)'
                    : '1px solid var(--t-border-strong, #CBD5E1)',
                  background: active ? 'var(--t-accent-soft, #ECFDF5)' : 'var(--t-surface, #FFFFFF)',
                  color: active ? 'var(--t-accent-ink, #065F46)' : 'var(--t-ink, #171717)',
                  fontWeight: active ? 600 : 500,
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                <Icon size={14} strokeWidth={1.75} />
                <span>{label}</span>
                <span style={{fontVariantNumeric: 'tabular-nums', opacity: 0.75}}>({count})</span>
              </button>
            );
          })}
        </div>
        <label style={{position: 'relative', display: 'inline-flex', alignItems: 'center'}}>
          <Search
            size={14}
            strokeWidth={1.75}
            style={{position: 'absolute', left: 9, color: 'var(--t-muted, #64748B)', pointerEvents: 'none'}}
          />
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="ค้นหา..."
            style={{
              paddingLeft: 28,
              height: 32,
              borderRadius: 7,
              border: '1px solid var(--t-border-strong, #CBD5E1)',
              background: 'var(--t-input-bg, #FFFFFF)',
              color: 'var(--t-ink, #171717)',
              fontSize: 13,
            }}
          />
        </label>
      </div>

      <form
        onSubmit={e => void handleAdd(e)}
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          alignItems: 'flex-end',
          padding: '10px 12px',
          borderRadius: 8,
          border: '1px solid var(--t-border, #E2E8F0)',
          background: 'var(--t-surface-subtle, #F8FAFC)',
        }}
      >
        <label style={{display: 'grid', gap: 4, flex: '2 1 200px', fontSize: 12.5}}>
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
          <label style={{display: 'grid', gap: 4, flex: '2 1 200px', fontSize: 12.5}}>
            <span>ตำแหน่ง</span>
            <input
              value={newPosition}
              onChange={e => setNewPosition(e.target.value)}
              placeholder="เช่น นักวิชาการคอมพิวเตอร์ปฏิบัติการ"
            />
          </label>
        )}
        {activeKind === 'place' && (
          <label style={{display: 'grid', gap: 4, flex: '2 1 200px', fontSize: 12.5}}>
            <span>ที่อยู่ / รายละเอียดเพิ่มเติม (ถ้ามี)</span>
            <input
              value={newAddress}
              onChange={e => setNewAddress(e.target.value)}
              placeholder="เช่น ชั้น 2 อาคารสำนักงานเทศบาลตำบลฉลอง"
            />
          </label>
        )}
        {activeKind === 'item' && (
          <>
            <label style={{display: 'grid', gap: 4, flex: '0 1 110px', fontSize: 12.5}}>
              <span>หน่วยนับ</span>
              <input value={newUnit} onChange={e => setNewUnit(e.target.value)} placeholder="เช่น รีม / เครื่อง" />
            </label>
            <label style={{display: 'grid', gap: 4, flex: '0 1 130px', fontSize: 12.5}}>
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
          disabled={!newLabel.trim() || busy}
          style={{display: 'inline-flex', alignItems: 'center', gap: 5, height: 34}}
        >
          <Plus size={14} strokeWidth={1.75} />
          <span>เพิ่มลงฐานข้อมูล</span>
        </button>
      </form>

      {filtered.length === 0 ? (
        <p style={{margin: 0, fontSize: 13, color: 'var(--t-muted, #64748B)'}}>
          ยังไม่มีข้อมูลในหมวดนี้ — สามารถกดปุ่ม "เก็บลงฐานข้อมูล" จากหน้าฟอร์มต่าง ๆ หรือเพิ่มจากด้านบนได้เลย
        </p>
      ) : (
        <div style={{display: 'grid', gap: 6, maxHeight: 360, overflowY: 'auto'}}>
          {filtered.map(entry => (
            <div
              key={entry.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '8px 10px',
                borderRadius: 7,
                border: '1px solid var(--t-border, #E2E8F0)',
                background: 'var(--t-surface, #FFFFFF)',
              }}
            >
              <div style={{minWidth: 0}}>
                <div style={{fontWeight: 600, fontSize: 13.5, color: 'var(--t-ink, #171717)'}}>
                  {entry.label}
                </div>
                <div style={{fontSize: 12, color: 'var(--t-muted, #64748B)'}}>
                  {entry.kind === 'person' && (entry.meta.position || 'ไม่ระบุตำแหน่ง')}
                  {entry.kind === 'place' && (entry.meta.address || 'สถานที่ / หน่วยงาน')}
                  {entry.kind === 'item' &&
                    [
                      entry.meta.unit ? `หน่วย: ${entry.meta.unit}` : '',
                      typeof entry.meta.unitPrice === 'number'
                        ? `ราคาอ้างอิง: ${entry.meta.unitPrice.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})} บาท`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'รายการพัสดุ'}
                </div>
              </div>
              <button
                type="button"
                className="secondary"
                aria-label={`ลบ ${entry.label}`}
                onClick={() => void deleteEntry(entry.id)}
                style={{display: 'inline-flex', alignItems: 'center', padding: '4px 8px', height: 28}}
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
