'use client';

export function WorkspaceLoading({label = 'กำลังโหลดข้อมูล…'}: {label?: string}) {
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        padding: '24px 20px',
        color: '#64748B',
        fontSize: 13.5,
        fontWeight: 500,
      }}
    >
      {label}
    </div>
  );
}
