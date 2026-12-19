'use client';

interface Props {
  active: boolean;
  /** Deprecated: kept for API compatibility; view transitions are now instant */
  transitionKey?: string;
}

export function WorkspaceProgressBar({active}: Props) {
  if (!active) return null;

  return (
    <div
      className="ws-progress-bar is-active"
      role="progressbar"
      aria-label="สถานะการโหลดหน้า"
    >
      <div className="ws-progress-bar-fill" />
    </div>
  );
}
