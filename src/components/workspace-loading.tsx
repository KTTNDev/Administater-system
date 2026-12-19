'use client';

/**
 * Lightweight, theme-aware skeleton placeholder for first-time chunk & initial data loads.
 * Zero artificial delay, zero backdrop blur, zero JS timers — adapts automatically to all 6 UI themes.
 */
export function WorkspaceLoading({label = 'กำลังโหลดข้อมูล…'}: {label?: string}) {
  return (
    <div
      className="ws-skeleton-page"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <div className="ws-skel-header">
        <div className="ws-skel-bar ws-skel-title" />
        <div className="ws-skel-actions">
          <div className="ws-skel-bar ws-skel-btn" />
          <div className="ws-skel-bar ws-skel-btn ws-skel-btn-sm" />
        </div>
      </div>

      <div className="ws-skel-cards">
        <div className="ws-skel-card">
          <div className="ws-skel-bar ws-skel-line-sm" />
          <div className="ws-skel-bar ws-skel-line-lg" />
        </div>
        <div className="ws-skel-card">
          <div className="ws-skel-bar ws-skel-line-sm" />
          <div className="ws-skel-bar ws-skel-line-lg" />
        </div>
        <div className="ws-skel-card">
          <div className="ws-skel-bar ws-skel-line-sm" />
          <div className="ws-skel-bar ws-skel-line-lg" />
        </div>
      </div>

      <div className="ws-skel-panel">
        <div className="ws-skel-bar ws-skel-row" />
        <div className="ws-skel-bar ws-skel-row" />
        <div className="ws-skel-bar ws-skel-row" />
        <div className="ws-skel-bar ws-skel-row ws-skel-row-short" />
      </div>
    </div>
  );
}
