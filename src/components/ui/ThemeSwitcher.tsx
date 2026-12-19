'use client';

import {useEffect, useRef, useState} from 'react';
import {Check, Palette} from 'lucide-react';
import {UI_THEME_PRESETS, useUiTheme} from '@/lib/ui-theme-client';

/** Compact 1-click theme switcher for the Topbar */
export function ThemeQuickSwitcher() {
  const {theme, preset, setTheme} = useUiTheme();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className="theme-quick-wrap" ref={wrapRef}>
      <button
        type="button"
        className="topbar-compact-btn"
        aria-label={`เปลี่ยนธีมสี (ปัจจุบัน: ${preset.name})`}
        aria-expanded={open}
        title={`เปลี่ยนธีมสี · ${preset.name}`}
        onClick={() => setOpen(v => !v)}
      >
        <Palette size={14} strokeWidth={1.75} />
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: 999,
            background: preset.swatches[2],
            border: '1px solid rgba(128,128,128,0.35)',
            display: 'inline-block',
          }}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="theme-quick-menu" role="menu" aria-label="เลือกธีมสีระบบ">
          <div className="theme-quick-head">เปลี่ยนธีมสี (กระดาษ A4 คงสีขาวเสมอ)</div>
          {UI_THEME_PRESETS.map(item => {
            const active = item.id === theme;
            return (
              <button
                key={item.id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                className={`theme-quick-item ${active ? 'is-active' : ''}`}
                onClick={() => {
                  setTheme(item.id);
                  setOpen(false);
                }}
              >
                <span style={{display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0}}>
                  <span className="theme-swatch-row" aria-hidden="true">
                    {item.swatches.map((hex, i) => (
                      <span key={i} className="theme-swatch-dot" style={{background: hex}} />
                    ))}
                  </span>
                  <span style={{overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
                    {item.name}
                  </span>
                </span>
                {active && <Check size={14} strokeWidth={2.2} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Full Theme Picker card for Settings */
export function ThemeSettingsCard() {
  const {theme, preset, setTheme} = useUiTheme();

  return (
    <section className="panel settings-card" style={{display: 'flex', flexDirection: 'column', gap: 14}}>
      <div className="section-title">
        <h2>
          <Palette size={20} strokeWidth={1.75} />
          ธีมสีหน้าจอระบบ
        </h2>
        <span className="badge success">{preset.name}</span>
      </div>

      <div
        role="radiogroup"
        aria-label="เลือกธีมสีหน้าจอระบบ"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 10,
        }}
      >
        {UI_THEME_PRESETS.map(item => {
          const active = item.id === theme;
          return (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setTheme(item.id)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'stretch',
                gap: 8,
                padding: 12,
                borderRadius: 10,
                border: active ? '2px solid var(--t-accent-strong)' : '1px solid var(--t-border-strong)',
                background: active ? 'var(--t-accent-soft-bg)' : 'var(--t-surface-subtle)',
                color: 'var(--t-ink)',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div
                aria-hidden="true"
                style={{
                  height: 32,
                  borderRadius: 7,
                  overflow: 'hidden',
                  border: '1px solid rgba(128,128,128,0.22)',
                  display: 'flex',
                }}
              >
                <span style={{width: '28%', background: item.swatches[0]}} />
                <span style={{width: '52%', background: item.swatches[1]}} />
                <span style={{width: '20%', background: item.swatches[2]}} />
              </div>

              <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6}}>
                <strong style={{fontSize: 13.5, color: active ? 'var(--t-accent-soft-text)' : 'var(--t-ink)'}}>
                  {item.name}
                </strong>
                {active && <Check size={15} strokeWidth={2.2} color="var(--t-accent-strong)" />}
              </div>
              <span style={{fontSize: 12, color: 'var(--t-muted)', lineHeight: 1.45}}>
                {item.subtitle}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
